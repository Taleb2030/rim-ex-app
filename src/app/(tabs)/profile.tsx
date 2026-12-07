// الملف الشخصي — مبدئي: الاسم + اللغة + الخروج. الباقي في الخطوة 5
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { AppText, Button, Card, LanguageButton } from '@/components/ui';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/lib/theme';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const { signOut } = useAuth();
  return (
    <Screen title={t('profile.title')}>
      <Card style={{ gap: 4 }}>
        <AppText variant="heading">{me.full_name}</AppText>
        <AppText variant="small" color={theme.muted} style={{ writingDirection: 'ltr' }}>@{me.username}</AppText>
      </Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="label">{t('profile.language')}</AppText>
        <LanguageButton />
      </Card>
      <View>
        <Button variant="danger" icon="log-out-outline" title={t('profile.signOut')} onPress={signOut} />
      </View>
    </Screen>
  );
}
