// شريط التنقل السفلي: بطاقة عائمة بزوايا دائرية، والقسم النشط داخل كبسولة زمردية
// تظهر بحركة نابضة. يتبع اتجاه اللغة تلقائياً (في العربية يبدأ "الرئيسية" من اليمين).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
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
    <View style={{ backgroundColor: theme.background, paddingHorizontal: 14, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10) }}>
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: theme.surface, borderColor: theme.border, shadowOpacity: theme.dark ? 0.45 : 0.12 }]}>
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
      {menuOpen && <MenuPanel placement="bottom" onClose={() => setMenuOpen(false)} />}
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

  const gradient = theme.button;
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
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pill} />
        </Animated.View>
        <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
          <Ionicons name={focused ? icons[1] : icons[0]} size={22} color={focused ? '#ffffff' : theme.muted} />
        </Animated.View>
        {badge !== undefined && (
          <View style={[styles.badge, { borderColor: theme.surface }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: focused ? '800' : '600', color: focused ? theme.link : theme.muted }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6, paddingVertical: 7,
    shadowColor: '#0e231b', shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 52 },
  iconWrap: { width: 58, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { flex: 1, borderRadius: 16 },
  badge: {
    position: 'absolute', top: -5, end: 4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#dc2626', borderWidth: 2,
  },
  badgeText: { color: '#ffffff', fontSize: 10.5, fontWeight: '800' },
});
