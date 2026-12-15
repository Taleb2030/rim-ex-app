// الجلسة + الملف الشخصي (نفس منطق الموقع).
// الدخول بالبريد أو باسم المستخدم. من سجّل باسم المستخدم فقط بريده داخلي ومصنوع (A2).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import i18n from '@/i18n';
import { AppError, authError, invokeFunction, isNetworkError, rpc, toAppError } from '@/lib/api';
import { cleanEmail, realEmail, supabase, userEmail, USERNAME_RE } from '@/lib/supabase';
import { disablePush } from '@/services/push';
import type { Profile } from '@/lib/types';

/** username_is_auto: اسم مؤقت أعطاه الخادم لمن سجّل بالبريد ولم يختر اسماً بعد */
export type MyProfile = Profile & { username_is_auto?: boolean; notify_new_offers: boolean; must_change_password: boolean };

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  // تعذّر الوصول للخادم عند فتح التطبيق: شاشة "لا اتصال" مع إعادة المحاولة (لا نُخرج المستخدم)
  | { status: 'offline' }
  | { status: 'ready'; session: Session; profile: MyProfile };

type AuthContextValue = {
  state: AuthState;
  signIn: (emailOrUsername: string, password: string) => Promise<'ok' | 'invalid'>;
  signUp: (input: { fullName: string; email: string; password: string }) => Promise<void>;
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

/** null = بيانات غير صحيحة */
async function passwordSession(email: string, password: string): Promise<Session | null> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (isNetworkError(error)) throw new AppError('NETWORK');
    if (error.code === 'over_request_rate_limit') throw authError(error);
  }
  return data.session;
}

/** اسم مستخدم لحساب بريده حقيقي: الخادم يعرف البريد ويعيد الجلسة فقط (Edge Function ‏username-login) */
async function usernameSession(username: string, password: string): Promise<Session | null> {
  let tokens: { access_token: string; refresh_token: string };
  try {
    tokens = await invokeFunction('username-login', { username, password });
  } catch (e) {
    if (['NETWORK', 'TOO_MANY_ATTEMPTS', 'INTERNAL_ERROR'].includes(toAppError(e).code)) throw e;
    return null;
  }
  const { data, error } = await supabase.auth.setSession(tokens);
  if (error) throw toAppError(error);
  return data.session;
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

  const signIn = useCallback<AuthContextValue['signIn']>(async (emailOrUsername, password) => {
    const id = cleanEmail(emailOrUsername);
    let session: Session | null;
    if (id.includes('@') && realEmail(id)) {
      session = await passwordSession(id, password);
    } else {
      session = await passwordSession(userEmail(id), password);
      if (!session && USERNAME_RE.test(id)) session = await usernameSession(id, password);
    }
    if (!session) return 'invalid';
    if (!(await fetchProfile(session.user.id))) {
      await supabase.auth.signOut();
      return 'invalid';
    }
    await resolveSession(session);
    return 'ok';
  }, [resolveSession]);

  const signUp = useCallback<AuthContextValue['signUp']>(async ({ fullName, email, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail(email),
      password,
      options: { data: { full_name: fullName.trim().replace(/\s+/g, ' '), language: i18n.language } },
    });
    if (error) throw authError(error);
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

/** الملف الشخصي، أو null للزائر (يتصفح بلا حساب) */
export function useMaybeMe(): MyProfile | null {
  const { state } = useAuth();
  return state.status === 'ready' ? state.profile : null;
}

export function useMe(): MyProfile {
  const { state } = useAuth();
  if (state.status !== 'ready') throw new Error('useMe before sign-in');
  return state.profile;
}
