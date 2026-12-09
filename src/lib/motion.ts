// حركة خفيفة بمكتبة Animated المدمجة، وتتوقف تماماً عند "تقليل الحركة" في إعدادات الجهاز
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** ظهور تدريجي مع صعود بسيط. delay بالمللي ثانية (للتتابع في القوائم)، distance مسافة الصعود */
export function useFadeUp(delay = 0, distance = 12) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  const [style] = useState(() => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }));
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay, reduced]);
  return style;
}

/** عدّ تصاعدي للرقم عند تغيّره */
export function useCountUp(target: number | null, duration = 700): number | null {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<number | null>(target);
  const from = useRef<number>(0);
  useEffect(() => {
    if (target == null || reduced) { from.current = target ?? 0; return; }
    const start = from.current;
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(start + (target - start) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);
  return target == null || reduced ? target : shown;
}

/** اهتزاز أفقي قصير (خطأ في الإدخال). يرجع النمط ودالة التشغيل */
export function useShake() {
  const reduced = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [style] = useState(() => ({ transform: [{ translateX: x }] }));
  const shake = () => {
    if (reduced) return;
    x.setValue(0);
    Animated.sequence(
      [10, -10, 7, -7, 3, 0].map((v) => Animated.timing(x, { toValue: v, duration: 55, easing: Easing.linear, useNativeDriver: true })),
    ).start();
  };
  return [style, shake] as const;
}

/** قيمة تتأرجح 0↔1 بلا توقف (للزخارف الهادئة في الخلفية). تبقى 0 عند تقليل الحركة */
export function useLoop(duration: number, delay = 0) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, duration, delay, reduced]);
  return v;
}
