// إطار شاشات الدخول والتسجيل: شريط زمردي هادئ في الأعلى (الشعار والاسم)، ثم ورقة بيضاء
// تحمل النموذج. حركة الدخول تجري مرة واحدة ثم يسكن كل شيء:
//   القرص يقفز بنابض والشعار يدور ← موجة ضوء واحدة من حوله ← الاسم ثم الشعار النصي يصعدان
//   ← الورقة تصعد والحقول تظهر بالتتابع ← لمعة ضوء تعبر الشريط مرة.
// عند التنقل بين الدخول والتسجيل يبقى الشريط ثابتاً ولا تتكرر إلا حركة الحقول.
// كل الحركة تتوقف عند "تقليل الحركة" في إعدادات الجهاز.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui';
import { QuickMenu } from '@/components/QuickMenu';
import { OfflineBar } from '@/components/NetworkStatus';
import { Stagger } from '@/components/FadeIn';
import { FormScroll } from '@/components/FormScroll';
import { AnimatedLogo, introDelay } from '@/components/Intro';
import { useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';

/** عدد إطارات الدخول المفتوحة: إن كان أحدها مفتوحاً (الدخول تحت التسجيل) فهذا تنقّل لا دخول أول */
let openShells = 0;

/** قيمة 0→1 تجري مرة بعد delay. duration = حركة زمنية، وبدونها نابض. play=false: تبقى عند 1 */
function useEntrance(delay: number, play: boolean, opts: { duration?: number; friction?: number } = {}) {
  const reduced = useReducedMotion();
  const { duration, friction = 9 } = opts;
  const [v] = useState(() => new Animated.Value(play ? 0 : 1));
  useEffect(() => {
    if (!play) return;
    if (reduced) { v.setValue(1); return; }
    const to = duration
      ? Animated.timing(v, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true })
      : Animated.spring(v, { toValue: 1, friction, tension: 55, useNativeDriver: true });
    const anim = Animated.sequence([Animated.delay(delay), to]);
    anim.start();
    return () => anim.stop();
  }, [v, delay, play, reduced, duration, friction]);
  return v;
}

const fadeUp = (v: Animated.Value, distance: number) => ({
  opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
});

const DISC = 84;
const SHEEN = 90;

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [base] = useState(introDelay); // ننتظر انتهاء مقدمة التطبيق إن كانت ما زالت تعمل
  const [first] = useState(() => openShells === 0);
  useEffect(() => {
    openShells += 1;
    return () => { openShells -= 1; };
  }, []);

  const disc = useEntrance(base, first, { friction: 5 });
  const ripple = useEntrance(base + 520, first, { duration: 1300 });
  const title = useEntrance(base + 200, first, { duration: 480 });
  const tagline = useEntrance(base + 300, first, { duration: 480 });
  const sheet = useEntrance(base + 220, first);
  const trust = useEntrance(base + 900, first, { duration: 500 });
  const sheen = useEntrance(base + 1000, first, { duration: 1400 });

  return (
    <View style={{ flex: 1, backgroundColor: theme.surface }}>
      <StatusBar style="light" />
      {/* عند السحب للأسفل على iPhone يظهر أخضر فوق الشريط بدل فراغ أبيض */}
      <View style={[styles.overscroll, { backgroundColor: theme.hero[0] }]} />

      <FormScroll contentContainerStyle={styles.scroll}>
        <LinearGradient colors={theme.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.band, { paddingTop: insets.top + 8 }]}>
          {/* لمعة ضوء تعبر الشريط مرة واحدة */}
          <Animated.View
            pointerEvents="none"
            accessible={false}
            style={[styles.sheen, { transform: [{ translateX: sheen.interpolate({ inputRange: [0, 1], outputRange: [-SHEEN * 2, width + SHEEN] }) }, { rotate: '18deg' }] }]}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <View style={styles.top}><QuickMenu /></View>
          <OfflineBar pill />

          <View style={styles.brand}>
            <View style={styles.discWrap}>
              <Animated.View
                pointerEvents="none"
                style={[styles.ripple, {
                  opacity: ripple.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 0.6, 0] }),
                  transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] }) }],
                }]}
              />
              <Animated.View
                style={[styles.disc, {
                  backgroundColor: theme.dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.96)',
                  opacity: disc.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: disc.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }],
                }]}
              >
                <AnimatedLogo size={68} delay={base} still={!first} />
              </Animated.View>
            </View>
            <Animated.Text style={[styles.title, fadeUp(title, 10)]} accessibilityRole="header">{t('app.name')}</Animated.Text>
            <Animated.View style={fadeUp(tagline, 8)}>
              <Text style={styles.tagline}>{t('app.tagline')}</Text>
            </Animated.View>
          </View>
        </LinearGradient>

        <Animated.View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 24 }, fadeUp(sheet, 40)]}>
          <View style={styles.form}>
            <Stagger start={first ? base + 380 : 60}>{children}</Stagger>
          </View>

          <Animated.View style={[styles.trustRow, fadeUp(trust, 8)]}>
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
          </Animated.View>
        </Animated.View>
      </FormScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  overscroll: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
  scroll: { flexGrow: 1 },
  band: { paddingHorizontal: 20, paddingBottom: 48, overflow: 'hidden' },
  sheen: { position: 'absolute', top: -60, bottom: -60, left: 0, width: SHEEN },
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  brand: { alignItems: 'center', gap: 2, marginTop: 4 },
  discWrap: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  ripple: { position: 'absolute', width: DISC, height: DISC, borderRadius: DISC / 2, borderWidth: 2, borderColor: '#ffffff' },
  disc: {
    width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center',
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
