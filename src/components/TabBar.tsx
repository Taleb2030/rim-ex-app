// شريط التنقل السفلي: أبيض بحد علوي رفيع، والقسم النشط داخل كبسولة خضراء صلبة
// تظهر بحركة نابضة. يتبع اتجاه اللغة تلقائياً (في العربية يبدأ "الرئيسية" من اليمين).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/lib/theme';
import { useReducedMotion } from '@/lib/motion';
import { MenuPanel } from '@/components/QuickMenu';

type IconName = keyof typeof Ionicons.glyphMap;

/** أيقونة كل قسم: [عادية، نشطة] */
export const TAB_ICONS: Record<string, [IconName, IconName]> = {
  index: ['home-outline', 'home'],
  trade: ['swap-horizontal-outline', 'swap-horizontal'],
  chat: ['chatbubbles-outline', 'chatbubbles'],
  menu: ['menu-outline', 'menu'],
};

/** أقسام تُفتح من القائمة بدل أن تظهر في الشريط */
const MENU_ROUTES = new Set(['profile']);

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const onMenuScreen = MENU_ROUTES.has(state.routes[state.index]?.name ?? '');
  return (
    <View style={{ backgroundColor: theme.nav, borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8) }}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          if (MENU_ROUTES.has(route.name)) return null;
          const { options } = descriptors[route.key];
          const focused = index === state.index;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              Haptics.selectionAsync().catch(() => undefined);
              navigateToTab(route.key);
            }
          };
          return (
            <Tab
              key={route.key}
              label={typeof options.title === 'string' ? options.title : route.name}
              icons={TAB_ICONS[route.name] ?? ['ellipse-outline', 'ellipse']}
              badge={options.tabBarBadge}
              focused={focused}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
        {/* زر القائمة في مكان "الملف الشخصي": يبقى نشطاً ما دام أحد أقسامها مفتوحاً */}
        <Tab
          label={t('nav.menu')}
          icons={TAB_ICONS.menu}
          focused={onMenuScreen || menuOpen}
          role="button"
          onPress={() => { Haptics.selectionAsync().catch(() => undefined); setMenuOpen(true); }}
          onLongPress={() => undefined}
        />
      </View>
      {menuOpen && <MenuPanel placement="bottom" guestCard onClose={() => setMenuOpen(false)} />}
    </View>
  );
}

function Tab({ label, icons, badge, focused, onPress, onLongPress, role = 'tab' }: {
  label: string; icons: [IconName, IconName]; badge?: string | number; focused: boolean; onPress: () => void; onLongPress: () => void; role?: 'tab' | 'button';
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    if (reduced) { v.setValue(focused ? 1 : 0); return; }
    Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 9 }).start();
  }, [focused, reduced, v]);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={role}
      accessibilityState={role === 'tab' ? { selected: focused } : undefined}
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      style={styles.tab}
    >
      <View style={styles.iconWrap}>
        {/* الكبسولة الزمردية خلف أيقونة القسم النشط */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: v, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
          <View style={[styles.pill, { backgroundColor: theme.primary }]} />
        </Animated.View>
        <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
          <Ionicons name={focused ? icons[1] : icons[0]} size={22} color={focused ? theme.primaryForeground : theme.navInactive} />
        </Animated.View>
        {badge !== undefined && (
          <View style={[styles.badge, { backgroundColor: theme.gold, borderColor: theme.nav }]}>
            <Text style={[styles.badgeText, { color: theme.onGold }]}>{badge}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: focused ? '700' : '500', color: focused ? theme.link : theme.navInactive }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 56 },
  iconWrap: { width: 58, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { flex: 1, borderRadius: 999 },
  badge: {
    position: 'absolute', top: -5, end: 4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
