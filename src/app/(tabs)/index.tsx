// الرئيسية — العروض تأتي في الخطوة 2
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { AppText, Card, LanguageButton } from '@/components/ui';
import { ComingSoon, Screen } from '@/components/Screen';
import { useTheme } from '@/lib/theme';

export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  return (
    <Screen title={t('app.name')} right={<LanguageButton />}>
      <Card style={{ backgroundColor: theme.primarySoft, gap: 4 }}>
        <AppText variant="heading">{me.full_name}</AppText>
        <AppText variant="small" color={theme.foreground2}>{t('app.tagline')}</AppText>
      </Card>
      <ComingSoon />
    </Screen>
  );
}
