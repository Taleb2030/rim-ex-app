// القسم 1: الرئيسية (02 §4) — أفضل سعر الآن + قائمة العروض + بدء صفقة
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { OFFER_SELECT, OfferCard, StartTradeSheet, type OfferWithOwner } from '@/components/offers';
import { Screen } from '@/components/Screen';
import { AppText, ErrorBox, LanguageButton, Loading, Num, Segmented } from '@/components/ui';
import { Glyph, Orb } from '@/components/Ambient';
import { FadeIn } from '@/components/FadeIn';
import { useMe } from '@/auth/AuthProvider';
import { useAppData, useDebouncedRealtime } from '@/hooks/AppData';
import { canTrade } from '@/lib/canTrade';
import { useAsync } from '@/hooks/useAsync';
import { must } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { useCountUp, useFadeUp, useLoop, useReducedMotion } from '@/lib/motion';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/lib/theme';
import type { Currency } from '@/lib/types';

type Sort = 'best' | 'newest';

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

  const { data, error, loading, reload } = useAsync(async () => {
    return must(await supabase.from('offers').select(OFFER_SELECT).in('status', ['open', 'locked']).limit(500)) as unknown as OfferWithOwner[];
  }, []);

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
    <View style={{ gap: 18, paddingBottom: 12 }}>
      <Animated.View style={[heroIn, parallax]}>
        <Hero tab={tab} onChoose={choose} stats={stats} />
      </Animated.View>
      <QuickActions />
      <FadeIn delay={260} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="heading" style={{ flexShrink: 1 }}>{t('home.offersTitle')}</AppText>
          <View style={{ backgroundColor: theme.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Num style={{ color: theme.link, fontWeight: '800', fontSize: 13 }}>{fmtNumber(offers.length, 0)}</Num>
          </View>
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
      right={<LanguageButton />}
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
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28, maxWidth: 720, width: '100%', alignSelf: 'center' }}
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
  const me = useMe();
  const [hour] = useState(() => new Date().getHours());
  const key = hour < 12 && hour >= 4 ? 'home.greetMorning' : hour < 18 && hour >= 12 ? 'home.greetAfternoon' : 'home.greetEvening';
  const first = me.full_name?.trim().split(/\s+/)[0] ?? '';
  return (
    <View style={{ flexShrink: 1 }}>
      <AppText variant="small" color={theme.muted}>{t(key)}</AppText>
      <AppText variant="title" numberOfLines={1} style={{ fontSize: 22 }}>{first || t('app.name')}</AppText>
    </View>
  );
}

type Stats = { bestRub: number | null; bestUm: number | null; openRub: number; openUm: number };

/** البطاقة الرئيسية الزمردية: أفضل سعر في الاتجاهين، وزر ذهبي في الوسط يبدّل الاتجاه */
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
  const colors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#076f49', '#04452f'] as const);

  return (
    <View style={styles.heroShadow}>
      <View style={styles.hero}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Orb size={240} color="#ffd45e" top={-110} start={200} dx={-22} dy={18} duration={6500} />
        <Orb size={220} color="#7af0c1" top={90} start={-110} dx={26} dy={-16} duration={7800} delay={500} />
        <Glyph text="₽" top={10} start="86%" size={30} duration={4400} delay={0} />
        <Glyph text="UM" top="78%" start="4%" size={22} duration={5200} delay={800} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 }}>
          <Ionicons name="sparkles" size={15} color="#ffe07a" />
          <AppText variant="label" color="#ffffff" style={{ flex: 1 }}>{t('home.bestNow')}</AppText>
          <LivePill />
        </View>

        <View>
          <View style={{ flexDirection: 'row', gap: 12 }} accessibilityRole="tablist">
            <RateTile active={tab === 'RUB'} onPress={() => onChoose('RUB')} title={t('home.tabRub')} subtitle={t('home.forRub')} rate={stats.bestRub} count={stats.openRub} />
            <RateTile active={tab === 'UM'} onPress={() => onChoose('UM')} title={t('home.tabUm')} subtitle={t('home.forUm')} rate={stats.bestUm} count={stats.openUm} />
          </View>
          {/* زر التبديل الذهبي بين المربعين */}
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <Pressable onPress={swap} accessibilityRole="button" accessibilityLabel={t('home.swap')} hitSlop={6} style={({ pressed }) => [styles.swap, { transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
              <LinearGradient colors={['#ffe07a', '#f2b526']} style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
              <Animated.View style={{ transform: [{ rotate }] }}>
                <Ionicons name="swap-horizontal" size={22} color="#0a5c3e" />
              </Animated.View>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

/** "مباشر" بنقطة تنبض: القائمة تتحدّث فورياً */
function LivePill() {
  const { t } = useTranslation();
  const pulse = useLoop(900);
  return (
    <View style={styles.live}>
      <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#7af0c1', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }} />
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#7af0c1' }} />
      </View>
      <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>{t('home.live')}</Text>
    </View>
  );
}

/** اختصاران: أضف عرضاً + صفقاتي (مع عدد النشطة) */
function QuickActions() {
  const { t } = useTranslation();
  const me = useMe();
  const { activeTrades } = useAppData();
  const verified = canTrade(me);
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <FadeIn delay={120} style={{ flex: 1 }}>
        <ActionCard
          icon="add" gradient={['#ffe07a', '#f2b526']} iconColor="#0a5c3e"
          title={t('home.quickPost')} subtitle={verified ? t('home.quickPostSub') : t('home.quickVerifySub')}
          onPress={() => router.push(verified ? '/offer' : '/verify')}
        />
      </FadeIn>
      <FadeIn delay={190} style={{ flex: 1 }}>
        <ActionCard
          icon="swap-vertical" gradient={['#13a06c', '#066b46']} iconColor="#ffffff"
          title={t('home.quickTrades')} subtitle={t('home.quickTradesSub', { count: activeTrades })} badge={activeTrades}
          onPress={() => router.push('/trade')}
        />
      </FadeIn>
    </View>
  );
}

function ActionCard({ icon, gradient, iconColor, title, subtitle, onPress, badge = 0 }: {
  icon: keyof typeof Ionicons.glyphMap; gradient: readonly [string, string]; iconColor: string; title: string; subtitle: string; onPress: () => void; badge?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, { backgroundColor: theme.surface, borderColor: theme.border, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <View style={styles.actionIcon}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} />
        <Ionicons name={icon} size={22} color={iconColor} />
        {badge > 0 && (
          <View style={[styles.badge, { backgroundColor: theme.danger, borderColor: theme.surface }]}>
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label" numberOfLines={1}>{title}</AppText>
        <AppText variant="small" color={theme.muted} numberOfLines={1}>{subtitle}</AppText>
      </View>
    </Pressable>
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

/** مربع "أفضل سعر" على البطاقة الزمردية: النشط أبيض، والآخر زجاجي شفاف */
function RateTile({ active, onPress, title, subtitle, rate, count }: { active: boolean; onPress: () => void; title: string; subtitle: string; rate: number | null; count: number }) {
  const { t } = useTranslation();
  const shown = useCountUp(rate);
  const fg = active ? '#0a5c3e' : '#ffffff';
  const fg2 = active ? '#2c4a3d' : '#ffffff';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.tile, active ? styles.tileActive : styles.tileIdle, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <AppText variant="label" color={fg} numberOfLines={1}>{title}</AppText>
      <AppText variant="small" color={fg2} style={{ fontSize: 11 }} numberOfLines={1}>{subtitle}</AppText>
      <Num style={{ color: fg, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, marginTop: 6, textAlign: 'auto' }}>{shown == null ? '—' : fmtNumber(shown, 2)}</Num>
      <Text style={{ color: fg2, fontSize: 11 }} numberOfLines={2}>
        {rate == null ? t('home.noOpen') : `${t('currency.UM')} / 1 ${t('currency.RUB')} · ${t('home.openCount', { count })}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heroShadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  hero: { borderRadius: radius.xl, padding: 16, overflow: 'hidden' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  tile: { flex: 1, gap: 2, borderRadius: radius.lg, padding: 12, minHeight: 128 },
  tileActive: { backgroundColor: '#ffffff', shadowColor: '#022b1c', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  tileIdle: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  swap: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)',
    shadowColor: '#022b1c', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6,
  },
  action: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#0e231b', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  actionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, end: -5, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
