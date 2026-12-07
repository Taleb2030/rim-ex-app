// الأقسام الأربعة أسفل الشاشة (02 §1)
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '@/hooks/AppData';
import { useTheme } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName, active: IconName) =>
  function TabIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? active : name} size={size} color={color as string} />;
  };

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { activeTrades, unread } = useAppData();
  const badge = (n: number) => (n > 0 ? (n > 99 ? '99+' : n) : undefined);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.link,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarBadgeStyle: { backgroundColor: '#dc2626', color: '#ffffff', fontSize: 11 },
        sceneStyle: { backgroundColor: theme.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.home'), tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="trade" options={{ title: t('nav.trade'), tabBarIcon: icon('swap-horizontal-outline', 'swap-horizontal'), tabBarBadge: badge(activeTrades) }} />
      <Tabs.Screen name="chat" options={{ title: t('nav.chat'), tabBarIcon: icon('chatbubbles-outline', 'chatbubbles'), tabBarBadge: badge(unread) }} />
      <Tabs.Screen name="profile" options={{ title: t('nav.profile'), tabBarIcon: icon('person-outline', 'person') }} />
    </Tabs>
  );
}
