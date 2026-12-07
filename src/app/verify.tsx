// توثيق الحساب — يُبنى في الخطوة 5
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ComingSoon } from '@/components/Screen';
import { useTheme } from '@/lib/theme';

export default function VerifyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: t('profile.verify') }} />
      <ComingSoon />
    </View>
  );
}
