// تمرير النماذج مع لوحة المفاتيح.
// على iPhone نترك النظام يرفع الحقل النشط (automaticallyAdjustKeyboardInsets): أنعم وأثبت، ولا يتعارك
// مع شريط الاقتراحات/التعبئة التلقائية. لا تضف keyboardDismissMode هنا: يغلق لوحة المفاتيح فور فتحها.
// على Android نستخدم KeyboardAwareScrollView.
import type { ReactNode } from 'react';
import { Platform, ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

export function FormScroll({ children, contentContainerStyle }: { children: ReactNode; contentContainerStyle?: StyleProp<ViewStyle> }) {
  if (Platform.OS === 'ios') {
    return (
      <ScrollView
        contentContainerStyle={contentContainerStyle}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );
  }
  return (
    <KeyboardAwareScrollView bottomOffset={28} contentContainerStyle={contentContainerStyle} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {children}
    </KeyboardAwareScrollView>
  );
}
