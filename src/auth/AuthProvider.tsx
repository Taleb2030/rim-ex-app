// الجلسة + الملف الشخصي (نفس منطق الموقع).
// الدخول باسم المستخدم وكلمة المرور، والبريد داخلي ومصنوع (A2).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import i18n from '@/i18n';
import { AppError, isNetworkError, rpc, toAppError } from '@/lib/api';
import { supabase, userEmail } from '@/lib/supabase';
import { disablePush } from '@/services/push';
import type { Profile } from '@/lib/types';

export type MyProfile = Profile & { notify_new_offers: boolean; must_change_password: boolean };

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  // تعذّر الوصول للخادم عند فتح التطبيق: شاشة "لا اتصال" مع إعادة المحاولة (لا نُخرج المستخدم)
  | { status: 'offline' }
  | { status: 'ready'; session: Session; profile: MyProfile };

type AuthContextValue = {
  state: AuthState;
  signIn: (username: string, password: string) => Promise<'ok' | 'invalid'>;
  signUp: (input: { fullName: string; username: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** null = لا ملف لهذا الحساب. يرمي عند فشل الطلب (انقطاع الاتصال) حتى لا يُعامل كحساب بلا ملف */
async function fetchProfile(userId: string): Promise<MyProfile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle<MyProfile>();
  if (error) throw error;
  return data ?? null;
}

/** لغة الإشعارات في الحساب تتبع لغة التطبيق */
async function syncLanguage(profile: MyProfile): Promise<MyProfile> {
  const lang = i18n.language;
  if (profile.language === lang || !['ar', 'en', 'fr'].includes(lang)) return profile;
  try {
    await rpc('update_my_settings', { p_language: lang });
    return { ...profile, language: lang };
  } catch {
    return profile;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const currentUserId = useRef<string | null>(null);

  const resolveSession = useCallback(async (session: Session | null) => {
    if (!session) {
      currentUserId.current = null;
      setState({ status: 'signedOut' });
      return;
    }
    let profile: MyProfile | null;
    try {
      profile = await fetchProfile(session.user.id);
    } catch {
      // الاتصال مقطوع أو ضعيف: من في التطبيق يبقى فيه، ومن يفتحه يرى شاشة "لا اتصال"
      setState((prev) => (prev.status === 'ready' ? prev : { status: 'offline' }));
      return;
    }
    if (!profile) {
      // حساب بدون ملف مستخدم (مثلاً حساب لجنة): لا مكان له في التطبيق
      currentUserId.current = null;
      await supabase.auth.signOut();
      setState({ status: 'signedOut' });
      return;
    }
    if (currentUserId.current !== session.user.id) profile = await syncLanguage(profile);
    currentUserId.current = session.user.id;
    const next = profile;
    setState((prev) =>
      prev.status === 'ready' && prev.session.access_token === session.access_token && JSON.stringify(prev.profile) === JSON.stringify(next)
        ? prev
        : { status: 'ready', session, profile: next },
    );
  }, []);

  /** الجلسة المحفوظة ثم الملف. تجديد الجلسة قد يفشل بسبب الاتصال: لا نعتبره خروجاً */
  const loadSession = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (!data.session && error && isNetworkError(error)) {
      setState((prev) => (prev.status === 'ready' ? prev : { status: 'offline' }));
      return;
    }
    await resolveSession(data.session);
  }, [resolveSession]);

  useEffect(() => {
    // الحالة تتغير بعد انتظار getSession، لا بشكل متزامن
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSession();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // لا نستدعي supabase داخل هذا الـ callback مباشرة (قد يعلق)
      if (event === 'SIGNED_OUT') setTimeout(() => resolveSession(null), 0);
      else if (event === 'SIGNED_IN' && session && session.user.id !== currentUserId.current) setTimeout(() => resolveSession(session), 0);
      else if (event === 'TOKEN_REFRESHED' && session) setState((s) => (s.status === 'ready' ? { ...s, session } : s));
    });
    return () => sub.subscription.unsubscribe();
  }, [resolveSession, loadSession]);

  const signIn = useCallback<AuthContextValue['signIn']>(async (username, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: userEmail(username), password });
    if (error || !data.session) {
      if (error && /fetch|network/i.test(error.message)) throw new AppError('NETWORK');
      return 'invalid';
    }
    if (!(await fetchProfile(data.session.user.id))) {
      await supabase.auth.signOut();
      return 'invalid';
    }
    await resolveSession(data.session);
    return 'ok';
  }, [resolveSession]);

  const signUp = useCallback<AuthContextValue['signUp']>(async ({ fullName, username, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email: userEmail(username),
      password,
      options: { data: { full_name: fullName.trim().replace(/\s+/g, ' '), language: i18n.language } },
    });
    if (error) {
      const code = (error as { code?: string }).code;
      if (code === 'user_already_exists' || /already registered/i.test(error.message)) throw new AppError('USER_EXISTS');
      if (code === 'weak_password') throw new AppError('WEAK_PASSWORD');
      throw toAppError(error);
    }
    if (!data.session) throw new AppError('UNKNOWN');
    await resolveSession(data.session);
  }, [resolveSession]);

  const signOut = useCallback(async () => {
    await disablePush(); // يحتاج الجلسة، فيسبق الخروج
    currentUserId.current = null;
    await supabase.auth.signOut();
    setState({ status: 'signedOut' });
  }, []);

  // يُستدعى أيضاً لإعادة المحاولة من شاشة "لا اتصال"
  const refreshProfile = loadSession;

  return <AuthContext.Provider value={{ state, signIn, signUp, signOut, refreshProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

export function useMe(): MyProfile {
  const { state } = useAuth();
  if (state.status !== 'ready') throw new Error('useMe before sign-in');
  return state.profile;
}
