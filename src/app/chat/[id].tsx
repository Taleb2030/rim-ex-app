// شاشة المحادثة (02 §6.2): مثل واتساب، كل صفقة = محادثة (A8).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { useLoop } from '@/lib/motion';
import type { Currency, Message, ProfileLite, Trade } from '@/lib/types';
import { readFile, type LocalFile } from '@/services/media';

/** لون النقطة بجانب رسائل النظام */
const SYSTEM_DOT: Record<string, 'success' | 'danger' | 'warning'> = {
  trade_completed: 'success', owner_confirmed: 'success', taker_confirmed: 'success',
  trade_rejected: 'danger', trade_cancelled: 'danger', trade_expired: 'warning',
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingTop: insets.top + 6, paddingBottom: 10 }}>
      <LinearGradient colors={headerColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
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
                <Text style={{ color: '#ffffff', fontSize: 12 }}>
                  <Num>{Number(other.rating_avg).toFixed(1)}</Num> · <Num>{other.rating_count}</Num>
                </Text>
              </View>
            )}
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
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(r) => r.key}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 8 }}
            onScrollToIndexFailed={({ index }) => setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.5 }), 300)}
            // في القائمة المقلوبة "الذيل" يظهر في الأعلى: رسالة الأمان في بداية المحادثة
            ListFooterComponent={
              <View style={{ alignSelf: 'center', maxWidth: 300, flexDirection: 'row', gap: 8, marginVertical: 8, borderRadius: 16, backgroundColor: theme.accentSoft, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Ionicons name="lock-closed" size={13} color={theme.accentText} style={{ marginTop: 2 }} />
                <Text style={{ flex: 1, color: theme.accentText, fontSize: 12, lineHeight: 18, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{t('chat.start')}</Text>
              </View>
            }
            ListHeaderComponent={error ? <ErrorBox error={error} onRetry={load} /> : undefined}
            renderItem={({ item }) => {
              if (item.kind === 'day') {
                return (
                  <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                    <Text style={{ backgroundColor: theme.surface, color: theme.foreground2, fontSize: 12, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>{dayLabel(item.iso)}</Text>
                  </View>
                );
              }
              const { m, first } = item;
              if (m.type === 'system') {
                const tone = SYSTEM_DOT[m.system_event ?? ''];
                return (
                  <View style={{ alignItems: 'center', paddingVertical: 4, marginTop: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, maxWidth: '92%' }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tone ? theme[tone] : theme.primary }} />
                      <Text style={{ color: theme.foreground2, fontSize: 12, fontWeight: '600', flexShrink: 1 }}>{systemText(m)}</Text>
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

function Dot({ delay }: { delay: number }) {
  const v = useLoop(350, delay);
  return (
    <Animated.View
      style={{
        width: 5, height: 5, borderRadius: 3, backgroundColor: '#a7f3d0',
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
      }}
    />
  );
}
