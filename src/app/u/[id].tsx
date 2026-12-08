// الملف العام لمستخدم آخر (02 §7): بدون رقم واتساب
import { useState } from 'react';
import { Animated, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OFFER_SELECT, OfferCard, StartTradeSheet, type OfferWithOwner } from '@/components/offers';
import { AppText, Empty, ErrorBox, Loading, Num } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { ProfileHeader } from '@/components/ProfileHeader';
import { useLoop } from '@/lib/motion';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must } from '@/lib/api';
import { fmtNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = id ?? '';
  const { t } = useTranslation();
  const theme = useTheme();
  const [selected, setSelected] = useState<OfferWithOwner | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const [p, o] = await Promise.all([
      supabase.from('profiles').select('id, username, full_name, status, rating_avg, rating_count, completed_trades, created_at').eq('id', userId).maybeSingle(),
      supabase.from('offers').select(OFFER_SELECT).eq('owner_id', userId).eq('status', 'open').order('created_at', { ascending: false }),
    ]);
    return { profile: must(p) as Profile | null, offers: must(o) as unknown as OfferWithOwner[] };
  }, [userId]);

  useDebouncedRealtime(['offers'], reload);
  const profile = data?.profile;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: profile?.full_name ?? '' }} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <ErrorBox error={error} onRetry={reload} />
        {loading && !data ? <Loading /> : !profile ? <Empty>{t('common.notFound')}</Empty> : (
          <>
            <FadeIn><ProfileHeader profile={profile} /></FadeIn>
            <FadeIn delay={100} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <AppText variant="heading" style={{ flexShrink: 1 }}>{t('profile.openOffers')}</AppText>
              <View style={{ backgroundColor: theme.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Num style={{ color: theme.link, fontWeight: '800', fontSize: 13 }}>{fmtNumber(data.offers.length, 0)}</Num>
              </View>
            </FadeIn>
            {data.offers.length === 0 ? <EmptyOffers text={t('profile.noOpenOffers')} /> : (
              <View style={{ gap: 12 }}>{data.offers.map((o, i) => <OfferCard key={o.id} offer={o} index={i} onOpen={setSelected} />)}</View>
            )}
          </>
        )}
      </ScrollView>
      <StartTradeSheet offer={selected} onClose={() => setSelected(null)} onTaken={reload} />
    </View>
  );
}

/** لا عروض مفتوحة: أيقونة تطفو */
function EmptyOffers({ text }: { text: string }) {
  const theme = useTheme();
  const float = useLoop(1800);
  return (
    <FadeIn delay={160} style={{ alignItems: 'center', paddingVertical: 32, gap: 12 }}>
      <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="pricetags-outline" size={32} color={theme.link} />
        </View>
      </Animated.View>
      <AppText color={theme.muted} style={{ textAlign: 'center' }}>{text}</AppText>
    </FadeIn>
  );
}
