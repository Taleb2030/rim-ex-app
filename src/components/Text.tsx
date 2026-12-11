// بديل Text و TextInput من react-native: يضع خط IBM Plex Sans Arabic بالوزن المطلوب.
// كل ملفات التطبيق تستورد Text و TextInput من هنا. النص المتداخل يرث وزن أبيه.
import { createContext, useContext, type ComponentProps, type ComponentRef } from 'react';
import { Animated, Text as RNText, TextInput as RNTextInput, StyleSheet, type TextProps } from 'react-native';
import { fontFamilyFor } from '@/lib/theme';

const WeightContext = createContext<string | number | undefined>(undefined);

export function Text({ style, ...rest }: TextProps) {
  const parent = useContext(WeightContext);
  const flat = StyleSheet.flatten(style) ?? {};
  const weight = flat.fontWeight ?? parent;
  const fontFamily = flat.fontFamily ?? fontFamilyFor(weight);
  // مع خط مخصّص لكل وزن نترك fontWeight عادياً حتى لا يُكثّف iOS الخط العريض مرة ثانية
  const font = fontFamily ? { fontFamily, fontWeight: 'normal' as const } : null;
  return (
    <WeightContext.Provider value={weight}>
      <RNText {...rest} style={[style, font]} />
    </WeightContext.Provider>
  );
}

/** نوع المرجع (useRef<TextInput>) كما في react-native */
export type TextInput = ComponentRef<typeof RNTextInput>;

// نفس الاسم للنوع والمكوّن عمداً، كما في react-native
// eslint-disable-next-line @typescript-eslint/no-redeclare
export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  const flat = StyleSheet.flatten(style) ?? {};
  const fontFamily = flat.fontFamily ?? fontFamilyFor(flat.fontWeight);
  return <RNTextInput {...rest} style={[style, fontFamily ? { fontFamily, fontWeight: 'normal' as const } : null]} />;
}

export const AnimatedText = Animated.createAnimatedComponent(Text);
