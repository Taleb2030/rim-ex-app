// إطار شاشات الدخول والتسجيل: شريط أخضر صلب في الأعلى (الشعار والاسم)، ثم ورقة بيضاء
// تحمل النموذج. حركة الدخول تجري مرة واحدة ثم يسكن كل شيء:
//   القرص يقفز بنابض والشعار يدور ← موجة ضوء واحدة من حوله ← الاسم ثم الشعار النصي يصعدان
//   ← الورقة تصعد والحقول تظهر بالتتابع.
// عند التنقل بين الدخول والتسجيل يبقى الشريط ثابتاً ولا تتكرر إلا حركة الحقول.
// كل الحركة تتوقف عند "تقليل الحركة" في إعدادات الجهاز.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { isRTL } from '@/i18n';
import { AnimatedText, Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.surface }}>
      <StatusBar style="light" />
      {/* عند السحب للأسفل على iPhone يظهر أخضر فوق الشريط بدل فراغ أبيض */}
      <View style={[styles.overscroll, { backgroundColor: theme.hero }]} />

      <FormScroll still contentContainerStyle={styles.scroll}>
        <View style={[styles.band, { backgroundColor: theme.hero, paddingTop: insets.top + 8 }]}>

          <View style={styles.top}>
            <BrowseButton />
            <View style={{ flex: 1 }} />
            <QuickMenu />
          </View>
          <OfflineBar pill />

          <View style={styles.brand}>
            <View style={styles.discWrap}>
              <Animated.View
                pointerEvents="none"
                style={[styles.ripple, { borderColor: theme.white,
                  opacity: ripple.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 0.6, 0] }),
                  transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] }) }],
                }]}
              />
              <Animated.View
                style={[styles.disc, {
                  backgroundColor: theme.dark ? theme.heroTile : theme.white, borderColor: theme.heroCreamBorder,
                  opacity: disc.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: disc.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }],
                }]}
              >
                <AnimatedLogo size={68} delay={base} still={!first} />
              </Animated.View>
            </View>
            <AnimatedText style={[styles.title, { color: theme.heroFg }, fadeUp(title, 10)]} accessibilityRole="header">{t('app.name')}</AnimatedText>
            <Animated.View style={fadeUp(tagline, 8)}>
              <Text style={[styles.tagline, { color: theme.heroFg2 }]}>{t('app.tagline')}</Text>
            </Animated.View>
          </View>
        </View>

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

/** الزائر فتح الدخول/التسجيل من التصفح: زر للعودة إلى العروض (لا يظهر في تغيير كلمة المرور الإجباري) */
function BrowseButton() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { state } = useAuth();
  if (state.status !== 'signedOut') return null;
  return (
    <Pressable
      onPress={() => router.dismissTo('/')}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => [styles.browse, { backgroundColor: theme.heroCream, borderColor: theme.heroCreamBorder, opacity: pressed ? 0.8 : 1 }]}
    >
      <Ionicons name="chevron-back" size={18} color={theme.heroFg} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
      <Text style={{ color: theme.heroFg, fontSize: 14, fontWeight: '700' }}>{t('guest.browse')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  browse: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, paddingStart: 10, paddingEnd: 14, borderRadius: 22, borderWidth: 1 },
  overscroll: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
  scroll: { flexGrow: 1 },
  band: { paddingHorizontal: 20, paddingBottom: 48, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { alignItems: 'center', gap: 2, marginTop: 4 },
  discWrap: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  ripple: { position: 'absolute', width: DISC, height: DISC, borderRadius: DISC / 2, borderWidth: 2 },
  disc: {
    width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1,
  },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: 0.3, textAlign: 'center' },
  tagline: { fontSize: 14, fontWeight: '500', textAlign: 'center' },
  sheet: {
    flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: 24, paddingTop: 28, gap: 28,
  },
  form: { gap: 16, width: '100%', maxWidth: 440, alignSelf: 'center' },
  trustRow: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 6 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
