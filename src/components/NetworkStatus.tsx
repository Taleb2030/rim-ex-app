// ما يراه المستخدم عند انقطاع الإنترنت أو ضعفه:
// - OfflineBar: شريط "لا يوجد اتصال" أعلى الشاشات، ثم "عاد الاتصال" بالأخضر لحظات عند رجوعه.
// - OfflineScreen: شاشة كاملة عند فتح التطبيق بلا اتصال، مع إعادة المحاولة (وتلقائياً عند رجوع الشبكة).
import { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { useOnline } from '@/hooks/useOnline';
import { useFadeUp } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

const BACK_ONLINE_MS = 2500;

/** pill: كبسولة مستديرة (فوق شريط شاشات الدخول)، وإلا شريط بعرض الشاشة */
export function OfflineBar({ pill }: { pill?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const online = useOnline();
  const wasOffline = useRef(false);
  const [backOnline, setBackOnline] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    const show = setTimeout(() => setBackOnline(true), 0);
    const hide = setTimeout(() => setBackOnline(false), BACK_ONLINE_MS);
    return () => { clearTimeout(show); clearTimeout(hide); setBackOnline(false); };
  }, [online]);

  if (online && !backOnline) return null;
  // غير متصل: أخضر داكن. عاد الاتصال: أخضر
  const bg = online ? theme.green : theme.ink;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        { backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
        pill ? { alignSelf: 'center', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 8 } : { paddingVertical: 7, paddingHorizontal: 12 },
      ]}
    >
      <Ionicons name={online ? 'cloud-done-outline' : 'cloud-offline-outline'} size={16} color={theme.white} />
      <AppText variant="small" color={theme.white} style={{ fontWeight: '600' }}>
        {online ? t('network.backOnline') : t('network.offline')}
      </AppText>
    </View>
  );
}

export function OfflineScreen({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const fade = useFadeUp();

  const retry = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await onRetry(); } finally { busyRef.current = false; setBusy(false); }
  };

  // عند رجوع الشبكة نحاول من جديد تلقائياً
  const retryRef = useRef(retry);
  useEffect(() => { retryRef.current = retry; });
  const prevOnline = useRef(online);
  useEffect(() => {
    if (online && !prevOnline.current) retryRef.current();
    prevOnline.current = online;
  }, [online]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: theme.background }}>
      <Animated.View style={[{ alignItems: 'center', gap: 12, maxWidth: 360 }, fade]}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: theme.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
          <Ionicons name="cloud-offline-outline" size={44} color={theme.muted} />
        </View>
        <AppText variant="heading" style={{ textAlign: 'center' }}>{t('network.offlineTitle')}</AppText>
        <AppText variant="small" color={theme.muted} style={{ textAlign: 'center' }}>
          {online ? t('network.serverUnreachable') : t('network.offlineBody')}
        </AppText>
        <Button variant="primary" icon="refresh" title={t('common.retry')} loading={busy} onPress={retry} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </Animated.View>
    </View>
  );
}
