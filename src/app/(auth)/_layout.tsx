import { Stack } from 'expo-router';
import { useTheme } from '@/lib/theme';

export default function AuthLayout() {
  const theme = useTheme();
  // تلاشٍ متقاطع بين الدخول والتسجيل: الشريط الأخضر متطابق في الشاشتين فيبدو ثابتاً ويتبدّل النموذج فقط
  return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: theme.background } }} />;
}
