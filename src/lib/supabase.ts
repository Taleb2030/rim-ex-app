// Supabase في التطبيق: نفس قاعدة البيانات والحسابات التي يستخدمها الموقع.
// الجلسة تُحفظ في expo-sqlite (localStorage) كما توصي وثائق Expo لـ Supabase.
import 'expo-sqlite/localStorage/install';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const missingConfig = !url || !key || !/^https:\/\//.test(url);

export const supabase = createClient(missingConfig ? 'https://missing.supabase.co' : url!, key ?? 'missing', {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // لا يوجد رابط صفحة في التطبيق
  },
});

// تجديد الجلسة فقط والتطبيق ظاهر (توصية Supabase لـ React Native)
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/** عميل لا يُحفظ ولا يمس الجلسة الحالية (استعادة كلمة المرور) */
export const createTemporaryClient = () => createClient(missingConfig ? 'https://missing.supabase.co' : url!, key ?? 'missing', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'rimex-recovery' },
});

/** البريد الداخلي لمن سجّل باسم المستخدم (A2): نفس حسابات الموقع */
export const userEmail = (username: string) => `${username.trim().toLowerCase().split('@')[0]}@users.hawwili.app`;

/** البريد الحقيقي، أو null إذا كان الحساب باسم المستخدم فقط */
export const realEmail = (email: string | undefined) => (email && !/[@.]hawwili\.app$/i.test(email) ? email : null);

export const cleanEmail = (s: string) => s.trim().toLowerCase();
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
/** الرمز الذي يصل بالبريد: 6 أرقام (الطول إعداد في Supabase، من 6 إلى 10) */
export const EMAIL_CODE_RE = /^\d{6,10}$/;
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
