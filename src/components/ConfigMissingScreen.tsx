// تظهر فقط للمطوّر إذا نسي ملف .env.local
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export function ConfigMissingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center', padding: 24 }}>
      <AppText color={theme.danger} style={{ textAlign: 'center' }}>{t('app.configMissing')}</AppText>
    </View>
  );
}
