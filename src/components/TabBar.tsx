// شريط التنقل السفلي: بطاقة عائمة بزوايا دائرية، والقسم النشط داخل كبسولة زمردية
// تظهر بحركة نابضة. يتبع اتجاه اللغة تلقائياً (في العربية يبدأ "الرئيسية" من اليمين).
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/lib/theme';
import { useReducedMotion } from '@/lib/motion';

type IconName = keyof typeof Ionicons.glyphMap;

/** أيقونة كل قسم: [عادية، نشطة] */
export const TAB_ICONS: Record<string, [IconName, IconName]> = {
  index: ['home-outline', 'home'],
  trade: ['swap-horizontal-outline', 'swap-horizontal'],
  chat: ['chatbubbles-outline', 'chatbubbles'],
  profile: ['person-outline', 'person'],
};

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.background, paddingHorizontal: 14, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10) }}>
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: theme.surface, borderColor: theme.border, shadowOpacity: theme.dark ? 0.45 : 0.12 }]}>
        {state.routes.map((route, index) => {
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
      </View>
    </View>
  );
}

function Tab({ label, icons, badge, focused, onPress, onLongPress }: {
  label: string; icons: [IconName, IconName]; badge?: string | number; focused: boolean; onPress: () => void; onLongPress: () => void;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    if (reduced) { v.setValue(focused ? 1 : 0); return; }
    Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 9 }).start();
  }, [focused, reduced, v]);

  const gradient = theme.dark ? (['#087a50', '#054d33'] as const) : (['#0a8558', '#05603e'] as const);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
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
