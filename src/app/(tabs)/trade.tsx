// القسم 2: البيع والشراء (02 §5): عروضي + صفقاتي
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { Screen } from '@/components/Screen';
import {
  Amount, AppText, Badge, Button, Card, Countdown, Empty, ErrorBox, Loading, Notice, Num, OfferStatusBadge, Segmented, TradeStatusBadge, useErrorText,
} from '@/components/ui';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must, rpc, toAppError } from '@/lib/api';
import { canTrade } from '@/lib/canTrade';
import { fmtDateTime, fmtNumber, otherCurrency } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { textDir } from '@/lib/textDir';
import { radius, useTheme } from '@/lib/theme';
import type { Currency, Offer, Trade } from '@/lib/types';

type Tab = 'offers' | 'trades';
type MyOffer = Offer & { note: string | null; created_at: string };
type TradeRow = Trade & { offer: { have_currency: Currency } | null };

export default function TradeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  // ?tab=trades و ?flash=published|updated بعد حفظ عرض
  const params = useLocalSearchParams<{ tab?: string; flash?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'trades' ? 'trades' : 'offers');
  const [seenTab, setSeenTab] = useState(params.tab);
  if (params.tab !== seenTab) {
    setSeenTab(params.tab);
    if (params.tab === 'trades' || params.tab === 'offers') setTab(params.tab);
  }
  const flash = params.flash === 'published' ? t('trade.published') : params.flash === 'updated' ? t('trade.updated') : null;
  useEffect(() => {
    if (!params.flash) return;
    const id = setTimeout(() => router.setParams({ flash: undefined }), 4000);
    return () => clearTimeout(id);
  }, [params.flash]);

  return (
    <Screen
      title={t('trade.title')}
      scroll={false}
      right={canTrade(me) ? <Button variant="primary" icon="add" title={t('trade.newOffer')} onPress={() => router.push('/offer')} style={{ minHeight: 40, paddingHorizontal: 14 }} /> : undefined}
    >
      <View style={{ paddingHorizontal: 20, gap: 12, paddingBottom: 12 }}>
        {flash && <Notice tone="success">{flash}</Notice>}
        <Segmented<Tab> value={tab} onChange={setTab} options={[{ key: 'offers', label: t('trade.tabOffers') }, { key: 'trades', label: t('trade.tabTrades') }]} />
      </View>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {tab === 'offers' ? <MyOffers /> : <MyTrades />}
      </View>
    </Screen>
  );
}

/** قائمة قابلة للسحب للتحديث */
function List({ reload, children }: { reload: () => Promise<void>; children: React.ReactNode }) {
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => { setRefreshing(true); await reload(); setRefreshing(false); }, [reload]);
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
    >
      {children}
    </ScrollView>
  );
}

function MyOffers() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const errorText = useErrorText();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    return must(await supabase.from('offers').select('*').eq('owner_id', me.id).order('created_at', { ascending: false })) as MyOffer[];
  }, [me.id]);
  useDebouncedRealtime(['offers', 'trades'], reload);

  // تأكيد الإلغاء بنافذة الجهاز الأصلية
  const askCancel = (o: MyOffer) => {
    Alert.alert(t('trade.cancelOffer'), t('trade.cancelOfferConfirm'), [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('trade.cancelOffer'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(o.id);
          try {
            await rpc('cancel_offer', { p_offer_id: o.id });
            await reload();
          } catch (e) {
            Alert.alert(errorText(toAppError(e)));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  if (loading && !data) return <Loading />;
  return (
    <List reload={reload}>
      <ErrorBox error={error} onRetry={reload} />
      {data?.length === 0 ? <Empty>{t('trade.offersEmpty')}</Empty> : data?.map((o) => {
        const noteDir = o.note ? textDir(o.note) : undefined;
        return (
          <Card key={o.id} style={{ gap: 10 }}>
            <View style={styles.row}>
              <View style={{ gap: 2, flexShrink: 1 }}>
                <Amount value={o.remaining_amount} currency={o.have_currency} size={18} />
                <AppText variant="small" color={theme.muted}>
                  {t('trade.remaining', { remaining: fmtNumber(o.remaining_amount), total: fmtNumber(o.total_amount) })}
                </AppText>
              </View>
              <OfferStatusBadge status={o.status} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <AppText variant="small" color={theme.link} style={{ fontWeight: '700' }}>{t('home.rate', { rate: fmtNumber(o.rate, 4) })}</AppText>
              <Badge tone={o.allow_partial ? 'teal' : 'slate'}>{o.allow_partial ? t('home.partial') : t('home.onePayment')}</Badge>
              <AppText variant="small" color={theme.muted}>{fmtDateTime(o.created_at, i18n.language)}</AppText>
            </View>
            {o.note && <AppText variant="small" color={theme.foreground2} style={noteDir ? { writingDirection: noteDir } : undefined}>{o.note}</AppText>}
            {o.status === 'open' && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button icon="create-outline" title={t('trade.edit')} onPress={() => router.push({ pathname: '/offer', params: { id: o.id } })} style={{ flex: 1, minHeight: 42 }} />
                <Button variant="danger" icon="close-circle-outline" title={t('trade.cancelOffer')} loading={busyId === o.id} onPress={() => askCancel(o)} style={{ flex: 1, minHeight: 42 }} />
              </View>
            )}
            {o.status === 'locked' && o.locked_by_trade && (
              <Button variant="primary" icon="chatbubbles-outline" title={t('trade.openChat')} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: o.locked_by_trade! } })} style={{ minHeight: 42 }} />
            )}
          </Card>
        );
      })}
    </List>
  );
}

function MyTrades() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe();

  const { data, error, loading, reload } = useAsync(async () => {
    const trades = must(await supabase.from('trades')
      .select('*, offer:offers!trades_offer_id_fkey(have_currency)')
      .or(`owner_id.eq.${me.id},taker_id.eq.${me.id}`)
      .order('started_at', { ascending: false })
      .limit(200)) as unknown as TradeRow[];
    const ids = [...new Set(trades.map((tr) => (tr.owner_id === me.id ? tr.taker_id : tr.owner_id)))];
    const { data: profiles } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
    const names = Object.fromEntries((profiles ?? []).map((p) => [p.id, p.full_name as string]));
    return { trades, names };
  }, [me.id]);
  useDebouncedRealtime(['trades'], reload);

  if (loading && !data) return <Loading />;
  const active = data?.trades.filter((tr) => tr.status === 'active') ?? [];
  const past = data?.trades.filter((tr) => tr.status !== 'active') ?? [];

  const row = (tr: TradeRow) => {
    const isOwner = tr.owner_id === me.id;
    const have = tr.offer?.have_currency ?? 'RUB';
    const other = data?.names[isOwner ? tr.taker_id : tr.owner_id] ?? '';
    const myConfirmed = isOwner ? tr.owner_confirmed_at : tr.taker_confirmed_at;
    const otherConfirmed = isOwner ? tr.taker_confirmed_at : tr.owner_confirmed_at;
    return (
      <Pressable
        key={tr.id}
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/chat/[id]', params: { id: tr.id } })}
        style={({ pressed }) => [styles.tradeCard, { backgroundColor: theme.surface, borderColor: pressed ? theme.primary : theme.border }]}
      >
        <View style={styles.row}>
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{t('trade.with', { name: other })}</AppText>
          {tr.status === 'active' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="time-outline" size={15} color={theme.muted} />
              <Countdown until={tr.expires_at} onExpire={() => setTimeout(reload, 5000)} />
            </View>
          ) : <TradeStatusBadge status={tr.status} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={theme.muted}>{t('trade.youGive')}</AppText>
            <Amount value={isOwner ? tr.amount : tr.counter_amount} currency={isOwner ? have : otherCurrency(have)} size={15} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={theme.muted}>{t('trade.youGet')}</AppText>
            <Amount value={isOwner ? tr.counter_amount : tr.amount} currency={isOwner ? otherCurrency(have) : have} size={15} />
          </View>
        </View>
        {tr.status === 'active' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
            <AppText variant="small" color={myConfirmed ? theme.success : theme.muted}>{myConfirmed ? t('tradeCard.youConfirmed') : t('tradeCard.youNotConfirmed')}</AppText>
            <AppText variant="small" color={otherConfirmed ? theme.success : theme.muted}>{otherConfirmed ? t('tradeCard.otherConfirmed', { name: other }) : t('tradeCard.waitingFor', { name: other })}</AppText>
          </View>
        ) : (
          <Num style={{ color: theme.muted, fontSize: 12 }}>{fmtDateTime(tr.closed_at ?? tr.started_at, i18n.language)}</Num>
        )}
      </Pressable>
    );
  };

  return (
    <List reload={reload}>
      <ErrorBox error={error} onRetry={reload} />
      {data && data.trades.length === 0 && <Empty>{t('trade.tradesEmpty')}</Empty>}
      {active.length > 0 && (
        <View style={{ gap: 8 }}>
          <AppText variant="label" color={theme.foreground2}>{t('trade.active')}</AppText>
          {active.map(row)}
        </View>
      )}
      {past.length > 0 && (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <AppText variant="label" color={theme.foreground2}>{t('trade.past')}</AppText>
          {past.map(row)}
        </View>
      )}
    </List>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tradeCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
});
