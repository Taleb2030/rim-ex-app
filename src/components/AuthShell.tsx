// إطار شاشات الدخول والتسجيل: خلفية زمردية حية (توهجات ذهبية تنجرف ورموز ₽ / UM تطفو)،
// الشعار المتحرك داخل قرص مضيء بهالة نابضة، ثم بطاقة النموذج تصعد وحقولها تظهر بالتتابع.
// كل الحركة تتوقف عند "تقليل الحركة" في إعدادات الجهاز.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, LayoutAnimation, Platform, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, LanguageButton, ThemeButton } from '@/components/ui';
import { Stagger } from '@/components/FadeIn';
import { AnimatedLogo, introDelay } from '@/components/Intro';
import { useReducedMotion } from '@/lib/motion';
import { Glyph, Orb } from '@/components/Ambient';
import { radius, useTheme } from '@/lib/theme';

/** هالة تتسع وتتلاشى خلف قرص الشعار */
function Halo({ size, delay }: { size: number; delay: number }) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    const timer = setTimeout(() => anim.start(), delay);
    return () => { clearTimeout(timer); anim.stop(); };
  }, [v, delay, reduced]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: 'rgba(255,224,122,0.9)',
        opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
      }}
    />
  );
}

/** دخول بنابض: يصعد ويظهر بعد delay */
function useRise(delay: number, distance = 36) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    const anim = Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 8, tension: 60, useNativeDriver: true })]);
    anim.start();
    return () => anim.stop();
  }, [v, delay, reduced]);
  return {
    opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  };
}

const DISC = 132;

/**
 * هل لوحة المفاتيح ظاهرة؟ ننتقل بنعومة فقط عند تغيّر فعلي بين مفتوحة/مغلقة.
 * الانتقال بين الحقول (خاصة كلمة المرور واقتراحات iOS) يطلق أحداث إخفاء/إظهار وتغيّر ارتفاع،
 * فنؤخر الإغلاق قليلاً ونتجاهل الأحداث المكررة حتى لا تقفز الشاشة أثناء الكتابة.
 */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  const current = useRef(false);
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const set = (next: boolean) => {
      if (current.current === next) return;
      current.current = next;
      LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
      setOpen(next);
    };
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => { clearTimeout(hideTimer); set(true); });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => set(false), 250);
    });
    return () => { clearTimeout(hideTimer); show.remove(); hide.remove(); };
  }, []);
  return open;
}

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [base] = useState(introDelay); // ننتظر انتهاء مقدمة التطبيق إن كانت ما زالت تعمل
  const hero = useRise(base, 20);
  const card = useRise(base + 220);
  const trust = useRise(base + 650, 16);
  // أثناء الكتابة: يصغر الشعار ويختفي الشعار الفرعي والشارات، فيبقى النموذج والحقل النشط ظاهرين فوق لوحة المفاتيح
  const compact = useKeyboardOpen();
  const disc = compact ? 76 : DISC;
  const bg = theme.dark ? (['#0a5238', '#062a1d', '#0b1712'] as const) : (['#0a8558', '#076f49', '#05462f'] as const);

  return (
    <View style={{ flex: 1, backgroundColor: bg[2] }}>
      <StatusBar style="light" />
      <LinearGradient colors={bg} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* زخارف الخلفية */}
      <Orb size={300} color="#ffd45e" top={-90} start={190} dx={-26} dy={22} duration={6500} />
      <Orb size={340} color="#7af0c1" top={260} start={-170} dx={30} dy={-24} duration={8000} delay={600} />
      <Orb size={220} color="#ffd45e" top={620} start={240} dx={-18} dy={-30} duration={7200} delay={300} />
      <Glyph text="₽" top={90} start={34} size={44} duration={4200} delay={0} />
      <Glyph text="UM" top={170} start="78%" size={30} duration={5200} delay={700} />
      <Glyph text="⇄" top={300} start="84%" size={34} duration={4600} delay={300} />
      <Glyph text="₽" top="58%" start="6%" size={28} duration={5600} delay={1100} />
      <Glyph text="UM" top="88%" start="70%" size={26} duration={4800} delay={500} />

      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          bottomOffset={28}
          contentContainerStyle={[styles.scroll, compact && { justifyContent: 'flex-start', gap: 14 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
            <View style={styles.top}><ThemeButton /><LanguageButton /></View>

            <Animated.View style={[styles.brand, hero]}>
              <View style={[styles.discWrap, { width: disc, height: disc, marginBottom: compact ? 4 : 10 }]}>
                {!compact && <Halo size={DISC} delay={base + 900} />}
                {!compact && <Halo size={DISC} delay={base + 2100} />}
                <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: theme.dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.96)' }]}>
                  <AnimatedLogo size={Math.round(disc * 0.85)} delay={base} />
                </View>
              </View>
              <Text style={[styles.title, compact && { fontSize: 24 }]} accessibilityRole="header">{t('app.name')}</Text>
              {!compact && <Text style={styles.tagline}>{t('app.tagline')}</Text>}
            </Animated.View>

            <Animated.View style={[styles.card, { backgroundColor: theme.surface }, card]}>
              <View style={[styles.cardAccent, { backgroundColor: theme.accent }]} accessible={false} />
              <Stagger start={base + 380}>{children}</Stagger>
            </Animated.View>

            {!compact && <Animated.View style={[styles.trustRow, trust]}>
              {([
                ['shield-checkmark', 'auth.trustVerified'],
                ['chatbubbles', 'auth.trustChat'],
                ['swap-horizontal', 'auth.trustRates'],
              ] as const).map(([icon, key]) => (
                <View key={key} style={styles.chip}>
                  <Ionicons name={icon} size={15} color="#ffe07a" />
                  <AppText variant="small" color="#ffffff" style={{ fontWeight: '600' }}>{t(key)}</AppText>
                </View>
              ))}
            </Animated.View>}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 20, gap: 22, justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  brand: { alignItems: 'center', gap: 4 },
  discWrap: { alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)',
    shadowColor: '#022b1c', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 10,
  },
  title: { color: '#ffffff', fontSize: 34, fontWeight: '800', letterSpacing: 0.5, textAlign: 'center' },
  tagline: { color: '#ffffff', fontSize: 15, fontWeight: '500', textAlign: 'center' },
  card: {
    borderRadius: radius.xl, padding: 22, paddingTop: 14, gap: 16,
    shadowColor: '#022b1c', shadowOpacity: 0.28, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 12,
  },
  cardAccent: { alignSelf: 'center', width: 44, height: 4, borderRadius: 2, opacity: 0.85 },
  trustRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
});
