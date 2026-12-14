// وصول موحّد لقاعدة البيانات: كل خطأ يصبح AppError برمز واضح (مثل OFFER_NOT_OPEN)
import { supabase } from './supabase';

export class AppError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const CODE_RE = /^[A-Z][A-Z_]+$/;

/** خطأ اتصال (لا إنترنت أو انقطاع أثناء الطلب) */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof AppError) return e.code === 'NETWORK';
  const msg = (e as { message?: string } | undefined)?.message ?? '';
  return /fetch|network|Load failed|timed? ?out/i.test(msg);
}

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const err = e as { message?: string; code?: string } | undefined;
  const msg = err?.message ?? '';
  if (CODE_RE.test(msg)) return new AppError(msg);
  if (err?.code === '23505' || /duplicate key/i.test(msg)) return new AppError('DUPLICATE');
  if (isNetworkError(e)) return new AppError('NETWORK');
  if (/row-level security|permission denied/i.test(msg)) return new AppError('NOT_ALLOWED');
  console.error(e);
  return new AppError('UNKNOWN');
}

const AUTH_CODES: Record<string, string> = {
  same_password: 'SAME_PASSWORD',
  weak_password: 'WEAK_PASSWORD',
  user_already_exists: 'EMAIL_EXISTS',
  email_exists: 'EMAIL_EXISTS',
  email_address_invalid: 'INVALID_EMAIL',
  otp_expired: 'INVALID_CODE', // نفس الرمز للخاطئ والمنتهي
  over_email_send_rate_limit: 'EMAIL_RATE_LIMIT',
  over_request_rate_limit: 'TOO_MANY_ATTEMPTS',
};

/** خطأ Supabase Auth إلى رمز تترجمه الواجهة */
export function authError(e: unknown): AppError {
  const code = AUTH_CODES[(e as { code?: string }).code ?? ''];
  if (code) return new AppError(code);
  // خادم البريد رفض الإرسال (إعدادات SMTP في Supabase)
  if (/^Error sending .*email/i.test((e as { message?: string }).message ?? '')) return new AppError('EMAIL_SEND_FAILED');
  return toAppError(e);
}

/** يرجع data أو يرمي AppError */
export function must<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw toAppError(res.error);
  return res.data as T;
}

export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  return must<T>(await supabase.rpc(fn, args));
}

/** روابط موقّعة لصور وأصوات المحادثة (ساعة) */
export async function signedUrls(bucket: string, paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, expiresIn);
  if (error) throw toAppError(error);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}

/** رفع ملف بدون استبدال (لا UPDATE ولا DELETE في التخزين) */
export async function uploadFile(bucket: string, path: string, file: ArrayBuffer | Blob, contentType: string): Promise<void> {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: false, cacheControl: '31536000' });
  if (error && !/already exists|Duplicate/i.test(error.message)) throw toAppError(error);
}

/** استدعاء Edge Function: خطأ الدالة ({ error: 'CODE' }) يصبح AppError بنفس الرمز */
export async function invokeFunction<T = unknown>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if ((error as { name?: string }).name === 'FunctionsFetchError') throw new AppError('NETWORK');
    const res = (error as { context?: Response }).context;
    let code: string | undefined;
    try { code = res ? ((await res.json()) as { error?: string }).error : undefined; } catch { /* ليس JSON */ }
    throw code && CODE_RE.test(code) ? new AppError(code) : toAppError(error);
  }
  return data as T;
}
