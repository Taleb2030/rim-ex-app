// القسم 1: الرئيسية (02 §4) — أفضل سعر الآن + قائمة العروض + بدء صفقة
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Image, Pressable, RefreshControl, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { OFFER_SELECT, OfferCard, StartTradeSheet, type OfferWithOwner } from '@/components/offers';
import { Screen } from '@/components/Screen';
import { AppText, Empty, ErrorBox, LanguageButton, Loading, Num, Segmented } from '@/components/ui';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { useCountUp, useFadeUp } from '@/lib/motion';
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

  const header = (
    <View style={{ gap: 16, paddingBottom: 12 }}>
      {/* البطاقة الرئيسية: أفضل سعر الآن في الاتجاهين، والضغط يغيّر القائمة */}
      <Animated.View style={heroIn}>
        <LinearGradient colors={[theme.heroFrom, theme.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.xl, padding: 16, borderWidth: 1, borderColor: theme.heroRing }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <Ionicons name="sparkles" size={15} color={theme.heroFg2} />
            <AppText variant="label" color={theme.heroFg2}>{t('home.bestNow')}</AppText>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="tablist">
            <RateTile active={tab === 'RUB'} onPress={() => choose('RUB')} title={t('home.tabRub')} subtitle={t('home.forRub')} rate={stats.bestRub} count={stats.openRub} />
            <RateTile active={tab === 'UM'} onPress={() => choose('UM')} title={t('home.tabUm')} subtitle={t('home.forUm')} rate={stats.bestUm} count={stats.openUm} />
          </View>
        </LinearGradient>
      </Animated.View>
      <Segmented<Sort> value={sort} onChange={setSort} options={[{ key: 'best', label: t('home.sortBest') }, { key: 'newest', label: t('home.sortNewest') }]} />
      <ErrorBox error={error} onRetry={reload} />
    </View>
  );

  return (
    <Screen
      scroll={false}
      left={<Image source={require('../../../assets/brand.png')} style={{ width: 36, height: 36, borderRadius: 11 }} />}
      title={t('app.name')}
      right={<LanguageButton />}
    >
      <FlatList
        ref={list}
        data={loading && !data ? [] : offers}
        key={`${tab}-${sort}`}
        keyExtractor={(o) => o.id}
        renderItem={({ item, index }) => <OfferCard offer={item} index={index} onOpen={setSelected} highlight={item.id === focusOffer} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={loading && !data ? <Loading /> : <Empty>{t('home.empty')}</Empty>}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
        onScrollToIndexFailed={({ index }) => setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.4 }), 300)}
      />
      <StartTradeSheet offer={selected} onClose={() => setSelected(null)} onTaken={reload} />
    </Screen>
  );
}

/** مربع "أفضل سعر" داخل البطاقة الرئيسية، مع عدّ تصاعدي للرقم */
function RateTile({ active, onPress, title, subtitle, rate, count }: { active: boolean; onPress: () => void; title: string; subtitle: string; rate: number | null; count: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shown = useCountUp(rate);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [{
        flex: 1, gap: 3, borderRadius: radius.lg, padding: 12,
        backgroundColor: active ? theme.heroTileActive : theme.heroTile,
        borderWidth: active ? 2 : 1, borderColor: active ? theme.heroRingActive : theme.heroRing,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      }]}
    >
      <AppText variant="label" color={theme.heroFg}>{title}</AppText>
      <AppText variant="small" color={theme.heroFg2} style={{ fontSize: 11 }}>{subtitle}</AppText>
      <Num style={{ color: theme.heroFg, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 4, textAlign: 'auto' }}>{shown == null ? '—' : fmtNumber(shown, 2)}</Num>
      <Text style={{ color: theme.heroFg2, fontSize: 11 }}>
        {rate == null ? t('home.noOpen') : `${t('currency.UM')} / 1 ${t('currency.RUB')} · ${t('home.openCount', { count })}`}
      </Text>
    </Pressable>
  );
}
