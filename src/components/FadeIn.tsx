// ظهور متتابع لعناصر قائمة/نموذج: كل ابن يصعد ويظهر بعد الذي قبله
import { Children, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useFadeUp } from '@/lib/motion';

export function FadeIn({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const anim = useFadeUp(delay);
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/** يلف كل ابن (غير فارغ) بـ FadeIn بتأخير متزايد */
export function Stagger({ children, start = 0, step = 70 }: { children: ReactNode; start?: number; step?: number }) {
  let i = 0;
  return (
    <>
      {Children.map(children, (child) => (child == null || child === false ? null : <FadeIn delay={start + step * i++}>{child}</FadeIn>))}
    </>
  );
}
