// قائمة المحادثات (02 §6.1): كل صفقة = محادثة، الأحدث أولاً
import { useCallback, useState } from 'react';
import { FlatList, I18nManager, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { preview } from '@/components/chat';
import { Screen } from '@/components/Screen';
import { AppText, Avatar, Empty, ErrorBox, Loading, Num, VerifiedMark } from '@/components/ui';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must, rpc } from '@/lib/api';
import { fmtDate, fmtTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { textDir } from '@/lib/textDir';
import { useTheme } from '@/lib/theme';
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

const STATUS_DOT: Record<TradeStatus, string> = {
  active: '#10b981', completed: '#0ea5e9', rejected: '#ef4444', cancelled: '#94a3b8', expired: '#f59e0b',
};

export default function ChatListScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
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
          ListEmptyComponent={<Empty>{t('chat.empty')}</Empty>}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
          ItemSeparatorComponent={() => <View style={{ height: 0.5, backgroundColor: theme.border, marginStart: 76 }} />}
          style={{ backgroundColor: theme.surface }}
          renderItem={({ item: c }) => {
            const tr = data?.trades[c.trade_id];
            if (!tr) return null;
            const other = data?.people[tr.owner_id === me.id ? tr.taker_id : tr.owner_id];
            const last = c.last_type === 'system'
              ? t(`system.${c.last_system_event}`, { owner: tr.owner_id === me.id ? t('common.you') : other?.full_name, taker: tr.taker_id === me.id ? t('common.you') : other?.full_name })
              : c.last_type ? `${c.last_sender_id === me.id ? `${t('common.you')}: ` : ''}${preview({ type: c.last_type, body: c.last_body }, t)}` : '';
            const dir = textDir(c.last_body ?? '') ?? (I18nManager.isRTL ? 'rtl' : 'ltr');
            return (
              <Pressable
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.trade_id } })}
                accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? theme.surface2 : theme.surface })}
              >
                <View>
                  <Avatar name={other?.full_name ?? '?'} size={48} />
                  <View
                    accessibilityLabel={t(`tradeStatus.${tr.status}`)}
                    style={{ position: 'absolute', bottom: 0, end: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: STATUS_DOT[tr.status], borderWidth: 2, borderColor: theme.surface }}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                      <AppText variant="label" numberOfLines={1} style={{ fontSize: 16, flexShrink: 1 }}>{other?.full_name}</AppText>
                      {other && <VerifiedMark status={other.status} />}
                    </View>
                    <Num style={{ fontSize: 12, color: c.unread ? theme.success : theme.muted, fontWeight: c.unread ? '700' : '400' }}>{timeLabel(c.last_at)}</Num>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: theme.muted, fontSize: 14, writingDirection: dir, textAlign: (dir === 'rtl') === I18nManager.isRTL ? 'left' : 'right' }}>{last}</Text>
                    {c.unread > 0 && (
                      <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: theme.success, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                        <Num style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{c.unread > 99 ? '99+' : c.unread}</Num>
                      </View>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
