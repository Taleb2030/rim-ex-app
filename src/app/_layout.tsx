// الجذر: اللغة والاتجاه + الجلسة + التوجيه.
// الرئيسية وأقسامها مفتوحة للجميع (الزائر يتصفح بلا حساب)؛ الدخول والتسجيل للزائر فقط،
// والشاشات التي تنفّذ عمليات (المحادثة، التوثيق، نشر عرض، ملف عضو) للمسجَّل فقط.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { LocaleProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { ensureDirection, isRTL } from '@/i18n'; // يهيّئ اللغات أيضاً
import { markFontsReady, useTheme } from '@/lib/theme';
import { useFonts } from 'expo-font';
import {
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { applyThemePref } from '@/lib/appearance';
import { BannedScreen } from '@/components/BannedScreen';
import { ForcedPasswordScreen } from '@/components/ChangePasswordForm';
import { ConfigMissingScreen } from '@/components/ConfigMissingScreen';
import { OfflineScreen } from '@/components/NetworkStatus';
import { missingConfig } from '@/lib/supabase';
import { AppDataProvider } from '@/hooks/AppData';
import { NotificationRouter } from '@/components/NotificationRouter';
import { Intro } from '@/components/Intro';
import { useTranslation } from 'react-i18next';

applyThemePref(); // الوضع الفاتح/الداكن المحفوظ قبل أول رسم

function Gate() {
  const { state, refreshProfile } = useAuth();
  const theme = useTheme();
  const { t } = useTranslation();
  if (state.status === 'loading') {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}><ActivityIndicator color={theme.primary} /></View>;
  }
  // فُتح التطبيق بلا إنترنت (أو الخادم لا يرد): رسالة واضحة وإعادة محاولة
  if (state.status === 'offline') return <OfflineScreen onRetry={refreshProfile} />;
  // المحظور: شاشة كاملة بدل التطبيق (A13)
  if (state.status === 'ready' && state.profile.status === 'banned') return <BannedScreen />;
  // كلمة مرور مؤقتة من اللجنة: تغييرها أولاً (A18)
  if (state.status === 'ready' && state.profile.must_change_password) return <ForcedPasswordScreen />;
  const signedIn = state.status === 'ready';
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.link,
        headerTitleStyle: { color: theme.foreground },
        headerBackTitle: t('common.back'),
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="verify" options={{ headerShown: true }} />
        <Stack.Screen name="offer" options={{ headerShown: true, presentation: 'modal' }} />
        <Stack.Screen name="u/[id]" options={{ headerShown: true }} />
      </Stack.Protected>
    </Stack>
  );
  // البيانات المشتركة (Realtime والشارات) للمستخدم المسجَّل فقط
  return signedIn ? <AppDataProvider>{stack}<NotificationRouter /></AppDataProvider> : stack;
}

export default function RootLayout() {
  const theme = useTheme();
  useTranslation(); // يعيد الرسم عند تغيير اللغة
  const dir = isRTL() ? 'rtl' : 'ltr';
  const [intro, setIntro] = useState(true); // مقدمة الشعار المتحرك عند فتح التطبيق
  const endIntro = useCallback(() => setIntro(false), []);
  useEffect(() => { ensureDirection(); }, []);
  // خط IBM Plex Sans Arabic: شاشة البداية تبقى حتى يُحمَّل (وإن فشل نكمل بخط النظام)
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
  });
  if (fontsLoaded) markFontsReady();
  if (!fontsLoaded && !fontError) return null;
  if (missingConfig) return <><ConfigMissingScreen />{intro && <Intro onDone={endIntro} />}</>;
  // الاتجاه على الجذر: يقلب الصفوف والهوامش (start/end) والتبويبات والترويسات فوراً، حتى داخل Expo Go
  return (
    <LocaleProvider direction={dir}>
    <View style={{ flex: 1, direction: dir }}>
    <SafeAreaProvider>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <KeyboardProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
        {intro && <Intro onDone={endIntro} />}
      </KeyboardProvider>
    </SafeAreaProvider>
    </View>
    </LocaleProvider>
  );
}
