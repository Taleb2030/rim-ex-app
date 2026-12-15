// قائمة المحادثات (02 §6.1): كل صفقة = محادثة، الأحدث أولاً
import { useCallback, useEffect, useState } from 'react';
import { Animated, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { isRTL } from '@/i18n';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMaybeMe, useMe } from '@/auth/AuthProvider';
import { GuestPrompt } from '@/components/Guest';
import { preview } from '@/components/chat';
import { Screen } from '@/components/Screen';
import { AppText, Avatar, ErrorBox, Loading, Num, VerifiedMark } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { useLoop, useReducedMotion } from '@/lib/motion';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must, rpc } from '@/lib/api';
import { fmtDate, fmtTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { textDir } from '@/lib/textDir';
import { radius, useTheme, space } from '@/lib/theme';
import type { MessageType, ProfileLite, TradeStatus } from '@/lib/types';

type Conversation = {
  trade_id: string;
  last_type: MessageType | null;
  last_body: string | null;
  last_system_event: string | null;
  last_sender_id: string | null;
  last_at: string;
  unread: number;
};

/** الزائر بلا حساب: دعوة لإنشاء حساب بدل المحادثات */
export default function ChatListScreen() {
  const { t } = useTranslation();
  const me = useMaybeMe();
  if (me) return <MyChatsScreen />;
  return (
    <Screen title={t('chat.title')} scroll={false}>
      <GuestPrompt icon="chatbubbles-outline" title={t('guest.chatTitle')} text={t('guest.chatText')} />
    </Screen>
  );
}

function MyChatsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  // نقطة الحالة: أخضر للصفقة النشطة، وأخضر داكن 30% لغيرها
  const statusDot: Record<TradeStatus, string> = {
    active: theme.green, completed: theme.offlineDot, rejected: theme.offlineDot, cancelled: theme.offlineDot, expired: theme.offlineDot,
  };
  const me = useMe();
  const [refreshing, setRefreshing] = useState(false);

  const { data, error, loading, reload } = useAsync(async () => {
    const convs = await rpc<Conversation[]>('my_conversations');
    if (!convs.length) return { convs, trades: {}, people: {} };
    const trades = must(await supabase.from('trades').select('id, owner_id, taker_id, status').in('id', convs.map((c) => c.trade_id))) as { id: string; owner_id: string; taker_id: string; status: TradeStatus }[];
    const otherIds = [...new Set(trades.map((tr) => (tr.owner_id === me.id ? tr.taker_id : tr.owner_id)))];
    const people = must(await supabase.from('profiles').select('id, username, full_name, status, rating_avg, rating_count, completed_trades').in('id', otherIds)) as ProfileLite[];
    return {
      convs,
      trades: Object.fromEntries(trades.map((tr) => [tr.id, tr])) as Record<string, (typeof trades)[number]>,
      people: Object.fromEntries(people.map((p) => [p.id, p])) as Record<string, ProfileLite>,
    };
  }, [me.id]);

  useDebouncedRealtime(['messages', 'trades'], reload);

  const onRefresh = useCallback(async () => { setRefreshing(true); await reload(); setRefreshing(false); }, [reload]);

  const timeLabel = (iso: string) => {
    const d = new Date(iso);
    return d.toDateString() === new Date().toDateString() ? fmtTime(iso, i18n.language) : fmtDate(iso, i18n.language);
  };

  return (
    <Screen title={t('chat.title')} scroll={false}>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : (
        <FlatList
          data={data?.convs ?? []}
          keyExtractor={(c) => c.trade_id}
          ListEmptyComponent={<EmptyChats text={t('chat.empty')} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ paddingHorizontal: space.page, paddingTop: 4, paddingBottom: 24, maxWidth: 720, width: '100%', alignSelf: 'center' }}
          renderItem={({ item: c, index }) => {
            const tr = data?.trades[c.trade_id];
            if (!tr) return null;
            const other = data?.people[tr.owner_id === me.id ? tr.taker_id : tr.owner_id];
            const system = c.last_type === 'system';
            const last = system
              ? t(`system.${c.last_system_event}`, { owner: tr.owner_id === me.id ? t('common.you') : other?.full_name, taker: tr.taker_id === me.id ? t('common.you') : other?.full_name })
              : c.last_type ? preview({ type: c.last_type, body: c.last_body }, t) : '';
            // "أنت:" نص منفصل باتجاه الواجهة، والرسالة باتجاهها هي: لا تختلط "مرحبا :You"
            const mineLast = !system && !!c.last_type && c.last_sender_id === me.id;
            const uiDir = isRTL() ? 'rtl' : 'ltr';
            const dir = c.last_type === 'text' ? textDir(c.last_body ?? '') ?? uiDir : uiDir;
            const unread = c.unread > 0;
            return (
              <FadeIn delay={Math.min(index, 10) * 45}>
                <Pressable
                  onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.trade_id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.row,
                    { backgroundColor: unread ? theme.primarySoft : theme.card, borderColor: theme.border },
                    pressed && { transform: [{ scale: 0.985 }] },
                  ]}
                >
                  <View>
                    <Avatar name={other?.full_name ?? '?'} size={52} />
                    <View
                      accessibilityLabel={t(`tradeStatus.${tr.status}`)}
                      style={{ position: 'absolute', bottom: 0, end: 0, width: 15, height: 15, borderRadius: 8, backgroundColor: statusDot[tr.status], borderWidth: 2.5, borderColor: theme.surface }}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                        <AppText variant="label" numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', flexShrink: 1 }}>{other?.full_name}</AppText>
                        {other && <VerifiedMark status={other.status} />}
                      </View>
                      {/* الوقت/التاريخ بالعربية فيه "م/ص" أو اسم الشهر: باتجاه الواجهة لا Num */}
                      <Text style={{ fontSize: 12, color: unread ? theme.link : theme.muted, fontWeight: unread ? '700' : '400', writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{timeLabel(c.last_at)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        {mineLast && <Text style={{ color: theme.muted, fontSize: 14, writingDirection: uiDir }}>{t('common.you')}:</Text>}
                        {/* textAlign 'left' = بداية الواجهة (تنقلب في العربية)، فتلتصق الرسالة بـ "أنت:" */}
                        <Text numberOfLines={1} style={{ flex: 1, color: unread ? theme.foreground : theme.muted, fontWeight: unread ? '600' : '400', fontSize: 14, writingDirection: dir, textAlign: 'left' }}>{last}</Text>
                      </View>
                      {unread && <UnreadBadge count={c.unread} />}
                    </View>
                  </View>
                </Pressable>
              </FadeIn>
            );
          }}
        />
      )}
    </Screen>
  );
}

const Separator = () => <View style={{ height: 10 }} />;

/** عدد غير المقروء: يقفز قفزة صغيرة عند ظهوره وكلما زاد */
function UnreadBadge({ count }: { count: number }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(0.4));
  useEffect(() => {
    if (reduced) { pop.setValue(1); return; }
    pop.setValue(0.4);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [count, pop, reduced]);
  return (
    <Animated.View style={[styles.unread, { backgroundColor: theme.primary, transform: [{ scale: pop }] }]}>
      <Num style={{ color: theme.primaryForeground, fontSize: 12, fontWeight: '700' }}>{count > 99 ? '99+' : count}</Num>
    </Animated.View>
  );
}

/** لا محادثات بعد: فقاعتان تطفوان */
function EmptyChats({ text }: { text: string }) {
  const theme = useTheme();
  const float = useLoop(1800);
  return (
    <FadeIn delay={120} style={{ alignItems: 'center', paddingVertical: 48, gap: 14 }}>
      <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chatbubbles-outline" size={38} color={theme.link} />
        </View>
      </Animated.View>
      <AppText color={theme.muted} style={{ textAlign: 'center' }}>{text}</AppText>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 76, borderRadius: radius.lg, borderWidth: 1 },
  unread: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
