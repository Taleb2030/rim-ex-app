// القسم 4: ملفي + الإعدادات (02 §7)
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { Screen } from '@/components/Screen';
import { AppText, Avatar, Button, Card, InfoRow, LanguageButton, Notice, Num, Sheet, Stars, UserStatusBadge, VerifiedMark } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const { signOut } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordDone, setPasswordDone] = useState(false);
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    if (me.status !== 'rejected') return;
    supabase.from('my_verification_status').select('reject_reason').order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setReason((data?.[0]?.reject_reason as string | undefined) ?? null));
  }, [me.status]);

  return (
    <Screen title={t('profile.title')}>
      <Card style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 }}>
          <Avatar name={me.full_name} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="heading" numberOfLines={2} style={{ flexShrink: 1 }}>{me.full_name}</AppText>
              <VerifiedMark status={me.status} />
            </View>
            <Num style={{ color: theme.muted, fontSize: 14 }}>@{me.username}</Num>
          </View>
        </View>
        <InfoRow label={t('profile.rating')}><Stars avg={me.rating_avg} count={me.rating_count} /></InfoRow>
        <InfoRow label={t('profile.trades')}><Num style={{ color: theme.foreground, fontWeight: '600' }}>{fmtNumber(me.completed_trades, 0)}</Num></InfoRow>
        <InfoRow label={t('profile.memberSince')} last><Num style={{ color: theme.foreground, fontWeight: '600' }}>{fmtDate(me.created_at, i18n.language)}</Num></InfoRow>
      </Card>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="heading">{t('profile.verification')}</AppText>
          <UserStatusBadge status={me.status} />
        </View>
        {me.status === 'pending' && <AppText variant="small" color={theme.foreground2}>{t('statusBar.pending')}</AppText>}
        {me.status === 'rejected' && reason && <Notice tone="danger">{t('statusBar.rejected', { reason })}</Notice>}
        {(me.status === 'unverified' || me.status === 'rejected') && (
          <Button variant="primary" icon="shield-checkmark-outline" title={me.status === 'unverified' ? t('profile.verify') : t('statusBar.newRequest')} onPress={() => router.push('/verify')} />
        )}
        {me.status === 'verified' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="checkmark-circle" size={18} color={theme.verified} />
            <AppText variant="small" color={theme.foreground2}>{t('userStatus.verified')}</AppText>
          </View>
        )}
      </Card>

      <Card style={{ gap: 14 }}>
        <AppText variant="heading">{t('profile.settings')}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="label" color={theme.foreground2}>{t('profile.language')}</AppText>
          <LanguageButton />
        </View>
        <View style={{ height: 0.5, backgroundColor: theme.border }} />
        {passwordDone && <Notice tone="success">{t('changePassword.done')}</Notice>}
        <Button icon="key-outline" title={t('profile.changePassword')} onPress={() => { setPasswordDone(false); setPasswordOpen(true); }} />
      </Card>

      <Button variant="danger" icon="log-out-outline" title={t('profile.signOut')} onPress={signOut} />

      <Sheet open={passwordOpen} onClose={() => setPasswordOpen(false)} title={t('profile.changePassword')}>
        <ChangePasswordForm onDone={() => { setPasswordOpen(false); setPasswordDone(true); }} />
      </Sheet>
    </Screen>
  );
}
