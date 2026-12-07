// إطار شاشات الدخول: الشعار + البطاقة + زر اللغة، مع لوحة المفاتيح والحواف الآمنة
import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Card, LanguageButton } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.primarySoft }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.top}><LanguageButton /></View>
          <View style={styles.brand}>
            <Image source={require('../../assets/brand.png')} style={styles.logo} accessibilityIgnoresInvertColors />
            <AppText variant="title" style={{ textAlign: 'center' }}>{t('app.name')}</AppText>
            <AppText variant="small" color={theme.foreground2} style={{ textAlign: 'center' }}>{t('app.tagline')}</AppText>
          </View>
          <Card style={{ gap: 16 }}>{children}</Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 20, gap: 20, justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', justifyContent: 'flex-end' },
  brand: { alignItems: 'center', gap: 6 },
  logo: { width: 84, height: 84, borderRadius: 24, marginBottom: 6 },
});
