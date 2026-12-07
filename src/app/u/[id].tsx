// الملف العام لمستخدم آخر (02 §7): بدون رقم واتساب
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OFFER_SELECT, OfferCard, StartTradeSheet, type OfferWithOwner } from '@/components/offers';
import { AppText, Avatar, Card, Empty, ErrorBox, InfoRow, Loading, Num, Stars, VerifiedMark } from '@/components/ui';
import { useDebouncedRealtime } from '@/hooks/AppData';
import { useAsync } from '@/hooks/useAsync';
import { must } from '@/lib/api';
import { fmtDate, fmtNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import type { Profile } from '@/lib/types';

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = id ?? '';
  const { t, i18n } = useTranslation();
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
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <ErrorBox error={error} onRetry={reload} />
        {loading && !data ? <Loading /> : !profile ? <Empty>{t('common.notFound')}</Empty> : (
          <>
            <Card style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 }}>
                <Avatar name={profile.full_name} size={64} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <AppText variant="heading" style={{ flexShrink: 1 }}>{profile.full_name}</AppText>
                    <VerifiedMark status={profile.status} />
                  </View>
                  <Num style={{ color: theme.muted, fontSize: 14 }}>@{profile.username}</Num>
                </View>
              </View>
              <InfoRow label={t('profile.rating')}><Stars avg={profile.rating_avg} count={profile.rating_count} /></InfoRow>
              <InfoRow label={t('profile.trades')}><Num style={{ color: theme.foreground, fontWeight: '600' }}>{fmtNumber(profile.completed_trades, 0)}</Num></InfoRow>
              <InfoRow label={t('profile.memberSince')} last><Num style={{ color: theme.foreground, fontWeight: '600' }}>{fmtDate(profile.created_at, i18n.language)}</Num></InfoRow>
            </Card>
            <AppText variant="heading">{t('profile.openOffers')}</AppText>
            {data.offers.length === 0 ? <Empty>{t('profile.noOpenOffers')}</Empty> : (
              <View style={{ gap: 12 }}>{data.offers.map((o, i) => <OfferCard key={o.id} offer={o} index={i} onOpen={setSelected} />)}</View>
            )}
          </>
        )}
      </ScrollView>
      <StartTradeSheet offer={selected} onClose={() => setSelected(null)} onTaken={reload} />
    </View>
  );
}
