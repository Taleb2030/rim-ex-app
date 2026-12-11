// إشعارات التطبيق (Expo Push). نفس قواعد الموقع:
// - مفعّلة افتراضياً: يُسأل الإذن مرة واحدة لكل جهاز بعد الدخول.
// - مفتاح واحد في الملف الشخصي؛ الإيقاف يُحفظ على هذا الجهاز.
// - الخروج يفصل الجهاز عن الحساب.
import { Linking, Platform } from 'react-native';
import { brand } from '@/lib/theme';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { rpc } from '@/lib/api';

export type PushState = 'granted' | 'denied' | 'default' | 'unsupported';

const TOKEN_KEY = 'hawwili-expo-token';
const OPT_OUT_KEY = 'hawwili-push-off';
const ASKED_KEY = 'hawwili-push-asked';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* لا شيء */ } };

export const isPushOptedOut = () => read(OPT_OUT_KEY) === '1';

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/** المحاكي لا يستقبل إشعارات حقيقية */
export function pushSupported(): boolean {
  return Device.isDevice && Platform.OS !== 'web' && !!projectId();
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return isPushOptedOut() ? 'default' : 'granted';
  return p.canAskAgain ? 'default' : 'denied';
}

/** قناة Android يجب أن توجد قبل طلب الرمز (send-push يرسل إلى channelId: default) */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Rim-ex',
    // eslint-disable-next-line import/namespace -- مُصدَّر عبر export * ولا يتتبعه eslint
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: brand.green,
  });
}

/** يحفظ رمز هذا الجهاز في الحساب الحالي */
async function registerToken(): Promise<void> {
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  await rpc('register_expo_push_token', { p_token: token, p_platform: Platform.OS });
  write(TOKEN_KEY, token);
}

/** تشغيل من الملف الشخصي (أو أول مرة): يطلب الإذن ثم يسجّل الجهاز */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  await ensureChannel();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  write(ASKED_KEY, '1');
  if (!perm.granted) return perm.canAskAgain ? 'default' : 'denied';
  write(OPT_OUT_KEY, null);
  await registerToken();
  return 'granted';
}

/** المستخدم أوقف الإشعارات بنفسه */
export async function turnOffPush(): Promise<void> {
  write(OPT_OUT_KEY, '1');
  await disablePush();
}

/** عند الخروج أو الإيقاف: هذا الجهاز لا يستقبل إشعارات هذا الحساب */
export async function disablePush(): Promise<void> {
  const token = read(TOKEN_KEY);
  if (!token) return;
  await rpc('unregister_expo_push_token', { p_token: token }).catch(() => undefined);
  write(TOKEN_KEY, null);
}

/**
 * بعد الدخول: إذا لم يُسأل هذا الجهاز من قبل نطلب الإذن (مفعّلة افتراضياً).
 * إذا كان الإذن ممنوحاً ولم يوقفها المستخدم، نربط الجهاز بالحساب الحالي (قد يتغير الرمز).
 * يرجع true إذا فُعّلت لأول مرة (لتشغيل إشعارات العروض الجديدة في الحساب).
 */
export async function syncPush(): Promise<boolean> {
  try {
    if (!pushSupported() || isPushOptedOut()) return false;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) {
      await ensureChannel();
      await registerToken();
      return false;
    }
    if (read(ASKED_KEY) === '1' || !perm.canAskAgain) return false;
    return (await enablePush()) === 'granted';
  } catch {
    return false; // Expo Go على Android لا يدعم الإشعارات البعيدة، والمحاكي كذلك
  }
}

/** الإشعارات مرفوضة: فتح إعدادات التطبيق في الهاتف */
export const openSettingsForPush = () => Linking.openSettings().catch(() => undefined);
