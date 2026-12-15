// التصفح بلا حساب: كل ما يحتاجه الزائر للانتقال إلى التسجيل أو الدخول.
// الزائر يرى الرئيسية والعروض؛ أي عملية (صفقة، عرض، محادثة) تطلب حساباً، والتداول يطلب التوثيق بعده.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { Text } from '@/components/Text';
import { radius, useTheme } from '@/lib/theme';

/** يفتح شاشة التسجيل أو الدخول فوق ما يتصفحه الزائر */
export function openAuth(to: 'signup' | 'login') {
  Haptics.selectionAsync().catch(() => undefined);
  router.push(to === 'signup' ? '/signup' : '/login');
}

/** زرّا "إنشاء حساب" و"دخول" */
export function AuthButtons({ onBefore }: { onBefore?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: 10 }}>
      <Button variant="primary" icon="person-add-outline" title={t('guest.createAccount')} onPress={() => { onBefore?.(); openAuth('signup'); }} />
      <Button variant="outline" icon="log-in-outline" title={t('guest.signIn')} onPress={() => { onBefore?.(); openAuth('login'); }} />
    </View>
  );
}

/** محتوى قسم يحتاج حساباً (صفقاتي، المحادثات): أيقونة + عنوان + شرح + الزرّان */
export function GuestPrompt({ icon, title, text, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.prompt}>
      <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name={icon} size={36} color={theme.link} />
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>{title}</AppText>
      <AppText color={theme.muted} style={{ textAlign: 'center' }}>{text}</AppText>
      <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
        <AuthButtons />
      </View>
      {children}
    </View>
  );
}

/** زر "دخول" صغير في رأس الرئيسية للزائر */
export function SignInPill() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => openAuth('login')}
      accessibilityRole="button"
      accessibilityLabel={t('guest.signIn')}
      hitSlop={6}
      style={({ pressed }) => [styles.pill, { backgroundColor: theme.primary, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      <Ionicons name="log-in-outline" size={18} color={theme.primaryForeground} />
      <Text style={{ color: theme.primaryForeground, fontSize: 14, fontWeight: '700' }}>{t('guest.signIn')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  prompt: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 28, paddingBottom: 40 },
  icon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 16, borderRadius: radius.pill },
});
