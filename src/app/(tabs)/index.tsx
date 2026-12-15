// القسم 1: الرئيسية (02 §4) — أفضل سعر الآن + قائمة العروض + بدء صفقة.
// مفتوحة للزائر بلا حساب: العروض من public_offers() (بلا أسماء)، والتحديث بالسحب.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Image, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { OFFER_SELECT, OfferCard, StartTradeSheet, fromPublicOffer, type OfferWithOwner } from '@/components/offers';
import { SignInPill } from '@/components/Guest';
import { Screen } from '@/components/Screen';
import { AppText, ErrorBox, Loading, Num, Segmented } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { useMaybeMe } from '@/auth/AuthProvider';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { useCountUp, useFadeUp, useLoop, useReducedMotion } from '@/lib/motion';
import { supabase } from '@/lib/supabase';
import { radius, space, useTheme } from '@/lib/theme';
import { Text } from '@/components/Text';
import { AvatarMenuButton } from '@/components/QuickMenu';
import type { Currency } from '@/lib/types';

type Sort = 'best' | 'newest';

/** نصف زر التبديل (52) ناقص نصف الفراغ بين المربعين (12) + هامش: لا نص تحت الزر */
const SWAP_CLEAR = 12 + 26 - 6 + 6;

export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  // ?offer=id من إشعار "عرض جديد" (الخطوة 6) → نفتح التبويب الصحيح وننزل إليه
  const params = useLocalSearchParams<{ offer?: string }>();
  const focusOffer = params.offer ?? null;
  const [tab, setTab] = useState<Currency>('RUB');
  const [sort, setSort] = useState<Sort>('best');
  const [selected, setSelected] = useState<OfferWithOwner | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const list = useRef<FlatList<OfferWithOwner>>(null);
  const heroIn = useFadeUp();
  const me = useMaybeMe();
  const guest = !me;

  const { data, error, loading, reload } = useAsync(async () => {
    // الزائر: القائمة العامة فقط (لا يقرأ الجداول)
    if (guest) return (must(await supabase.rpc('public_offers')) as Parameters<typeof fromPublicOffer>[0][]).map(fromPublicOffer);
    const [offers, blocks] = await Promise.all([
      supabase.from('offers').select(OFFER_SELECT).in('status', ['open', 'locked']).limit(500),
      supabase.from('user_blocks').select('blocked_id'),
    ]);
    // عروض من حظرتهم لا تظهر
    const hidden = new Set(((blocks.data ?? []) as { blocked_id: string }[]).map((b) => b.blocked_id));
    return (must(offers) as unknown as OfferWithOwner[]).filter((o) => !hidden.has(o.owner_id));
  }, [guest]);

  // تحديث مباشر: عرض جديد، قُفل، عاد مفتوحاً
  useDebouncedRealtime(['offers'], reload);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const offers = useMemo(() => {
    const items = (data ?? []).filter((o) => o.have_currency === tab);
    // الأفضل سعراً: لمن يريد الروبل الأقل أولاً، ولمن يريد الأوقية الأعلى أولاً. المقفلة في الآخر.
    const byPrice = (a: OfferWithOwner, b: OfferWithOwner) => (tab === 'RUB' ? a.rate - b.rate : b.rate - a.rate);
    const byNewest = (a: OfferWithOwner, b: OfferWithOwner) => b.created_at.localeCompare(a.created_at);
    return items.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return sort === 'best' ? byPrice(a, b) || byNewest(a, b) : byNewest(a, b);
    });
  }, [data, tab, sort]);

  // التبويب الصحيح للعرض القادم من الإشعار (تعديل الحالة أثناء الرسم عند تغيّر المصدر)
  const [focusHandled, setFocusHandled] = useState<string | null>(null);
  if (focusOffer && data && focusHandled !== focusOffer) {
    const o = data.find((x) => x.id === focusOffer);
    if (o) {
      setFocusHandled(focusOffer);
      if (o.have_currency !== tab) setTab(o.have_currency);
    }
  }
  useEffect(() => {
    if (!focusOffer || focusHandled !== focusOffer) return;
    const index = offers.findIndex((o) => o.id === focusOffer);
    if (index >= 0) requestAnimationFrame(() => list.current?.scrollToIndex({ index, viewPosition: 0.4, animated: true }));
  }, [focusOffer, focusHandled, offers]);

  const stats = useMemo(() => {
    const open = (data ?? []).filter((o) => o.status === 'open');
    const rub = open.filter((o) => o.have_currency === 'RUB').map((o) => Number(o.rate));
    const um = open.filter((o) => o.have_currency === 'UM').map((o) => Number(o.rate));
    return {
      bestRub: rub.length ? Math.min(...rub) : null, // لمن يريد الروبل: الأقل أوقية مقابل الروبل
      bestUm: um.length ? Math.max(...um) : null, // لمن يريد الأوقية: الأكثر أوقية مقابل الروبل
      openRub: rub.length,
      openUm: um.length,
    };
  }, [data]);

  const choose = (next: Currency) => { setTab(next); if (focusOffer) router.setParams({ offer: undefined }); };

  // تمرير متوازي: البطاقة الرئيسية تتأخر قليلاً وتخفت أثناء النزول، وتتمدد عند السحب للتحديث
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);
  const parallax = {
    opacity: scrollY.interpolate({ inputRange: [0, 260], outputRange: [1, 0.25], extrapolate: 'clamp' }),
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [0, 260], outputRange: [0, 90], extrapolate: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-140, 0], outputRange: [1.06, 1], extrapolate: 'clamp' }) },
    ],
  };

  const header = (
    <View style={{ gap: space.section, paddingBottom: 12 }}>
      <Animated.View style={[heroIn, parallax]}>
        <Hero tab={tab} onChoose={choose} stats={stats} />
      </Animated.View>
      <FadeIn delay={260} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="heading" style={{ flexShrink: 1 }}>{t('home.offersTitle')}</AppText>
          <CountPill count={offers.length} />
        </View>
        <Segmented<Sort> value={sort} onChange={setSort} options={[{ key: 'best', label: t('home.sortBest') }, { key: 'newest', label: t('home.sortNewest') }]} />
      </FadeIn>
      <ErrorBox error={error} onRetry={reload} />
    </View>
  );

  return (
    <Screen
      scroll={false}
      left={<Image source={require('../../../assets/brand.png')} style={{ width: 42, height: 42, borderRadius: 13 }} accessibilityIgnoresInvertColors />}
      title={<Greeting />}
      right={me ? <AvatarMenuButton name={me.full_name ?? ''} /> : <SignInPill />}
    >
      <Animated.FlatList
        ref={list}
        data={loading && !data ? [] : offers}
        key={`${tab}-${sort}`}
        keyExtractor={(o) => o.id}
        renderItem={({ item, index }) => <OfferCard offer={item} index={index} onOpen={setSelected} highlight={item.id === focusOffer} />}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={header}
        ListEmptyComponent={loading && !data ? <Loading /> : <EmptyOffers />}
        contentContainerStyle={{ paddingHorizontal: space.page, paddingTop: 4, paddingBottom: 28, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollToIndexFailed={({ index }) => setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.4 }), 300)}
      />
      <StartTradeSheet offer={selected} onClose={() => setSelected(null)} onTaken={reload} />
    </Screen>
  );
}

const Separator = () => <View style={{ height: 12 }} />;

/** تحية حسب الوقت + الاسم الأول */
function Greeting() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMaybeMe();
  const [hour] = useState(() => new Date().getHours());
  const key = hour < 12 && hour >= 4 ? 'home.greetMorning' : hour < 18 && hour >= 12 ? 'home.greetAfternoon' : 'home.greetEvening';
  const first = me?.full_name?.trim().split(/\s+/)[0] ?? '';
  return (
    <View style={{ flexShrink: 1 }}>
      <AppText variant="small" color={theme.foreground2} style={{ fontSize: 13, fontWeight: '500' }}>{me ? t(key) : t('guest.welcome')}</AppText>
      <AppText variant="title" numberOfLines={1} style={{ fontSize: 22, fontWeight: '700' }}>{first || t('app.name')}</AppText>
    </View>
  );
}

type Stats = { bestRub: number | null; bestUm: number | null; openRub: number; openUm: number };

/** البطاقة الرئيسية الخضراء الصلبة: أفضل سعر في الاتجاهين، وزر ذهبي بحد أخضر في الوسط يبدّل الاتجاه */
function Hero({ tab, onChoose, stats }: { tab: Currency; onChoose: (c: Currency) => void; stats: Stats }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [spin] = useState(() => new Animated.Value(tab === 'RUB' ? 0 : 1));
  useEffect(() => {
    const to = tab === 'RUB' ? 0 : 1;
    if (reduced) { spin.setValue(to); return; }
    Animated.spring(spin, { toValue: to, friction: 6, tension: 70, useNativeDriver: true }).start();
  }, [tab, spin, reduced]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const swap = () => {
    Haptics.selectionAsync().catch(() => undefined);
    onChoose(tab === 'RUB' ? 'UM' : 'RUB');
  };

  return (
    <View>
      <View style={[styles.hero, { backgroundColor: theme.hero }]}>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <LiveDot />
          <AppText variant="label" color={theme.heroFg} style={{ flex: 1 }}>{t('home.bestNow')}</AppText>
        </View>

        <View>
          <View style={{ flexDirection: 'row', gap: 12 }} accessibilityRole="tablist">
            <RateTile side="start" active={tab === 'RUB'} onPress={() => onChoose('RUB')} title={t('home.tabRub')} subtitle={t('home.forRub')} rate={stats.bestRub} count={stats.openRub} />
            <RateTile side="end" active={tab === 'UM'} onPress={() => onChoose('UM')} title={t('home.tabUm')} subtitle={t('home.forUm')} rate={stats.bestUm} count={stats.openUm} />
          </View>
          {/* زر التبديل الذهبي بين المربعين */}
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <Pressable onPress={swap} accessibilityRole="button" accessibilityLabel={t('home.swap')} hitSlop={6} style={({ pressed }) => [styles.swap, { backgroundColor: theme.gold, borderColor: theme.hero, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
              <Animated.View style={{ transform: [{ rotate }] }}>
                <Ionicons name="swap-horizontal" size={22} color={theme.onGold} />
              </Animated.View>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

/** لا عروض: رسم بسيط بدل سطر نصي */
function EmptyOffers() {
  const { t } = useTranslation();
  const theme = useTheme();
  const float = useLoop(1800);
  return (
    <FadeIn delay={200} style={{ alignItems: 'center', paddingVertical: 36, gap: 12 }}>
      <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="swap-horizontal" size={34} color={theme.link} />
        </View>
      </Animated.View>
      <AppText color={theme.muted} style={{ textAlign: 'center' }}>{t('home.empty')}</AppText>
    </FadeIn>
  );
}

/**
 * مربع "أفضل سعر" على البطاقة الخضراء: النشط بطاقة بيضاء، والآخر كريمي 10% بحد كريمي رفيع.
 * side: جهة المربع، فتُضاف مسافة على الجهة المجاورة لزر التبديل حتى لا يقع نص تحته. يقفز قفزة صغيرة حين يصبح نشطاً
 */
function RateTile({ side, active, onPress, title, subtitle, rate, count }: { side: 'start' | 'end'; active: boolean; onPress: () => void; title: string; subtitle: string; rate: number | null; count: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const shown = useCountUp(rate);
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active || reduced) return;
    pop.setValue(0.94);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [active, pop, reduced]);
  const fg = active ? theme.ink : theme.heroFg;
  const fg2 = active ? theme.green : theme.heroFg2;
  // السعر: أخضر داكن على البطاقة البيضاء، وذهبي على الأخضر
  const rateColor = active ? theme.ink : theme.gold;
  return (
    <Animated.View style={{ flex: 1, transform: [{ scale: pop }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          styles.tile,
          side === 'start' ? { paddingEnd: SWAP_CLEAR } : { paddingStart: SWAP_CLEAR },
          active ? { backgroundColor: theme.white, borderColor: theme.white } : { backgroundColor: theme.heroCream, borderColor: theme.heroCreamBorder },
          { transform: [{ scale: pressed ? 0.97 : 1 }] },
        ]}
      >
        <AppText variant="label" color={fg} numberOfLines={1}>{title}</AppText>
        <AppText variant="small" color={fg2} style={{ fontSize: 11 }} numberOfLines={1}>{subtitle}</AppText>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: rateColor, fontSize: 40, lineHeight: 50, fontWeight: '700', letterSpacing: -0.5, marginTop: 4, writingDirection: 'ltr', textAlign: 'auto' }}>
          {shown == null ? '—' : fmtNumber(shown, 2)}
        </Text>
        {/* الوحدة وعدد العروض سطران منفصلان: لا نخلط "أوقية / 1 روبل · 5 عروض" في نص واحد */}
        {rate == null ? (
          <AppText variant="small" color={fg2} style={{ fontSize: 11 }} numberOfLines={2}>{t('home.noOpen')}</AppText>
        ) : (
          <>
            <AppText variant="small" color={fg2} style={{ fontSize: 11 }} numberOfLines={1}>{`${t('currency.UM')} / 1 ${t('currency.RUB')}`}</AppText>
            <AppText variant="small" color={fg2} style={{ fontSize: 11 }} numberOfLines={1}>{t('home.openCount', { count })}</AppText>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** نقطة "مباشر" تنبض بهدوء: الأسعار تتحدث لحظياً */
function LiveDot() {
  const theme = useTheme();
  const v = useLoop(1100);
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View
        style={{
          position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: theme.gold,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
        }}
      />
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.gold }} />
    </View>
  );
}

/** عدد العروض بجانب العنوان: يقفز قفزة صغيرة كلما تغيّر */
function CountPill({ count }: { count: number }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) return;
    pop.setValue(0.7);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [count, pop, reduced]);
  return (
    <Animated.View style={{ backgroundColor: theme.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, transform: [{ scale: pop }] }}>
      <Num style={{ color: theme.link, fontWeight: '700', fontSize: 13 }}>{fmtNumber(count, 0)}</Num>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: 16, overflow: 'hidden' },
  tile: { flex: 1, gap: 2, borderRadius: radius.lg, borderWidth: 1, padding: 12, minHeight: 140 },
  // 44 للمس + حد أخضر 4px من كل جهة
  swap: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 4 },
});
