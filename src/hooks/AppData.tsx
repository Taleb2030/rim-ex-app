// بيانات مشتركة بعد الدخول (نفس فكرة الموقع):
// - اشتراك Realtime واحد يوزّع أحداث messages/trades/offers/profile على الشاشات.
// - شارات الأقسام: الصفقات النشطة والرسائل غير المقروءة.
// - حالة الاتصال، والتحديث عند العودة للتطبيق من الخلفية.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useNetworkState } from 'expo-network';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useAuth, useMe } from '@/auth/AuthProvider';
import i18n from '@/i18n';
import { rpc } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { syncPush } from '@/services/push';

export type Topic = 'messages' | 'trades' | 'offers' | 'profile';
type Payload = RealtimePostgresChangesPayload<Record<string, unknown>>;
type Listener = (payload: Payload) => void;

type AppDataValue = {
  activeTrades: number;
  unread: number;
  online: boolean;
  refreshCounts: () => void;
  subscribe: (topic: Topic, listener: Listener) => () => void;
};

const AppDataContext = createContext<AppDataValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const { refreshProfile } = useAuth();
  const net = useNetworkState();
  // undefined أثناء الفحص الأول: نعتبره متصلاً حتى لا يظهر الشريط لحظة
  const online = net.isConnected !== false && net.isInternetReachable !== false;
  const [activeTrades, setActiveTrades] = useState(0);
  const [unread, setUnread] = useState(0);
  const listeners = useRef(new Map<Topic, Set<Listener>>());
  const countsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const loadCounts = useCallback(async () => {
    const [trades, convs] = await Promise.all([
      supabase.from('trades').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.rpc('my_conversations'),
    ]);
    if (!trades.error) setActiveTrades(trades.count ?? 0);
    if (!convs.error) setUnread(((convs.data ?? []) as { unread: number }[]).reduce((n, c) => n + (c.unread ?? 0), 0));
  }, []);

  const refreshCounts = useCallback(() => {
    clearTimeout(countsTimer.current);
    countsTimer.current = setTimeout(loadCounts, 300);
  }, [loadCounts]);

  const emit = useCallback((topic: Topic, payload: Payload) => {
    listeners.current.get(topic)?.forEach((l) => l(payload));
  }, []);

  const subscribe = useCallback((topic: Topic, listener: Listener) => {
    if (!listeners.current.has(topic)) listeners.current.set(topic, new Set());
    listeners.current.get(topic)!.add(listener);
    return () => { listeners.current.get(topic)?.delete(listener); };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- تحميل أولي؛ الحالة تتغير بعد انتظار الشبكة
    loadCounts();
    const channel = supabase
      .channel(`user-${me.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => { emit('messages', p); refreshCounts(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trades' }, (p) => { emit('trades', p); refreshCounts(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, (p) => emit('offers', p))
      // حالة حسابي: توثيق أو حظر يظهر فوراً (02 §10)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${me.id}` }, (p) => { emit('profile', p); refreshProfile(); })
      .subscribe();

    // العودة من الخلفية: قد تكون فاتتنا أحداث
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        loadCounts();
        refreshProfile();
        (['offers', 'trades', 'messages'] as Topic[]).forEach((t) => emit(t, { eventType: 'UPDATE' } as Payload));
      }
    });
    return () => {
      clearTimeout(countsTimer.current);
      sub.remove();
      supabase.removeChannel(channel);
    };
  }, [me.id, emit, loadCounts, refreshCounts, refreshProfile]);

  // رجوع الاتصال: نحدّث كل شيء
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) {
      loadCounts();
      refreshProfile();
      (['offers', 'trades', 'messages'] as Topic[]).forEach((t) => emit(t, { eventType: 'UPDATE' } as Payload));
    }
    wasOnline.current = online;
  }, [online, loadCounts, refreshProfile, emit]);

  // الإشعارات مفعّلة افتراضياً: نسأل مرة واحدة لكل جهاز، ونربط الجهاز بالحساب الحالي
  useEffect(() => {
    syncPush().then((firstTime) => {
      if (firstTime) rpc('update_my_settings', { p_notify_new_offers: true }).then(refreshProfile).catch(() => undefined);
    });
  }, [me.id, refreshProfile]);

  // تغيير اللغة يُحفظ في الحساب، فتصل الإشعارات بنفس اللغة
  useEffect(() => {
    const onChange = (lang: string) => {
      if (['ar', 'en', 'fr'].includes(lang)) rpc('update_my_settings', { p_language: lang }).then(refreshProfile).catch(() => undefined);
    };
    i18n.on('languageChanged', onChange);
    return () => { i18n.off('languageChanged', onChange); };
  }, [refreshProfile]);

  return (
    <AppDataContext.Provider value={{ activeTrades, unread, online, refreshCounts, subscribe }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppDataValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData outside AppDataProvider');
  return ctx;
}

/** يستدعي handler عند كل حدث في الموضوع */
export function useRealtime(topic: Topic, handler: Listener) {
  const { subscribe } = useAppData();
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  useEffect(() => subscribe(topic, (p) => ref.current(p)), [subscribe, topic]);
}

/** إعادة تحميل مؤجلة عند أحداث متتالية */
export function useDebouncedRealtime(topics: Topic[], reload: () => void, delay = 400) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ref = useRef(reload);
  useEffect(() => { ref.current = reload; });
  const { subscribe } = useAppData();
  const key = topics.join(',');
  useEffect(() => {
    const fire = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => ref.current(), delay);
    };
    const offs = key.split(',').map((t) => subscribe(t as Topic, fire));
    return () => {
      clearTimeout(timer.current);
      offs.forEach((off) => off());
    };
  }, [key, subscribe, delay]);
}
