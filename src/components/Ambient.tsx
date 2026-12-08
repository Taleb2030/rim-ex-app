// زخارف خلفية حية مشتركة (الدخول والرئيسية): توهجات ناعمة تنجرف ورموز عملات تطفو.
// تبقى ثابتة عند "تقليل الحركة".
import { Animated, View, type DimensionValue } from 'react-native';
import { useLoop } from '@/lib/motion';

/** توهج دائري ناعم (ثلاث دوائر متراكبة بدل blur) ينجرف ذهاباً وإياباً */
export function Orb({ size, color, top, start, dx, dy, duration, delay = 0 }: {
  size: number; color: string; top: number; start: number; dx: number; dy: number; duration: number; delay?: number;
}) {
  const v = useLoop(duration, delay);
  const transform = [
    { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
    { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
  ];
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top, start, width: size, height: size, transform }}>
      {[1, 0.72, 0.45].map((k) => (
        <View
          key={k}
          style={{
            position: 'absolute', width: size * k, height: size * k, borderRadius: size,
            top: (size - size * k) / 2, start: (size - size * k) / 2, backgroundColor: color, opacity: 0.35,
          }}
        />
      ))}
    </Animated.View>
  );
}

/** رمز عملة يطفو ببطء */
export function Glyph({ text, top, start, size, duration, delay }: { text: string; top: DimensionValue; start: DimensionValue; size: number; duration: number; delay: number }) {
  const v = useLoop(duration, delay);
  return (
    <Animated.Text
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute', top, start, fontSize: size, fontWeight: '800', color: '#ffffff',
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.24] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) },
          { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '6deg'] }) },
        ],
      }}
    >
      {text}
    </Animated.Text>
  );
}

