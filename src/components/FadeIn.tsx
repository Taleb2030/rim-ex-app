// ظهور متتابع لعناصر قائمة/نموذج: كل ابن يصعد ويظهر بعد الذي قبله
import { Children, useEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useFadeUp } from '@/lib/motion';

export function FadeIn({ delay = 0, distance, children, style }: { delay?: number; distance?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const anim = useFadeUp(delay, distance);
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/**
 * يلف كل ابن (غير فارغ) بـ FadeIn بتأخير متزايد.
 * بعد انتهاء التتابع الأول، ما يظهر لاحقاً (رسالة خطأ، تلميح...) يظهر فوراً بلا انتظار.
 */
export function Stagger({ children, start = 0, step = 70 }: { children: ReactNode; start?: number; step?: number }) {
  const [until] = useState(() => start + step * Children.count(children));
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), until);
    return () => clearTimeout(timer);
  }, [until]);
  let i = 0;
  return (
    <>
      {Children.map(children, (child) =>
        child == null || child === false ? null : <FadeIn delay={settled ? 0 : start + step * i++}>{child}</FadeIn>,
      )}
    </>
  );
}
