// أقسام الشريط السفلي (02 §1): شريط مخصّص عائم (components/TabBar).
// الملف الشخصي لا يظهر كقسم: يُفتح من زر "القائمة" في آخر الشريط.
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { TabBar } from '@/components/TabBar';
import { useAppData } from '@/hooks/AppData';
import { useTheme } from '@/lib/theme';

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { activeTrades, unread } = useAppData();
  const badge = (n: number) => (n > 0 ? (n > 99 ? '99+' : n) : undefined);
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.background } }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.home') }} />
      <Tabs.Screen name="trade" options={{ title: t('nav.trade'), tabBarBadge: badge(activeTrades) }} />
      <Tabs.Screen name="chat" options={{ title: t('nav.chat'), tabBarBadge: badge(unread) }} />
      <Tabs.Screen name="profile" options={{ title: t('nav.profile') }} />
    </Tabs>
  );
}
