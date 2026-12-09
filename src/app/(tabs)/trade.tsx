// القسم 2: البيع والشراء (02 §5): عروضي + صفقاتي
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Easing, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { Screen } from '@/components/Screen';
import {
  Amount, AppText, Avatar, Badge, Button, Countdown, ErrorBox, Loading, Notice, Num, OfferStatusBadge, TradeStatusBadge, useErrorText,
} from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { useAppData, useDebouncedRealtime } from '@/hooks/AppData';
import { useCountUp, useLoop, useReducedMotion } from '@/lib/motion';
import { isRTL } from '@/i18n';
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
    <Screen title={t('trade.title')} scroll={false}>
      <View style={{ paddingHorizontal: 20, gap: 14, paddingBottom: 12, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <FadeIn><TradeHero /></FadeIn>
        {flash && <FadeIn key={flash} distance={8}><Notice tone="success">{flash}</Notice></FadeIn>}
        <FadeIn delay={90}>
          <TabSwitch value={tab} onChange={setTab} />
        </FadeIn>
      </View>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {tab === 'offers' ? <MyOffers /> : <MyTrades />}
      </View>
    </Screen>
  );
}

/** الرأس الزمردي: عدد عروضي المفتوحة وصفقاتي النشطة + زر "عرض جديد" الذهبي */
function TradeHero() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const { activeTrades } = useAppData();
  const { data: openCount, reload } = useAsync(async () => {
    const { count } = await supabase.from('offers').select('id', { count: 'exact', head: true }).eq('owner_id', me.id).eq('status', 'open');
    return count ?? 0;
  }, [me.id]);
  useDebouncedRealtime(['offers'], reload);
  const offersShown = useCountUp(openCount ?? 0);
  const tradesShown = useCountUp(activeTrades);
  const colors = theme.hero;
  const verified = canTrade(me);

  return (
    <View style={styles.heroShadow}>
      <View style={styles.hero}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '500' }}>{t('trade.subtitle')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <HeroStat icon="pricetags-outline" value={offersShown ?? 0} label={t('trade.openOffers')} />
          <HeroStat icon="swap-horizontal" value={tradesShown ?? 0} label={t('trade.activeTrades')} />
        </View>
        {verified && (
          <Pressable
            onPress={() => { Haptics.selectionAsync().catch(() => undefined); router.push('/offer'); }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          >
            <LinearGradient colors={['#ffe07a', '#f2b526']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]} />
            <Ionicons name="add-circle" size={22} color="#0a5c3e" />
            <Text style={{ color: '#0a5c3e', fontSize: 16, fontWeight: '800' }}>{t('trade.newOffer')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function HeroStat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: number; label: string }) {
  return (
    <View style={styles.heroStat}>
      <View style={styles.heroStatIcon}><Ionicons name={icon} size={18} color="#ffe07a" /></View>
      <View style={{ flex: 1 }}>
        <Num style={{ color: '#ffffff', fontSize: 24, fontWeight: '800', textAlign: 'auto' }}>{fmtNumber(Math.round(value), 0)}</Num>
        <Text style={{ color: '#ffffff', fontSize: 12 }} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}

/** تبويبان بمؤشر ينزلق بينهما (يتبع اتجاه اللغة) */
function TabSwitch({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [pos] = useState(() => new Animated.Value(value === 'offers' ? 0 : 1));
  useEffect(() => {
    const to = value === 'offers' ? 0 : 1;
    if (reduced) { pos.setValue(to); return; }
    Animated.spring(pos, { toValue: to, friction: 9, tension: 90, useNativeDriver: true }).start();
  }, [value, pos, reduced]);
  const half = Math.max(0, (width - 8) / 2);
  const translateX = pos.interpolate({ inputRange: [0, 1], outputRange: [0, isRTL() ? -half : half] });
  const tabs: { key: Tab; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    { key: 'offers', icon: 'pricetags-outline', label: t('trade.tabOffers') },
    { key: 'trades', icon: 'chatbubbles-outline', label: t('trade.tabTrades') },
  ];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.tabs, { backgroundColor: theme.surface2, borderColor: theme.border }]}
      accessibilityRole="tablist"
    >
      {width > 0 && (
        <Animated.View style={[styles.tabIndicator, { width: half, backgroundColor: theme.surface, transform: [{ translateX }] }]} />
      )}
      {tabs.map((tb) => {
        const on = value === tb.key;
        return (
          <Pressable
            key={tb.key}
            onPress={() => { if (!on) { Haptics.selectionAsync().catch(() => undefined); onChange(tb.key); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={styles.tab}
          >
            <Ionicons name={tb.icon} size={17} color={on ? theme.link : theme.muted} />
            <Text style={{ color: on ? theme.foreground : theme.muted, fontWeight: on ? '800' : '600', fontSize: 14 }} numberOfLines={1}>{tb.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** حالة فارغة برسم بسيط يطفو، وزر اختياري */
function EmptyState({ icon, text, action }: { icon: keyof typeof Ionicons.glyphMap; text: string; action?: ReactNode }) {
  const theme = useTheme();
  const float = useLoop(1800);
  return (
    <FadeIn delay={120} style={{ alignItems: 'center', paddingVertical: 36, gap: 14 }}>
      <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={34} color={theme.link} />
        </View>
      </Animated.View>
      <AppText color={theme.muted} style={{ textAlign: 'center' }}>{text}</AppText>
      {action}
    </FadeIn>
  );
}

/** شريط "كم بقي من العرض" يمتلئ عند الظهور */
function Progress({ value, color }: { value: number; color: string }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(reduced ? value : 0));
  useEffect(() => {
    if (reduced) { v.setValue(value); return; }
    Animated.timing(v, { toValue: value, duration: 700, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, value, reduced]);
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.surface2, overflow: 'hidden' }}>
      <Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

/** رمز العملة في مربع ملوّن (₽ أخضر، UM ذهبي) */
function CurrencyChip({ currency }: { currency: Currency }) {
  const theme = useTheme();
  const rub = currency === 'RUB';
  return (
    <View style={[styles.chip, { backgroundColor: rub ? theme.primary : '#f2b526' }]}>
      <Text style={{ color: rub ? '#ffffff' : '#0a5c3e', fontWeight: '800', fontSize: rub ? 20 : 14 }}>{rub ? '₽' : 'UM'}</Text>
    </View>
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
      {data?.length === 0 ? (
        <EmptyState
          icon="pricetags-outline"
          text={t('trade.offersEmpty')}
          action={canTrade(me) ? <Button variant="primary" icon="add" title={t('trade.newOffer')} onPress={() => router.push('/offer')} /> : undefined}
        />
      ) : data?.map((o, i) => {
        const noteDir = o.note ? textDir(o.note) : undefined;
        const left = Number(o.total_amount) > 0 ? Number(o.remaining_amount) / Number(o.total_amount) : 0;
        const tint = o.have_currency === 'RUB' ? theme.primary : '#e0a21b';
        return (
          <FadeIn key={o.id} delay={Math.min(i, 8) * 55}>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, o.status !== 'open' && o.status !== 'locked' && { opacity: 0.7 }]}>
              <View style={styles.row}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
                  <CurrencyChip currency={o.have_currency} />
                  <View style={{ gap: 2, flexShrink: 1 }}>
                    <Amount value={o.remaining_amount} currency={o.have_currency} size={19} />
                    <AppText variant="small" color={theme.muted}>
                      {t('trade.remaining', { remaining: fmtNumber(o.remaining_amount), total: fmtNumber(o.total_amount) })}
                    </AppText>
                  </View>
                </View>
                <OfferStatusBadge status={o.status} />
              </View>
              <Progress value={left} color={tint} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <View style={{ backgroundColor: theme.accentSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 12 }}>{t('home.rate', { rate: fmtNumber(o.rate, 4) })}</Text>
                </View>
                <Badge tone={o.allow_partial ? 'teal' : 'slate'}>{o.allow_partial ? t('home.partial') : t('home.onePayment')}</Badge>
                <AppText variant="small" color={theme.muted}>{fmtDateTime(o.created_at, i18n.language)}</AppText>
              </View>
              {o.note && (
                <View style={{ backgroundColor: theme.surface2, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <AppText variant="small" color={theme.foreground2} style={noteDir ? { writingDirection: noteDir } : undefined}>{o.note}</AppText>
                </View>
              )}
              {o.status === 'open' && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button icon="create-outline" title={t('trade.edit')} onPress={() => router.push({ pathname: '/offer', params: { id: o.id } })} style={{ flex: 1, minHeight: 42 }} />
                  <Button variant="danger" icon="close-circle-outline" title={t('trade.cancelOffer')} loading={busyId === o.id} onPress={() => askCancel(o)} style={{ flex: 1, minHeight: 42 }} />
                </View>
              )}
              {o.status === 'locked' && o.locked_by_trade && (
                <Button variant="primary" icon="chatbubbles-outline" title={t('trade.openChat')} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: o.locked_by_trade! } })} style={{ minHeight: 42 }} />
              )}
            </View>
          </FadeIn>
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
    const activeNow = tr.status === 'active';
    return (
      <Pressable
        key={tr.id}
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/chat/[id]', params: { id: tr.id } })}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: theme.surface, borderColor: activeNow ? theme.primary + '55' : theme.border, transform: [{ scale: pressed ? 0.985 : 1 }] },
          !activeNow && { opacity: 0.85 },
        ]}
      >
        <View style={styles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
            <Avatar name={other || '?'} size={38} />
            <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{t('trade.with', { name: other })}</AppText>
          </View>
          {activeNow ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="time-outline" size={15} color={theme.muted} />
              <Countdown until={tr.expires_at} onExpire={() => setTimeout(reload, 5000)} />
            </View>
          ) : <TradeStatusBadge status={tr.status} />}
        </View>

        <View style={[styles.swapBox, { backgroundColor: theme.surface2 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={theme.muted}>{t('trade.youGive')}</AppText>
            <Amount value={isOwner ? tr.amount : tr.counter_amount} currency={isOwner ? have : otherCurrency(have)} size={15} />
          </View>
          <View style={[styles.swapIcon, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="arrow-forward" size={16} color={theme.link} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
          </View>
          <View style={{ flex: 1, gap: 2, alignItems: 'flex-end' }}>
            <AppText variant="small" color={theme.muted}>{t('trade.youGet')}</AppText>
            <Amount value={isOwner ? tr.counter_amount : tr.amount} currency={isOwner ? otherCurrency(have) : have} size={15} align="end" />
          </View>
        </View>

        {activeNow ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <ConfirmChip done={!!myConfirmed} text={myConfirmed ? t('tradeCard.youConfirmed') : t('tradeCard.youNotConfirmed')} />
            <ConfirmChip done={!!otherConfirmed} text={otherConfirmed ? t('tradeCard.otherConfirmed', { name: other }) : t('tradeCard.waitingFor', { name: other })} />
          </View>
        ) : (
          // التاريخ فيه اسم الشهر بالعربية: نص باتجاه الواجهة، لا Num (الذي يفرض اليسار فيبعثر الترتيب)
          <AppText variant="small" color={theme.muted}>{fmtDateTime(tr.closed_at ?? tr.started_at, i18n.language)}</AppText>
        )}
      </Pressable>
    );
  };

  return (
    <List reload={reload}>
      <ErrorBox error={error} onRetry={reload} />
      {data && data.trades.length === 0 && <EmptyState icon="chatbubbles-outline" text={t('trade.tradesEmpty')} />}
      {active.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionLabel dot={theme.primary} live>{t('trade.active')}</SectionLabel>
          {active.map((tr, i) => <FadeIn key={tr.id} delay={i * 55}>{row(tr)}</FadeIn>)}
        </View>
      )}
      {past.length > 0 && (
        <View style={{ gap: 10, paddingTop: 6 }}>
          <SectionLabel dot={theme.muted}>{t('trade.past')}</SectionLabel>
          {past.map((tr, i) => <FadeIn key={tr.id} delay={Math.min(active.length + i, 8) * 55}>{row(tr)}</FadeIn>)}
        </View>
      )}
    </List>
  );
}

/** عنوان قسم بنقطة ملوّنة. live: النقطة تنبض بهدوء (صفقات جارية الآن) */
function SectionLabel({ children, dot, live = false }: { children: string; dot: string; live?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
      {live ? <PulseDot color={dot} /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
      <AppText variant="label" color={theme.foreground2}>{children}</AppText>
    </View>
  );
}

function PulseDot({ color }: { color: string }) {
  const v = useLoop(1100);
  return (
    <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View
        style={{
          position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
        }}
      />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

/** تأكيد طرف: علامة خضراء إذا أكّد، وإلا دائرة رمادية. تقفز العلامة لحظة التأكيد */
function ConfirmChip({ done, text }: { done: boolean; text: string }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(1));
  const [was] = useState(done);
  useEffect(() => {
    // نقفز فقط عند التحول إلى "أكّد" أثناء العرض، لا عند الفتح
    if (!done || done === was || reduced) return;
    pop.setValue(0.4);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 150, useNativeDriver: true }).start();
  }, [done, was, pop, reduced]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: done ? theme.successSoft : theme.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, flexShrink: 1 }}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={done ? theme.success : theme.muted} />
      </Animated.View>
      <AppText variant="small" color={done ? theme.success : theme.foreground2} numberOfLines={1} style={{ flexShrink: 1 }}>{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  card: {
    borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 12,
    shadowColor: '#0e231b', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  heroShadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  hero: { borderRadius: radius.xl, padding: 16, gap: 14, overflow: 'hidden' },
  heroStat: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroStatIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  cta: {
    minHeight: 50, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  tabIndicator: {
    position: 'absolute', top: 4, bottom: 4, start: 4, borderRadius: 999,
    shadowColor: '#0e231b', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42 },
  chip: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  swapBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, padding: 12 },
  swapIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
