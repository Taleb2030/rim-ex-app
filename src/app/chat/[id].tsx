// شاشة المحادثة (02 §6.2): مثل واتساب، كل صفقة = محادثة (A8).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { isRTL } from '@/i18n';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useMe } from '@/auth/AuthProvider';
import { Composer, MessageBubble, type ChatMessage } from '@/components/chat';
import { ImageViewer } from '@/components/ImageViewer';
import { OfflineBar } from '@/components/Screen';
import { TradeCard } from '@/components/TradeCard';
import { Avatar, Empty, ErrorBox, Loading, Num } from '@/components/ui';
import { useAppData, useRealtime } from '@/hooks/AppData';
import { must, rpc, signedUrls, toAppError, uploadFile, type AppError } from '@/lib/api';
import { fmtDate, fmtTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { useLoop, useReducedMotion } from '@/lib/motion';
import type { Currency, Message, ProfileLite, Trade } from '@/lib/types';
import { readFile, type LocalFile } from '@/services/media';

/** أيقونة ولون رسائل النظام */
const SYSTEM_LOOK: Record<string, { icon: keyof typeof Ionicons.glyphMap; tone: 'success' | 'danger' | 'warning' | 'link' }> = {
  trade_started: { icon: 'swap-horizontal', tone: 'link' },
  owner_confirmed: { icon: 'checkmark-circle', tone: 'success' },
  taker_confirmed: { icon: 'checkmark-circle', tone: 'success' },
  trade_completed: { icon: 'trophy', tone: 'success' },
  trade_rejected: { icon: 'close-circle', tone: 'danger' },
  trade_cancelled: { icon: 'close-circle', tone: 'danger' },
  trade_expired: { icon: 'time', tone: 'warning' },
};

const MSG_COLUMNS = 'id, trade_id, sender_id, type, body, media_path, duration_sec, reply_to_id, system_event, read_at, created_at';

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "اليوم" / "أمس" / null */
function relativeDay(iso: string): 'today' | 'yesterday' | null {
  if (dayKey(iso) === dayKey(new Date().toISOString())) return 'today';
  if (dayKey(iso) === dayKey(new Date(Date.now() - 86_400_000).toISOString())) return 'yesterday';
  return null;
}

/** عناصر القائمة: رسالة أو فاصل يوم */
type Row = { kind: 'day'; key: string; iso: string } | { kind: 'msg'; key: string; m: ChatMessage; first: boolean };

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tradeId = id ?? '';
  const me = useMe();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { online, refreshCounts } = useAppData();

  const [trade, setTrade] = useState<Trade | null>(null);
  const [have, setHave] = useState<Currency>('RUB');
  const [other, setOther] = useState<ProfileLite | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [outbox, setOutbox] = useState<Record<string, ChatMessage>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [typing, setTyping] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  // بعيد عن آخر الرسائل؟ + عدد ما وصل في الأثناء (لزر "أحدث الرسائل")
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const awayRef = useRef(false);

  const outboxRef = useRef(outbox);
  useEffect(() => { outboxRef.current = outbox; });
  const list = useRef<FlatList<Row>>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ───── التحميل ─────

  const fetchUrls = useCallback(async (paths: (string | null)[]) => {
    const missing = paths.filter((p): p is string => !!p);
    if (!missing.length) return;
    try {
      const map = await signedUrls('chat-media', missing);
      setUrls((u) => ({ ...map, ...u }));
    } catch {
      /* تظهر بدون صورة، وتُعاد المحاولة مع الرسائل التالية */
    }
  }, []);

  const markRead = useCallback(async () => {
    if (AppState.currentState !== 'active') return;
    try {
      const n = await rpc<number>('mark_messages_read', { p_trade_id: tradeId });
      if (n) refreshCounts();
    } catch {
      /* ليس مهماً */
    }
  }, [tradeId, refreshCounts]);

  const loadTrade = useCallback(async () => {
    const tr = must(await supabase.from('trades').select('*').eq('id', tradeId).maybeSingle()) as Trade | null;
    setTrade(tr);
    return tr;
  }, [tradeId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tr = await loadTrade();
      if (!tr) return;
      const otherId = tr.owner_id === me.id ? tr.taker_id : tr.owner_id;
      const [offer, prof, msgs] = await Promise.all([
        supabase.from('offers').select('have_currency').eq('id', tr.offer_id).single(),
        supabase.from('profiles').select('id, username, full_name, status, rating_avg, rating_count, completed_trades').eq('id', otherId).single(),
        supabase.from('messages').select(MSG_COLUMNS).eq('trade_id', tradeId).order('created_at'),
      ]);
      setHave((must(offer) as { have_currency: Currency }).have_currency);
      setOther(must(prof) as ProfileLite);
      const rows = must(msgs) as Message[];
      setMessages(rows);
      fetchUrls(rows.map((m) => m.media_path));
      markRead();
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setLoading(false);
    }
  }, [tradeId, me.id, loadTrade, fetchUrls, markRead]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- التحميل عند فتح المحادثة
  useEffect(() => { load(); }, [load]);

  // العودة إلى التطبيق والمحادثة مفتوحة: نعلّم الرسائل كمقروءة
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') markRead(); });
    return () => sub.remove();
  }, [markRead]);

  // ───── Realtime ─────

  useRealtime('messages', (p) => {
    // حدث بلا صف = عودة من الخلفية أو رجوع الاتصال: قد تكون فاتتنا رسائل
    if (!p.new || !(p.new as Partial<Message>).id) { load(); return; }
    const row = p.new as Message;
    if (row.trade_id !== tradeId) return;
    if (p.eventType === 'INSERT') {
      setMessages((ms) => (ms.some((m) => m.id === row.id) ? ms : [...ms, row]));
      setOutbox((o) => { if (!o[row.id]) return o; const n = { ...o }; delete n[row.id]; return n; });
      if (row.media_path && !outboxRef.current[row.id]) fetchUrls([row.media_path]);
      if (row.sender_id && row.sender_id !== me.id) {
        setTyping(false);
        if (awayRef.current) setUnseen((n) => n + 1);
        markRead();
      }
    } else if (p.eventType === 'UPDATE') {
      setMessages((ms) => ms.map((m) => (m.id === row.id ? { ...m, ...row } : m)));
    }
  });

  // تأكيد الطرف الآخر، انتهاء المهلة... تتحدث البطاقة فوراً
  useRealtime('trades', (p) => {
    const row = p.new as Trade | undefined;
    if (row?.id === tradeId) setTrade((tr) => ({ ...(tr ?? row), ...row }));
  });

  // "يكتب الآن...": Broadcast على قناة خاصة trade:{id} (لا يُخزَّن)
  useEffect(() => {
    const ch = supabase.channel(`trade:${tradeId}`, { config: { private: true, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if ((payload as { user?: string })?.user === me.id) return;
      setTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 3000);
    }).subscribe();
    channel.current = ch;
    return () => {
      clearTimeout(typingTimer.current);
      channel.current = null;
      supabase.removeChannel(ch);
    };
  }, [tradeId, me.id]);

  const sendTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSent.current < 2000) return; // مرة كل ثانيتين
    lastTypingSent.current = now;
    channel.current?.send({ type: 'broadcast', event: 'typing', payload: { user: me.id } });
  }, [me.id]);

  // ───── الإرسال (مع إعادة المحاولة عند انقطاع الإنترنت) ─────

  const deliver = useCallback(async (m: ChatMessage) => {
    setOutbox((o) => ({ ...o, [m.id]: { ...m, local: { ...m.local, status: 'sending' } } }));
    const local = m.local;
    try {
      if (local?.file && !local.uploaded && m.media_path) {
        await uploadFile('chat-media', m.media_path, await readFile(local.file.uri), local.file.type);
        local.uploaded = true;
      }
      const { data, error: insertError } = await supabase.from('messages').insert({
        id: m.id, trade_id: m.trade_id, sender_id: me.id, type: m.type, body: m.body,
        media_path: m.media_path, duration_sec: m.duration_sec, reply_to_id: m.reply_to_id,
      }).select(MSG_COLUMNS).single();
      let row = data as Message | null;
      if (insertError) {
        const err = toAppError(insertError);
        if (err.code !== 'DUPLICATE') throw err; // التكرار يعني أنها وصلت من قبل
        row = must(await supabase.from('messages').select(MSG_COLUMNS).eq('id', m.id).single()) as Message;
      }
      if (row) {
        const saved = row;
        setMessages((ms) => (ms.some((x) => x.id === saved.id) ? ms : [...ms, saved]));
        // نعرض الملف المحلي بدل تنزيله من جديد
        if (local?.file && saved.media_path) setUrls((u) => ({ ...u, [saved.media_path!]: local.file!.uri }));
      }
      setOutbox((o) => { const n = { ...o }; delete n[m.id]; return n; });
    } catch {
      setOutbox((o) => ({ ...o, [m.id]: { ...m, local: { ...local, status: 'failed' } } }));
    }
  }, [me.id]);

  // عاد الاتصال: نعيد إرسال ما فشل
  useEffect(() => {
    if (!online) return;
    Object.values(outboxRef.current).filter((m) => m.local?.status === 'failed').forEach(deliver);
  }, [online, deliver]);

  const newLocal = (fields: Partial<ChatMessage>): ChatMessage => {
    const m: ChatMessage = {
      id: Crypto.randomUUID(), trade_id: tradeId, sender_id: me.id, type: 'text', body: null, media_path: null, duration_sec: null,
      reply_to_id: replyTo?.id ?? null, system_event: null, read_at: null, created_at: new Date().toISOString(),
      local: { status: 'sending' }, ...fields,
    };
    setReplyTo(null);
    requestAnimationFrame(() => list.current?.scrollToOffset({ offset: 0, animated: true }));
    return m;
  };

  const sendText = (text: string) => deliver(newLocal({ type: 'text', body: text }));

  const sendMedia = (type: 'image' | 'voice', file: LocalFile, duration?: number) => {
    const m = newLocal({ type });
    m.media_path = `${tradeId}/${m.id}.${file.ext}`;
    m.duration_sec = duration ?? null;
    m.local = { status: 'sending', file, uploaded: false };
    deliver(m);
  };

  // ───── العرض ─────

  const all = useMemo(() => {
    const pending = Object.values(outbox).filter((o) => !messages.some((m) => m.id === o.id));
    return [...messages, ...pending].sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [messages, outbox]);
  const byId = useMemo(() => Object.fromEntries(all.map((m) => [m.id, m])), [all]);

  // القائمة مقلوبة (الأحدث في الأسفل ويبقى ظاهراً): نبنيها بالترتيب الزمني ثم نعكسها
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    all.forEach((m, i) => {
      const prev = all[i - 1];
      const newDay = i === 0 || dayKey(prev.created_at) !== dayKey(m.created_at);
      if (newDay) out.push({ kind: 'day', key: `day-${dayKey(m.created_at)}`, iso: m.created_at });
      // مجموعة: رسائل متتالية من نفس الشخص خلال دقيقتين
      const first = newDay || !prev || prev.sender_id !== m.sender_id || prev.type === 'system'
        || new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() > 120_000;
      out.push({ kind: 'msg', key: m.id, m, first });
    });
    return out.reverse();
  }, [all]);

  const jump = (msgId: string) => {
    const index = rows.findIndex((r) => r.kind === 'msg' && r.m.id === msgId);
    if (index < 0) return;
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    setHighlight(msgId);
    setTimeout(() => setHighlight(null), 1500);
  };

  const onScroll = (y: number) => {
    const far = y > 350;
    if (far === awayRef.current) return;
    awayRef.current = far;
    setAway(far);
    if (!far) setUnseen(0);
  };
  const toLatest = () => {
    Haptics.selectionAsync().catch(() => undefined);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };
  // لم يكتب أحد شيئاً بعد (رسائل النظام فقط) والصفقة جارية: نقترح بدايات سريعة
  const showQuick = trade?.status === 'active' && !all.some((m) => m.type !== 'system');

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/chat'));

  const isOwner = trade?.owner_id === me.id;
  const otherName = other?.full_name ?? '';
  const nameOf = (uid: string | null) => (uid === me.id ? t('common.you') : otherName);
  const systemText = (m: ChatMessage) => t(`system.${m.system_event}`, {
    owner: isOwner ? t('common.you') : otherName,
    taker: isOwner ? otherName : t('common.you'),
    defaultValue: m.system_event ?? '',
  });
  const dayLabel = (iso: string) => {
    const rel = relativeDay(iso);
    return rel ? t(`chat.${rel}`) : fmtDate(iso, i18n.language);
  };

  const headerColors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#087a50', '#05553a'] as const);
  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <LinearGradient colors={headerColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }]} />
      <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.back')} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.15)' : 'transparent' })}>
        <Ionicons name="chevron-back" size={26} color="#ffffff" style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
      </Pressable>
      {other && (
        <Pressable onPress={() => router.push({ pathname: '/u/[id]', params: { id: other.id } })} accessibilityRole="link" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ padding: 2, borderRadius: 24, backgroundColor: '#ffe07a' }}>
            <Avatar name={other.full_name} size={40} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1} style={{ color: '#ffffff', fontSize: 17, fontWeight: '800', flexShrink: 1 }}>{other.full_name}</Text>
              {other.status === 'verified' && <Ionicons name="checkmark-circle" size={16} color="#7dd3fc" accessibilityLabel={t('userStatus.verified')} />}
            </View>
            {typing ? <TypingDots label={t('chat.typing')} /> : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="star" size={12} color="#ffe07a" />
                <Num style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>{Number(other.rating_avg).toFixed(1)}</Num>
                <Num style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>({other.rating_count})</Num>
              </View>
            )}
          </View>
          <View style={styles.infoBtn}>
            <Ionicons name="person-circle-outline" size={22} color="#ffffff" />
          </View>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: theme.chatBg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />
      {header}
      <OfflineBar />
      {loading && !trade ? (
        <View style={{ flex: 1, backgroundColor: theme.chatBg }}><Loading /></View>
      ) : !trade ? (
        <View style={{ flex: 1, backgroundColor: theme.background, padding: 20 }}>
          {error ? <ErrorBox error={error} onRetry={load} /> : <Empty>{t('common.notFound')}</Empty>}
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.chatBg }}>
          <TradeCard trade={trade} have={have} meId={me.id} otherName={otherName} onChanged={loadTrade} />
          <View style={{ flex: 1 }}>
          <Wallpaper />
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(r) => r.key}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 8 }}
            onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={64}
            onScrollToIndexFailed={({ index }) => setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.5 }), 300)}
            // في القائمة المقلوبة "الذيل" يظهر في الأعلى: رسالة الأمان في بداية المحادثة
            ListFooterComponent={other ? <StartCard other={other} /> : undefined}
            ListHeaderComponent={
              <>
                {error ? <ErrorBox error={error} onRetry={load} /> : null}
                {typing ? <TypingBubble /> : null}
              </>
            }
            renderItem={({ item }) => {
              if (item.kind === 'day') {
                return (
                  <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                    <View style={[styles.dayPill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                      <Text style={{ color: theme.foreground2, fontSize: 12, fontWeight: '700' }}>{dayLabel(item.iso)}</Text>
                    </View>
                  </View>
                );
              }
              const { m, first } = item;
              if (m.type === 'system') {
                const look = SYSTEM_LOOK[m.system_event ?? ''] ?? { icon: 'information-circle', tone: 'link' };
                return (
                  <View style={{ alignItems: 'center', paddingVertical: 4, marginTop: 6 }}>
                    <View style={[styles.systemPill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                      <Ionicons name={look.icon} size={15} color={theme[look.tone]} />
                      <Text style={{ color: theme.foreground2, fontSize: 12, fontWeight: '600', flexShrink: 1, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{systemText(m)}</Text>
                      <Num style={{ color: theme.muted, fontSize: 11 }}>{fmtTime(m.created_at, i18n.language)}</Num>
                    </View>
                  </View>
                );
              }
              return (
                <View style={{ marginTop: first ? 8 : 2 }}>
                  <MessageBubble
                    m={m}
                    mine={m.sender_id === me.id}
                    first={first}
                    highlight={highlight === m.id}
                    mediaUrl={m.media_path ? urls[m.media_path] ?? m.local?.file?.uri : undefined}
                    replied={m.reply_to_id ? byId[m.reply_to_id] : undefined}
                    repliedName={m.reply_to_id ? nameOf(byId[m.reply_to_id]?.sender_id ?? null) : undefined}
                    onReply={setReplyTo}
                    onJump={jump}
                    onRetry={deliver}
                    onImage={setViewer}
                  />
                </View>
              );
            }}
          />
          <LatestButton visible={away} count={unseen} onPress={toLatest} label={t('chat.latest')} />
          </View>
          {showQuick && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 10, paddingBottom: 8 }}>
              {(['quick1', 'quick2', 'quick3'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => { Haptics.selectionAsync().catch(() => undefined); sendText(t(`chat.${k}`)); }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.quick, { backgroundColor: pressed ? theme.primarySoft : theme.surface, borderColor: theme.primary + '55' }]}
                >
                  <Text style={{ color: theme.link, fontSize: 14, fontWeight: '700', writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{t(`chat.${k}`)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Composer
            replyTo={replyTo}
            replyName={replyTo ? nameOf(replyTo.sender_id) : ''}
            onCancelReply={() => setReplyTo(null)}
            onSendText={sendText}
            onSendImage={(file) => sendMedia('image', file)}
            onSendVoice={(file, seconds) => sendMedia('voice', file, seconds)}
            onTyping={sendTyping}
            bottomInset={insets.bottom}
          />
        </KeyboardAvoidingView>
      )}
      <ImageViewer src={viewer} onClose={() => setViewer(null)} />
    </SafeAreaView>
  );
}

/** "يكتب…" مع ثلاث نقاط تقفز بالتتابع */
function TypingDots({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        <Dot delay={0} /><Dot delay={150} /><Dot delay={300} />
      </View>
      <Text style={{ color: '#a7f3d0', fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

function Dot({ delay, color = '#a7f3d0' }: { delay: number; color?: string }) {
  const v = useLoop(350, delay);
  return (
    <Animated.View
      style={{
        width: 6, height: 6, borderRadius: 3, backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
      }}
    />
  );
}

/** خلفية المحادثة: رموز التبادل بشفافية خفيفة جداً (زخرفية فقط) */
const GLYPHS: (keyof typeof Ionicons.glyphMap)[] = ['swap-horizontal', 'cash-outline', 'chatbubble-outline', 'shield-checkmark-outline', 'card-outline', 'paper-plane-outline'];
function Wallpaper() {
  const theme = useTheme();
  const color = theme.dark ? 'rgba(255,255,255,0.045)' : 'rgba(7,120,79,0.07)';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.wall]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: 84 }, (_, i) => {
        const row = Math.floor(i / 6);
        return (
          <View key={i} style={[styles.wallCell, { transform: [{ translateX: row % 2 ? 22 : 0 }, { rotate: `${((i * 37) % 50) - 25}deg` }] }]}>
            {i % 5 === 2
              ? <Text style={{ color, fontSize: 20, fontWeight: '900' }}>{i % 2 ? '₽' : 'UM'}</Text>
              : <Ionicons name={GLYPHS[(i * 7) % GLYPHS.length]} size={22} color={color} />}
          </View>
        );
      })}
    </View>
  );
}

/** بداية المحادثة: صورة الطرف الآخر واسمه وتقييمه + تذكير الأمان */
function StartCard({ other }: { other: ProfileLite }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.startCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={{ padding: 3, borderRadius: 40, backgroundColor: theme.primarySoft }}>
        <Avatar name={other.full_name} size={60} />
      </View>
      <View style={{ alignItems: 'center', gap: 3 }}>
        <Text style={{ color: theme.foreground, fontSize: 16, fontWeight: '800', textAlign: 'center', writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{t('chat.tradingWith', { name: other.full_name })}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[styles.statChip, { backgroundColor: theme.surface2 }]}>
            <Ionicons name="star" size={13} color="#f2b526" />
            <Num style={{ color: theme.foreground2, fontSize: 13, fontWeight: '700' }}>{Number(other.rating_avg).toFixed(1)} ({other.rating_count})</Num>
          </View>
          <View style={[styles.statChip, { backgroundColor: theme.surface2 }]} accessibilityLabel={t('profile.trades')}>
            <Ionicons name="swap-horizontal" size={13} color={theme.link} />
            <Num style={{ color: theme.foreground2, fontSize: 13, fontWeight: '700' }}>{other.completed_trades}</Num>
          </View>
        </View>
      </View>
      <View style={[styles.tip, { backgroundColor: theme.accentSoft }]}>
        <Ionicons name="lock-closed" size={13} color={theme.accentText} style={{ marginTop: 2 }} />
        <Text style={{ flex: 1, color: theme.accentText, fontSize: 12, lineHeight: 18, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{t('chat.start')}</Text>
      </View>
    </View>
  );
}

/** فقاعة "يكتب الآن" داخل المحادثة */
function TypingBubble() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (!reduced) Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 10 }).start();
  }, [pop, reduced]);
  return (
    <Animated.View style={[styles.typingBubble, { backgroundColor: theme.chatTheirs, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
      <Dot delay={0} color={theme.muted} /><Dot delay={150} color={theme.muted} /><Dot delay={300} color={theme.muted} />
    </Animated.View>
  );
}

/** زر دائري للعودة إلى أحدث الرسائل، مع عدد الرسائل الجديدة */
function LatestButton({ visible, count, onPress, label }: { visible: boolean; count: number; onPress: () => void; label: string }) {
  const theme = useTheme();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [visible, v]);
  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.latest, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}
    >
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.latestBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Ionicons name="chevron-down" size={22} color={theme.link} />
      </Pressable>
      {count > 0 && (
        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <Num style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>{count > 99 ? '99+' : count}</Num>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingBottom: 12, zIndex: 2,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
    shadowColor: '#022b1c', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  infoBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)', marginEnd: 4 },
  wall: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden', paddingTop: 6, direction: 'ltr' },
  wallCell: { width: '16.66%', height: 64, alignItems: 'center', justifyContent: 'center' },
  dayPill: { paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, shadowColor: '#0e231b', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  systemPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 6, maxWidth: '92%' },
  startCard: { alignSelf: 'center', width: '92%', maxWidth: 340, alignItems: 'center', gap: 10, marginVertical: 12, padding: 16, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, shadowColor: '#0e231b', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  statChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tip: { flexDirection: 'row', gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'stretch' },
  typingBubble: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, marginStart: 2, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20, borderTopStartRadius: 6 },
  latest: { position: 'absolute', bottom: 12, end: 14 },
  latestBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, shadowColor: '#0e231b', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  badge: { position: 'absolute', top: -6, end: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  quick: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
});
