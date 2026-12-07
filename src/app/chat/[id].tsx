// المحادثة — تُبنى في الخطوة 4. الآن: صفحة مؤقتة حتى يعمل الانتقال بعد بدء الصفقة.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ComingSoon } from '@/components/Screen';
import { AppText } from '@/components/ui';
import { View } from 'react-native';
import { useTheme } from '@/lib/theme';

export default function ChatScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, padding: 20 }}>
      <Stack.Screen options={{ title: t('nav.chat') }} />
      <AppText variant="small" color={theme.muted} style={{ textAlign: 'center' }}>#{id?.slice(0, 8)}</AppText>
      <ComingSoon />
    </View>
  );
}
