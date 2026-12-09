// إطار شاشات الدخول والتسجيل: شريط زمردي هادئ في الأعلى (الشعار والاسم)، ثم ورقة بيضاء
// تحمل النموذج. حركة خفيفة فقط: الشعار يدور مرة، الورقة تصعد، والحقول تظهر بالتتابع.
// كل الحركة تتوقف عند "تقليل الحركة" في إعدادات الجهاز.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, LanguageButton, ThemeButton } from '@/components/ui';
import { Stagger } from '@/components/FadeIn';
import { FormScroll } from '@/components/FormScroll';
import { AnimatedLogo, introDelay } from '@/components/Intro';
import { useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';

/** دخول بنابض: يصعد ويظهر بعد delay */
function useRise(delay: number, distance = 24) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    const anim = Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 9, tension: 55, useNativeDriver: true })]);
    anim.start();
    return () => anim.stop();
  }, [v, delay, reduced]);
  return {
    opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  };
}

const DISC = 84;

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [base] = useState(introDelay);
  // ننتظر انتهاء مقدمة التطبيق إن كانت ما زالت تعمل
  const brand = useRise(base, 10);
  const sheet = useRise(base + 160);

  return (
    <View style={{ flex: 1, backgroundColor: theme.surface }}>
      <StatusBar style="light" />
      {/* عند السحب للأسفل على iPhone يظهر أخضر فوق الشريط بدل فراغ أبيض */}
      <View style={[styles.overscroll, { backgroundColor: theme.hero[0] }]} />

      <FormScroll contentContainerStyle={styles.scroll}>
        <LinearGradient colors={theme.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.band, { paddingTop: insets.top + 8 }]}>
          <View style={styles.top}><ThemeButton /><LanguageButton /></View>
          <Animated.View style={[styles.brand, brand]}>
            <View style={[styles.disc, { backgroundColor: theme.dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.96)' }]}>
              <AnimatedLogo size={68} delay={base} />
            </View>
            <Text style={styles.title} accessibilityRole="header">{t('app.name')}</Text>
            <Text style={styles.tagline}>{t('app.tagline')}</Text>
          </Animated.View>
        </LinearGradient>

        <Animated.View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 24 }, sheet]}>
          <View style={styles.form}>
            <Stagger start={base + 300}>{children}</Stagger>
          </View>

          <View style={styles.trustRow}>
            {([
              ['shield-checkmark-outline', 'auth.trustVerified'],
              ['chatbubbles-outline', 'auth.trustChat'],
              ['swap-horizontal-outline', 'auth.trustRates'],
            ] as const).map(([icon, key]) => (
              <View key={key} style={styles.trust}>
                <Ionicons name={icon} size={14} color={theme.muted} />
                <AppText variant="small" color={theme.muted}>{t(key)}</AppText>
              </View>
            ))}
          </View>
        </Animated.View>
      </FormScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  overscroll: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
  scroll: { flexGrow: 1 },
  band: { paddingHorizontal: 20, paddingBottom: 48 },
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  brand: { alignItems: 'center', gap: 2, marginTop: 4 },
  disc: {
    width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center', marginBottom: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
  },
  title: { color: '#ffffff', fontSize: 26, fontWeight: '800', letterSpacing: 0.3, textAlign: 'center' },
  tagline: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '500', textAlign: 'center' },
  sheet: {
    flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: 24, paddingTop: 28, gap: 28,
  },
  form: { gap: 16, width: '100%', maxWidth: 440, alignSelf: 'center' },
  trustRow: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 6 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
