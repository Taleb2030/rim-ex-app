// فتح الشاشة الصحيحة عند الضغط على إشعار، وعدم إظهار إشعار رسالة لمحادثة مفتوحة الآن
import { useEffect } from 'react';
import { router, usePathname } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAppData } from '@/hooks/AppData';

let currentPath = '/';

// يعمل والتطبيق مفتوح
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const url = (n.request.content.data as { url?: string } | undefined)?.url;
    const viewing = !!url && url.startsWith('/chat/') && url === currentPath;
    return { shouldShowBanner: !viewing, shouldShowList: !viewing, shouldPlaySound: !viewing, shouldSetBadge: false };
  },
});

/** روابط الإشعارات هي نفسها روابط الموقع: /chat/{id} و /?offer={id} و /profile */
function open(url: unknown) {
  if (typeof url !== 'string' || !url.startsWith('/')) return;
  const offer = /^\/\?offer=([0-9a-f-]{36})$/i.exec(url);
  if (offer) return router.navigate({ pathname: '/', params: { offer: offer[1] } });
  const chat = /^\/chat\/([0-9a-f-]{36})$/i.exec(url);
  if (chat) return router.push({ pathname: '/chat/[id]', params: { id: chat[1] } });
  if (url === '/profile') return router.navigate('/profile');
  router.navigate('/');
}

export function NotificationRouter() {
  const pathname = usePathname();
  const { refreshCounts } = useAppData();
  useEffect(() => { currentPath = pathname; }, [pathname]);

  // التطبيق كان مغلقاً وفُتح من إشعار
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    open((last.notification.request.content.data as { url?: string } | undefined)?.url);
    Notifications.clearLastNotificationResponse();
  }, [last]);

  // وصل إشعار والتطبيق مفتوح: نحدّث الشارات
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => refreshCounts());
    return () => sub.remove();
  }, [refreshCounts]);

  return null;
}
