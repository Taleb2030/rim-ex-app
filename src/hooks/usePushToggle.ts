// مفتاح الإشعارات الواحد (الرسائل والصفقات والعروض الجديدة)، مشترك بين صفحة ملفي وقائمة الرأس.
// تشغيل = إذن + ربط الجهاز + إشعارات العروض الجديدة في الحساب. إيقاف = فصل هذا الجهاز + إيقافها.
import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { useAction } from '@/hooks/useAsync';
import { rpc } from '@/lib/api';
import { enablePush, pushState, turnOffPush, type PushState } from '@/services/push';

export function usePushToggle() {
  const { refreshProfile } = useAuth();
  const [push, setPush] = useState<PushState | null>(null);
  const action = useAction();

  useEffect(() => { pushState().then(setPush).catch(() => setPush('unsupported')); }, []);

  const toggle = async (on: boolean) => {
    const r = await action.run(async () => {
      const state = on ? await enablePush() : (await turnOffPush(), 'default' as PushState);
      await rpc('update_my_settings', { p_notify_new_offers: on && state === 'granted' });
      await refreshProfile();
      return state;
    });
    if (r) setPush(r);
  };

  return {
    push,
    on: push === 'granted',
    busy: action.busy,
    error: action.error,
    /** المفتاح معطّل: لم نعرف الحالة بعد، أو الجهاز لا يدعم، أو الإذن مرفوض من إعدادات الهاتف */
    locked: action.busy || push === null || push === 'unsupported' || push === 'denied',
    toggle,
  };
}
