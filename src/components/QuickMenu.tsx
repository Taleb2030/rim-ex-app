// القائمة: بعد الدخول تُفتح من زر "القائمة" في الشريط السفلي (تنبثق من الأسفل)،
// وقبل الدخول من زر في أعلى شاشات الدخول والتسجيل (تنبثق من الأعلى).
// بعد الدخول: بطاقتي (تفتح ملفي) + الإشعارات + اللغة + المظهر + رابط كل الإعدادات.
// قبل الدخول (شاشات الدخول والتسجيل): اللغة والمظهر فقط.
// الزائر يتصفح بلا حساب (من الشريط السفلي): بطاقة "أنت تتصفح كزائر" مع الدخول وإنشاء حساب، ثم اللغة والمظهر.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useAuth, type MyProfile } from '@/auth/AuthProvider';
import { openAuth } from '@/components/Guest';
import { usePushToggle } from '@/hooks/usePushToggle';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/appearance';
import { useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';
import { LANGS, isRTL, setLanguage, type Lang } from '@/i18n';

const tap = () => Haptics.selectionAsync().catch(() => undefined);

export function QuickMenu() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => { tap(); setOpen(true); }}
        accessibilityRole="button"
        accessibilityLabel={t('common.quickMenu')}
        hitSlop={6}
        style={({ pressed }) => [styles.trigger, { backgroundColor: theme.surface2, borderColor: theme.border, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Ionicons name="menu-outline" size={22} color={theme.foreground2} />
      </Pressable>
      {open && <MenuPanel placement="top" onClose={() => setOpen(false)} />}
    </>
  );
}

/** زر الصورة الرمزية في رأس الرئيسية (44px، حرف الاسم الأخضر على أخضر 10%): يفتح نفس قائمة الإعدادات */
export function AvatarMenuButton({ name }: { name: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => { tap(); setOpen(true); }}
        accessibilityRole="button"
        accessibilityLabel={t('common.quickMenu')}
        style={({ pressed }) => [styles.avatarButton, { backgroundColor: theme.primarySoft, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Text style={{ color: theme.link, fontSize: 18, fontWeight: '700' }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
      </Pressable>
      {open && <MenuPanel placement="top" onClose={() => setOpen(false)} />}
    </>
  );
}

/** top: تحت زر الرأس. bottom: فوق الشريط السفلي، جهة النهاية. guestCard: دعوة الزائر للدخول (ليس في شاشات الدخول نفسها) */
export function MenuPanel({ onClose, placement = 'top', guestCard = false }: { onClose: () => void; placement?: 'top' | 'bottom'; guestCard?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { state } = useAuth();
  const me = state.status === 'ready' ? state.profile : null;
  const rtl = isRTL();
  const [anim] = useState(() => new Animated.Value(0));
  const closing = useRef(false);

  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: reduced ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [anim, reduced]);

  const close = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(anim, { toValue: 0, duration: reduced ? 0 : 140, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      onClose();
      then?.();
    });
  };

  // تنبثق من جهة الزر: من الأعلى لزر الرأس، ومن الأسفل لزر الشريط
  const fromBottom = placement === 'bottom';
  const panelMotion = {
    opacity: anim,
    transform: [
      { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [fromBottom ? 12 : -10, 0] }) },
      { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
    ],
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
      <View style={[StyleSheet.absoluteFill, { direction: rtl ? 'rtl' : 'ltr' }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim, opacity: anim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel={t('common.close')} />
        </Animated.View>

        <Animated.View
          style={[
            styles.panel,
            fromBottom ? { bottom: Math.max(insets.bottom, 10) + 84 } : { top: insets.top + 56 },
            { backgroundColor: theme.sheet, borderColor: theme.border },
            panelMotion,
          ]}
        >
          {me && <MeCard me={me} onPress={() => close(() => router.navigate('/(tabs)/profile'))} />}
          {!me && guestCard && <GuestCard onPick={(to) => close(() => openAuth(to))} />}

          {me && (
            <Group>
              <NotificationsRow />
            </Group>
          )}

          <Group title={t('profile.language')} icon="globe-outline">
            <LanguageChips onPicked={(l, changed) => close(() => { if (changed) setLanguage(l); })} />
          </Group>

          <Group title={t('profile.appearance')} icon="contrast-outline">
            <ThemeChips />
          </Group>

          {me && (
            <Pressable
              onPress={() => close(() => router.navigate('/(tabs)/profile'))}
              accessibilityRole="link"
              style={({ pressed }) => [styles.footer, { backgroundColor: pressed ? theme.surface2 : 'transparent' }]}
            >
              <Ionicons name="settings-outline" size={17} color={theme.link} />
              <Text style={[styles.footerText, { color: theme.link }]}>{t('menu.allSettings')}</Text>
              <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={theme.link} />
            </Pressable>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** بطاقتي: رأس أخضر صلب مثل بطاقات التطبيق الكبيرة */
function MeCard({ me, onPress }: { me: MyProfile; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const rtl = isRTL();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('menu.viewProfile')}>
      {({ pressed }) => (
        <View style={[styles.me, { backgroundColor: theme.hero, opacity: pressed ? 0.9 : 1 }]}>
          <View style={[styles.avatarRing, { backgroundColor: theme.white }]}>
            <View style={[styles.meAvatar, { backgroundColor: theme.gold }]}>
              <Text style={{ color: theme.onGold, fontSize: 18, fontWeight: '700' }}>{(me.full_name.trim()[0] ?? '?').toUpperCase()}</Text>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.meName, { color: theme.heroFg, textAlign: rtl ? 'right' : 'left' }]}>{me.full_name}</Text>
            <Text numberOfLines={1} style={[styles.meSub, { color: theme.heroFg2, textAlign: rtl ? 'right' : 'left' }]}>{t('menu.viewProfile')}</Text>
          </View>
          <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.heroFg2} />
        </View>
      )}
    </Pressable>
  );
}

/** الزائر: بطاقة خضراء مثل "بطاقتي" مع زرّي الدخول وإنشاء حساب */
function GuestCard({ onPick }: { onPick: (to: 'signup' | 'login') => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const rtl = isRTL();
  const align = rtl ? 'right' : 'left';
  return (
    <View style={[styles.guest, { backgroundColor: theme.hero }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.avatarRing, { backgroundColor: theme.white }]}>
          <View style={[styles.meAvatar, { backgroundColor: theme.gold }]}>
            <Ionicons name="person" size={20} color={theme.onGold} />
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[styles.meName, { color: theme.heroFg, textAlign: align }]}>{t('guest.menuTitle')}</Text>
          <Text numberOfLines={2} style={[styles.meSub, { color: theme.heroFg2, textAlign: align }]}>{t('guest.menuText')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={() => onPick('login')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.guestBtn, { backgroundColor: theme.white, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text numberOfLines={1} style={[styles.guestBtnText, { color: theme.ink }]}>{t('guest.signIn')}</Text>
        </Pressable>
        <Pressable
          onPress={() => onPick('signup')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.guestBtn, { backgroundColor: theme.gold, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text numberOfLines={1} style={[styles.guestBtnText, { color: theme.onGold }]}>{t('signup.submit')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Group({ title, icon, children }: { title?: string; icon?: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      {title && (
        <View style={styles.groupHead}>
          {icon && <Ionicons name={icon} size={14} color={theme.muted} />}
          <Text style={[styles.groupTitle, { color: theme.muted }]}>{title}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

function NotificationsRow() {
  const { t } = useTranslation();
  const theme = useTheme();
  const rtl = isRTL();
  const { on, locked, push, toggle } = usePushToggle();
  const hint = push === 'denied' ? t('menu.notifDenied') : t('menu.notifHint');
  return (
    <View style={[styles.notif, { backgroundColor: theme.surface2 }]}>
      <View style={[styles.notifIcon, { backgroundColor: on ? theme.primary : theme.greenSoft }]}>
        <Ionicons name={on ? 'notifications' : 'notifications-off-outline'} size={17} color={on ? theme.primaryForeground : theme.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.rowLabel, { color: theme.foreground, textAlign: rtl ? 'right' : 'left' }]}>{t('profile.notifications')}</Text>
        <Text numberOfLines={1} style={[styles.rowHint, { color: theme.muted, textAlign: rtl ? 'right' : 'left' }]}>{hint}</Text>
      </View>
      <Switch
        value={on}
        onValueChange={(v) => { tap(); void toggle(v); }}
        disabled={locked}
        trackColor={{ true: theme.primary, false: theme.greenSoft }}
        thumbColor={theme.white}
        ios_backgroundColor={theme.greenSoft}
        accessibilityLabel={t('profile.notifications')}
      />
    </View>
  );
}

function LanguageChips({ onPicked }: { onPicked: (l: Lang, changed: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const current = (LANGS as readonly string[]).includes(i18n.language) ? (i18n.language as Lang) : 'ar';
  return (
    <Chips
      items={LANGS.map((l) => ({ key: l, label: t(`lang.${l}`) }))}
      value={current}
      onChange={(l) => { tap(); onPicked(l, l !== current); }}
    />
  );
}

function ThemeChips() {
  const { t } = useTranslation();
  const [pref, setPref] = useState<ThemePref>(getThemePref);
  return (
    <Chips<ThemePref>
      items={[
        { key: 'light', label: t('profile.themeLight'), icon: 'sunny-outline' },
        { key: 'dark', label: t('profile.themeDark'), icon: 'moon-outline' },
        { key: 'auto', label: t('profile.themeAuto'), icon: 'phone-portrait-outline' },
      ]}
      value={pref}
      onChange={(p) => {
        if (p === pref) return;
        tap();
        setPref(p);
        setThemePref(p);
      }}
    />
  );
}

/** ثلاثة اختيارات متجاورة داخل حاوية واحدة؛ المختار بطاقة بيضاء بحدّ أخضر */
function Chips<K extends string>({ items, value, onChange }: {
  items: { key: K; label: string; icon?: keyof typeof Ionicons.glyphMap }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.chips, { backgroundColor: theme.greenTrack }]} accessibilityRole="radiogroup">
      {items.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={({ pressed }) => [
              styles.chip,
              on
                ? { backgroundColor: theme.surface, borderColor: theme.link }
                : { borderColor: 'transparent', opacity: pressed ? 0.7 : 1 },
            ]}
          >
            {o.icon && <Ionicons name={o.icon} size={17} color={on ? theme.link : theme.muted} />}
            <Text numberOfLines={1} style={[styles.chipText, { color: on ? theme.link : theme.muted, fontWeight: on ? '700' : '500' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  avatarButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  panel: {
    position: 'absolute', end: 14, width: 300, maxWidth: '92%', borderRadius: radius.lg, borderWidth: 1,
    padding: 10, gap: 12,
  },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, padding: 12 },
  avatarRing: { borderRadius: 26, padding: 2 },
  meAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  meName: { fontSize: 16, fontWeight: '700' },
  meSub: { fontSize: 12.5, marginTop: 2 },
  guest: { borderRadius: radius.lg, padding: 12, gap: 12 },
  guestBtn: { flex: 1, minHeight: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  guestBtnText: { fontSize: 14, fontWeight: '700' },
  group: { gap: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  groupTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  notif: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 10 },
  notifIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowHint: { fontSize: 12, marginTop: 1 },
  chips: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 7, paddingHorizontal: 4, borderRadius: radius.sm, borderWidth: 1.5 },
  chipText: { fontSize: 12.5 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: radius.md },
  footerText: { fontSize: 14, fontWeight: '700' },
});
