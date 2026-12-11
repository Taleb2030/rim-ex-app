// شعار ريم-أكس المتحرك: السهمان يدوران دورة تبادل كاملة والعملة (₽|UM) تنبض.
// Intro: يغطي الشاشة عند فتح التطبيق، يبدأ بنفس صورة شاشة البداية تماماً ثم يتحرك ويختفي.
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import * as SplashScreen from 'expo-splash-screen';
import { useTranslation } from 'react-i18next';
import { useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// شاشة البداية الثابتة تبقى ظاهرة حتى يجهز Intro فينتقل منها دون قفزة
SplashScreen.preventAutoHideAsync().catch(() => undefined);

const ARROWS = require('../../assets/logo-arrows.png');
const COIN = require('../../assets/logo-coin.png');

/** الشعار بطبقتيه. spin: 0→1 دورة كاملة للسهمين، pop: حجم العملة */
function LogoLayers({ size, spin, pop }: { size: number; spin: Animated.Value; pop: Animated.Value }) {
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Rim-ex">
      <Animated.Image source={ARROWS} style={[StyleSheet.absoluteFill, { width: size, height: size, transform: [{ rotate }] }]} />
      <Animated.Image source={COIN} style={[StyleSheet.absoluteFill, { width: size, height: size, transform: [{ scale: pop }] }]} />
    </View>
  );
}

/** شعار يتحرك مرة عند ظهوره (لشاشة الدخول والتسجيل). still: يظهر ثابتاً بلا حركة */
export function AnimatedLogo({ size = 96, delay = 150, still = false }: { size?: number; delay?: number; still?: boolean }) {
  const reduced = useReducedMotion();
  const [spin] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced || still) return;
    const anim = Animated.parallel([
      Animated.timing(spin, { toValue: 1, duration: 1100, delay, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(delay + 250),
        Animated.timing(pop, { toValue: 1.18, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [spin, pop, delay, reduced, still]);
  return <LogoLayers size={size} spin={spin} pop={pop} />;
}

let introFinished = false;
/** تأخير حركة شعار الدخول حتى تنتهي المقدمة (وإلا تجري مخفية تحتها) */
export const introDelay = () => (introFinished ? 150 : 1900);

const SPLASH_SIZE = 220; // = imageWidth لـ expo-splash-screen في app.json

/** مقدمة فتح التطبيق فوق كل شيء، ثم تتلاشى وتستدعي onDone */
export function Intro({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [spin] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));
  const [name] = useState(() => new Animated.Value(0));
  const [out] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const steps = reduced
      ? [Animated.delay(500), Animated.timing(out, { toValue: 0, duration: 250, useNativeDriver: true })]
      : [
          Animated.parallel([
            Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
            Animated.sequence([
              Animated.delay(300),
              Animated.timing(pop, { toValue: 1.2, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
            ]),
            Animated.timing(name, { toValue: 1, duration: 450, delay: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          ]),
          Animated.delay(250),
          Animated.timing(out, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ];
    const anim = Animated.sequence(steps);
    anim.start(({ finished }) => { if (finished) { introFinished = true; onDone(); } });
    return () => anim.stop();
  }, [spin, pop, name, out, reduced, onDone]);

  const scaleOut = out.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] });
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={() => { SplashScreen.hideAsync().catch(() => undefined); }}
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: theme.splash, opacity: out }]}
    >
      <Animated.View style={{ transform: [{ scale: scaleOut }] }}>
        <LogoLayers size={SPLASH_SIZE} spin={spin} pop={pop} />
      </Animated.View>
      <Animated.View
        style={[styles.nameWrap, { opacity: name, transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
      >
        <Text style={[styles.name, { color: theme.dark ? theme.foreground : theme.primary }]}>{t('app.name')}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  // تحت الشعار دون تحريكه عن مركز الشاشة (ليطابق شاشة البداية)
  nameWrap: { position: 'absolute', top: '50%', marginTop: SPLASH_SIZE / 2 + 8, left: 0, right: 0, alignItems: 'center' },
  name: { fontSize: 30, fontWeight: '800', letterSpacing: 0.5 },
});
