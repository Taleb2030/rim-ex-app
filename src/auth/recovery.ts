// نسيت كلمة المرور: رمز يصل بالبريد ثم كلمة مرور جديدة.
// التحقق من الرمز يفتح جلسة. لو فُتحت في العميل الأساسي لدخل التطبيق قبل حفظ كلمة المرور الجديدة،
// لذلك تجري الاستعادة كلها في عميل مؤقت لا يُحفظ، ثم يدخل المستخدم بكلمته الجديدة.
import { authError, toAppError } from '@/lib/api';
import { createTemporaryClient, supabase } from '@/lib/supabase';

/** لا يكشف إن كان البريد مسجلاً: الخادم يرد بالنجاح في الحالتين */
export async function sendResetCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw authError(error);
}

/** الرمز يُستعمل مرة واحدة: نتذكر ما تم حتى تنجح إعادة المحاولة (كلمة ضعيفة أو انقطاع الاتصال) */
export function createPasswordReset(email: string) {
  const client = createTemporaryClient();
  let verified = false;
  let savedPassword: string | null = null;
  let finished = false;

  return async (code: string, password: string): Promise<void> => {
    if (finished) return;
    if (!verified) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: 'recovery' });
      if (error) throw authError(error);
      verified = true;
    }
    if (savedPassword !== password) {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw authError(error);
      savedPassword = password;
    }
    const { error } = await client.rpc('clear_must_change_password');
    if (error) throw toAppError(error);
    // قد يكون غيره داخلاً بالكلمة القديمة: نُخرج كل الأجهزة
    const { error: signOutError } = await client.auth.signOut({ scope: 'global' });
    if (signOutError) throw toAppError(signOutError);
    finished = true;
  };
}
