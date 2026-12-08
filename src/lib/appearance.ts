// الوضع الفاتح/الداكن: تلقائي (حسب الهاتف) أو اختيار المستخدم، محفوظ على الجهاز.
// Appearance.setColorScheme يغيّر useColorScheme في كل التطبيق فوراً (والعناصر الأصلية كلوحة المفاتيح).
import 'expo-sqlite/localStorage/install';
import { Appearance } from 'react-native';

export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'hawwili-theme';

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export function setThemePref(pref: ThemePref) {
  localStorage.setItem(KEY, pref);
  Appearance.setColorScheme(pref);
}

/** يُستدعى مرة عند التشغيل */
export function applyThemePref() {
  try { Appearance.setColorScheme(getThemePref()); } catch { /* غير مدعوم: نتبع الهاتف */ }
}
