// إطار صفحة: عنوان + شريط "لا اتصال" + شريط حالة التوثيق + المحتوى، داخل الحواف الآمنة
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { AppText } from '@/components/ui';
import { useAppData } from '@/hooks/AppData';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

export function Screen({ title, left, right, children, scroll = true }: { title: ReactNode; left?: ReactNode; right?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const theme = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <OfflineBar />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
          {left}
          {typeof title === 'string' ? <AppText variant="title" numberOfLines={1}>{title}</AppText> : title}
        </View>
        {right}
      </View>
      <StatusBanner />
      {scroll ? <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 16 }}>{children}</ScrollView> : <View style={{ flex: 1 }}>{children}</View>}
    </SafeAreaView>
  );
}

export function OfflineBar() {
  const { t } = useTranslation();
  const { online } = useAppData();
  if (online) return null;
  return (
    <View style={{ backgroundColor: '#1e293b', paddingVertical: 6 }}>
      <AppText variant="small" color="#ffffff" style={{ textAlign: 'center', fontWeight: '600' }}>{t('common.offline')}</AppText>
    </View>
  );
}

/** شريط حالة التوثيق حسب profiles.status (المحظور له شاشة كاملة) */
export function StatusBanner() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    if (me.status !== 'rejected') return;
    supabase.from('my_verification_status').select('reject_reason').order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setReason((data?.[0]?.reject_reason as string | undefined) ?? null));
  }, [me.status]);

  if (me.status === 'verified' || me.status === 'banned') return null;
  const [bg, fg] = me.status === 'pending' ? [theme.warningSoft, theme.warning] : me.status === 'rejected' ? [theme.dangerSoft, theme.danger] : [theme.primarySoft, theme.link];
  const action = me.status === 'unverified' || me.status === 'rejected';
  return (
    <View style={{ backgroundColor: bg, marginHorizontal: 20, marginBottom: 8, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <AppText variant="small" color={fg} style={{ flex: 1 }}>
        {me.status === 'unverified' ? t('statusBar.unverified') : me.status === 'pending' ? t('statusBar.pending') : t('statusBar.rejected', { reason: reason ?? '' })}
      </AppText>
      {action && (
        <Pressable onPress={() => router.push('/verify')} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: theme.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.85 : 1 })}>
          <AppText variant="small" color={theme.primaryForeground} style={{ fontWeight: '700' }}>{me.status === 'unverified' ? t('statusBar.verifyNow') : t('statusBar.newRequest')}</AppText>
        </Pressable>
      )}
    </View>
  );
}

export function ComingSoon() {
  const theme = useTheme();
  return <AppText color={theme.muted} style={{ textAlign: 'center', marginTop: 40 }}>…</AppText>;
}
