// مكوّنات واجهة مشتركة للتطبيق (نفس روح الموقع: ألوان، زوايا، مساحات لمس كبيرة)
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppError } from '@/lib/api';
import { fmtClock, fmtNumber, toNewUm } from '@/lib/format';
import type { Currency, OfferStatus, TradeStatus, UserStatus } from '@/lib/types';
import { textDir } from '@/lib/textDir';
import { radius, useTheme } from '@/lib/theme';
import { LANGS, isRTL, setLanguage, type Lang } from '@/i18n';
import { setThemePref } from '@/lib/appearance';
import { useReducedMotion } from '@/lib/motion';
import { useOnline } from '@/hooks/useOnline';
import * as Haptics from 'expo-haptics';

// ───────────── النص ─────────────

type TextVariant = 'title' | 'heading' | 'body' | 'label' | 'small';
const sizes: Record<TextVariant, TextStyle> = {
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 14, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18 },
};

export function AppText({ variant = 'body', color, style, children, numberOfLines }: {
  variant?: TextVariant; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number;
}) {
  const theme = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[sizes[variant], { color: color ?? theme.foreground, textAlign: 'auto', writingDirection: isRTL() ? 'rtl' : 'ltr' }, style]}>
      {children}
    </Text>
  );
}

// ───────────── الانتظار الطويل ─────────────

/** true إن بقي active صحيحاً أكثر من ms (طلب يتأخر بسبب اتصال ضعيف) */
export function useTakingLong(active: boolean, ms: number): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setLong(true), ms);
    return () => { clearTimeout(timer); setLong(false); };
  }, [active, ms]);
  return active && long;
}

// ───────────── الأزرار ─────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({ title, onPress, variant = 'secondary', loading, disabled, icon, style }: {
  title: string; onPress?: () => void; variant?: ButtonVariant; loading?: boolean; disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const palette = {
    primary: { bg: theme.primary, fg: theme.primaryForeground, border: theme.primary },
    secondary: { bg: theme.surface, fg: theme.foreground, border: theme.border },
    ghost: { bg: 'transparent', fg: theme.foreground2, border: 'transparent' },
    danger: { bg: theme.dangerSoft, fg: theme.danger, border: 'transparent' },
  }[variant];
  const off = disabled || loading;
  const { t } = useTranslation();
  // الطلب يتأخر: نطمئن المستخدم أنه ما زال يعمل بدل زر يدور بلا تفسير
  const slow = useTakingLong(!!loading, 3000);
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed && !off ? 0.98 : 1 }] },
        variant === 'primary' && [styles.shadow, { shadowColor: theme.primary, shadowOpacity: off ? 0 : 0.3, shadowRadius: 12 }],
        style,
      ]}
    >
      {variant === 'primary' && (
        <LinearGradient
          colors={theme.button}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
        />
      )}
      {loading ? <ActivityIndicator color={palette.fg} /> : icon ? <Ionicons name={icon} size={20} color={palette.fg} /> : null}
      <Text style={[styles.buttonText, { color: palette.fg }]} numberOfLines={1}>{slow ? t('network.stillWorking') : title}</Text>
    </Pressable>
  );
}

// ───────────── الحقول ─────────────

/**
 * حقل نص: اتجاه الكتابة حسب أول حرف (العربية من اليمين، الفرنسية والإنجليزية من اليسار).
 * الحقل الفارغ يتبع اتجاه التطبيق. ltr لاسم المستخدم وكلمة المرور والأرقام.
 */
export function Field({ label, hint, error, invalid, ltr, style, value, icon, secureTextEntry, ...rest }: TextInputProps & {
  label: string; hint?: ReactNode; error?: string | null; invalid?: boolean; ltr?: boolean; icon?: keyof typeof Ionicons.glyphMap;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const dir = ltr ? 'ltr' : textDir(typeof value === 'string' ? value : '') ?? (isRTL() ? 'rtl' : 'ltr');
  // في حقل الكتابة (TextInput) left/right جهتان فعليتان لا تنقلبان مع اتجاه الواجهة:
  // العربية تبدأ من اليمين والإنجليزية من اليسار مهما كانت لغة الواجهة
  const align = dir === 'rtl' ? 'right' : 'left';
  const bad = !!error || !!invalid;
  const tint = bad ? theme.danger : focused ? theme.primary : theme.muted;
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color={focused ? theme.primary : theme.foreground2}>{label}</AppText>
      <View
        style={[
          styles.inputBox,
          // على الحقل النشط نغيّر لون الحد فقط: إضافة ظل/خلفية عند التركيز تجعل iOS يعيد بناء الحاوية فتُغلق لوحة المفاتيح
          { backgroundColor: theme.surface2, borderColor: bad ? theme.danger : focused ? theme.primary : theme.border, borderWidth: 1.5 },
        ]}
      >
        {icon && <Ionicons name={icon} size={20} color={tint} style={{ marginStart: 12 }} />}
        <TextInput
          value={value}
          placeholderTextColor={theme.muted}
          secureTextEntry={secureTextEntry && !reveal}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          style={[styles.input, { flex: 1, color: theme.foreground, textAlign: align, writingDirection: dir }, style]}
          {...rest}
        />
        {secureTextEntry && (
          <Pressable
            onPress={() => setReveal((v) => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t(reveal ? 'common.hidePassword' : 'common.showPassword')}
            style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' }}
          >
            <Ionicons name={reveal ? 'eye-off-outline' : 'eye-outline'} size={20} color={tint} />
          </Pressable>
        )}
      </View>
      {error ? <AppText variant="small" color={theme.danger}>{error}</AppText> : hint ? <AppText variant="small" color={theme.muted}>{hint}</AppText> : null}
    </View>
  );
}

// ───────────── الهيكل ─────────────

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.card, styles.shadow, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>{children}</View>;
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode }) {
  const theme = useTheme();
  const map = {
    info: [theme.infoSoft, theme.verified], warning: [theme.warningSoft, theme.warning],
    danger: [theme.dangerSoft, theme.danger], success: [theme.successSoft, theme.success],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 }}>
      {typeof children === 'string' ? <AppText variant="small" color={fg}>{children}</AppText> : children}
    </View>
  );
}

export function useErrorText() {
  const { t } = useTranslation();
  return (e: unknown) => {
    const code = e instanceof AppError ? e.code : typeof e === 'string' ? e : 'UNKNOWN';
    return t(`errors.${code}`, { defaultValue: `${t('errors.UNKNOWN')} (${code})` });
  };
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const text = useErrorText();
  if (!error) return null;
  return (
    <Notice tone="danger">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <AppText variant="small" color={theme.danger} style={{ flexShrink: 1 }}>{text(error)}</AppText>
        {onRetry && (
          <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
            <AppText variant="small" color={theme.danger} style={{ fontWeight: '700' }}>{t('common.retry')}</AppText>
          </Pressable>
        )}
      </View>
    </Notice>
  );
}

export function Loading() {
  const { t } = useTranslation();
  const theme = useTheme();
  const online = useOnline();
  const slow = useTakingLong(true, 4000);
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 48, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ActivityIndicator color={theme.muted} />
        <AppText variant="small" color={theme.muted}>{online ? t('common.loading') : t('network.waiting')}</AppText>
      </View>
      {online && slow && (
        <AppText variant="small" color={theme.muted} style={{ textAlign: 'center' }}>{t('network.slow')}</AppText>
      )}
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <AppText variant="small" color={theme.muted} style={{ textAlign: 'center', paddingVertical: 40 }}>{children}</AppText>;
}

// ───────────── الشارات والأرقام ─────────────

export type Tone = 'slate' | 'teal' | 'blue' | 'amber' | 'green' | 'red';

export function Badge({ tone = 'slate', children }: { tone?: Tone; children: ReactNode }) {
  const theme = useTheme();
  const [bg, fg] = {
    slate: [theme.surface2, theme.foreground2], teal: [theme.primarySoft, theme.link], blue: [theme.infoSoft, theme.verified],
    amber: [theme.warningSoft, theme.warning], green: [theme.successSoft, theme.success], red: [theme.dangerSoft, theme.danger],
  }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{children}</Text>
    </View>
  );
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation();
  const tone: Record<UserStatus, Tone> = { unverified: 'slate', pending: 'amber', verified: 'blue', rejected: 'slate', banned: 'red' };
  return <Badge tone={tone[status]}>{t(`userStatus.${status}`)}</Badge>;
}

/** سطر "عنوان ... قيمة" داخل بطاقة */
export function InfoRow({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: theme.border }}>
      <AppText variant="small" color={theme.muted}>{label}</AppText>
      {typeof children === 'string' ? <AppText variant="label">{children}</AppText> : children}
    </View>
  );
}

export function TradeStatusBadge({ status }: { status: TradeStatus }) {
  const { t } = useTranslation();
  const tone: Record<TradeStatus, Tone> = { active: 'teal', completed: 'green', rejected: 'red', cancelled: 'slate', expired: 'amber' };
  return <Badge tone={tone[status]}>{t(`tradeStatus.${status}`)}</Badge>;
}

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const { t } = useTranslation();
  const tone: Record<OfferStatus, Tone> = { open: 'green', locked: 'amber', completed: 'blue', cancelled: 'slate' };
  return <Badge tone={tone[status]}>{t(`offerStatus.${status}`)}</Badge>;
}

/** اختيار النجوم 1-5 */
export function StarInput({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, direction: 'ltr' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={disabled} onPress={() => onChange(n)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${n}`}>
          <Ionicons name={n <= value ? 'star' : 'star-outline'} size={30} color="#f59e0b" />
        </Pressable>
      ))}
    </View>
  );
}

/** عدّاد تنازلي mm:ss (أحمر في آخر 5 دقائق) */
export function Countdown({ until, onExpire, size = 14 }: { until: string; onExpire?: () => void; size?: number }) {
  const theme = useTheme();
  const end = new Date(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  const expire = useRef(onExpire);
  useEffect(() => { expire.current = onExpire; });
  useEffect(() => {
    let fired = false;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= end && !fired) { fired = true; expire.current?.(); }
    }, 1000);
    return () => clearInterval(id);
  }, [end]);
  const left = Math.max(0, (end - now) / 1000);
  return <Num style={{ color: left < 300 ? theme.danger : theme.foreground, fontSize: size, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtClock(left)}</Num>;
}

/** رقم يُكتب دائماً من اليسار (الأرقام غربية في كل اللغات، A16) */
export function Num({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ writingDirection: 'ltr' }, style]}>{children}</Text>;
}

/** مبلغ بعملته. للأوقية: سطر صغير بالأوقية الجديدة (÷10) تحته (A1) */
export function Amount({ value, currency, size = 16, align }: { value: number | string; currency: Currency; size?: number; align?: 'start' | 'end' }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ alignItems: align === 'end' ? 'flex-end' : 'flex-start' }}>
      <Text style={{ color: theme.foreground, fontSize: size, fontWeight: '700', letterSpacing: size > 20 ? -0.4 : 0 }}>
        <Num>{fmtNumber(value)}</Num> {t(`currency.${currency}`)}
      </Text>
      {currency === 'UM' && (
        <Text style={{ color: theme.muted, fontSize: 12 }}>= <Num>{fmtNumber(toNewUm(value))}</Num> {t('currency.newUm')}</Text>
      )}
    </View>
  );
}

/** علامة التوثيق ✔ */
export function VerifiedMark({ status }: { status: UserStatus }) {
  const theme = useTheme();
  if (status !== 'verified') return null;
  return <Ionicons name="checkmark-circle" size={16} color={theme.verified} accessibilityLabel="✔" />;
}

export function Stars({ avg, count }: { avg: number; count: number }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Ionicons name="star" size={12} color="#f59e0b" />
      {/* رقمان منفصلان: في نص واحد بلا حروف تنقلب الأقواس في العربية ")3(" */}
      <Num style={{ color: theme.foreground2, fontSize: 12 }}>{fmtNumber(avg, 1)}</Num>
      <Num style={{ color: theme.muted, fontSize: 12 }}>({count})</Num>
    </View>
  );
}

// تدرجات الصور الرمزية (يُختار واحد ثابت حسب الاسم). كل منها يحقق تبايناً كافياً مع الحرف الأبيض
const AVATAR_GRADIENTS = [
  ['#087a55', '#055a3d'], ['#2563eb', '#1e40af'], ['#7c3aed', '#5b21b6'],
  ['#db2777', '#9d174d'], ['#c2410c', '#7c2d12'], ['#0e7490', '#164e63'],
] as const;

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const letter = (name.trim()[0] ?? '?').toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const colors = AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: size * 0.42 }}>{letter}</Text>
    </View>
  );
}

const SEG_PAD = 4;
const SEG_GAP = 4;

/**
 * مفتاح اختيار: خلفية بيضاء تنزلق إلى الخيار المختار.
 * تُثبَّت الخلفية عند "بداية" الصف (start)، فتكون يميناً في العربية، وتتحرك translateX
 * بالإشارة المعاكسة هناك (translateX جهة فعلية لا تنقلب).
 */
export function Segmented<K extends string>({ value, onChange, options }: { value: K; onChange: (k: K) => void; options: { key: K; label: string }[] }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const segment = width ? (width - SEG_PAD * 2 - SEG_GAP * (options.length - 1)) / options.length : 0;
  const [x] = useState(() => new Animated.Value(index));
  useEffect(() => {
    if (reduced) { x.setValue(index); return; }
    Animated.spring(x, { toValue: index, friction: 8, tension: 90, useNativeDriver: true }).start();
  }, [index, x, reduced]);
  const step = (segment + SEG_GAP) * (isRTL() ? -1 : 1);

  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', gap: SEG_GAP, padding: SEG_PAD, borderRadius: radius.md, backgroundColor: theme.surface2 }}
    >
      {segment > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shadow,
            {
              position: 'absolute', top: SEG_PAD, bottom: SEG_PAD, start: SEG_PAD, width: segment, borderRadius: radius.sm, backgroundColor: theme.surface,
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, step] }) }],
            },
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => { if (!on) Haptics.selectionAsync().catch(() => undefined); onChange(o.key); }}
            // قبل قياس العرض نلوّن الخيار نفسه، ثم تتولى الخلفية المنزلقة
            style={[{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.sm }, on && !segment && [{ backgroundColor: theme.surface }, styles.shadow]]}
          >
            <Text style={{ color: on ? theme.foreground : theme.foreground2, fontSize: 13, fontWeight: on ? '700' : '600' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ───────────── نافذة سفلية ─────────────

/** نافذة تنزلق من الأسفل، تصعد مع لوحة المفاتيح، ويغلقها الضغط خارجها */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, direction: isRTL() ? 'rtl' : 'ltr' }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(5,15,14,0.45)' }} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <AppText variant="heading" style={{ flex: 1 }}>{title}</AppText>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
              <Ionicons name="close" size={24} color={theme.muted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingVertical: 14 }} style={{ flexGrow: 0 }}>
            {children}
          </ScrollView>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ───────────── زر اللغة ─────────────

const SHORT: Record<Lang, string> = { ar: 'ع', en: 'EN', fr: 'FR' };

/** زر صغير (🌐 + اللغة) يفتح قائمة. تغيير الاتجاه يعيد تشغيل التطبيق */
/** زر الشمس/القمر: يبدّل بين الفاتح والداكن، والأيقونة تدور عند التبديل */
export function ThemeButton() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [spin] = useState(() => new Animated.Value(0));
  const toggle = () => {
    Haptics.selectionAsync().catch(() => undefined);
    spin.setValue(0);
    Animated.timing(spin, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
    setThemePref(theme.dark ? 'light' : 'dark');
  };
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] });
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={t('common.toggleTheme')}
      hitSlop={4}
      style={({ pressed }) => [styles.themeButton, { backgroundColor: theme.surface2, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons name={theme.dark ? 'sunny-outline' : 'moon-outline'} size={19} color={theme.dark ? '#f2c14e' : theme.foreground2} />
      </Animated.View>
    </Pressable>
  );
}

export function LanguageButton() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const current = (LANGS as readonly string[]).includes(i18n.language) ? (i18n.language as Lang) : 'ar';
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('common.language')}
        style={({ pressed }) => [styles.langButton, { backgroundColor: theme.surface2, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}
      >
        <Ionicons name="globe-outline" size={18} color={theme.foreground2} />
        <Text style={{ color: theme.foreground2, fontWeight: '600' }}>{SHORT[current]}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.backdrop, { direction: isRTL() ? 'rtl' : 'ltr' }]} onPress={() => setOpen(false)}>
          <View style={[styles.menu, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {LANGS.map((l) => (
              <Pressable
                key={l}
                accessibilityRole="button"
                onPress={() => { setOpen(false); if (l !== current) setLanguage(l); }}
                style={({ pressed }) => [styles.menuItem, { backgroundColor: l === current ? theme.primarySoft : pressed ? theme.surface2 : 'transparent' }]}
              >
                <Text style={{ color: l === current ? theme.link : theme.foreground, fontSize: 16, fontWeight: '600' }}>{t(`lang.${l}`)}</Text>
                {l === current && <Ionicons name="checkmark" size={18} color={theme.link} />}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  inputBox: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  shadow: { shadowColor: '#0f2421', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  themeButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  langButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  backdrop: { flex: 1, backgroundColor: 'rgba(5,15,14,0.45)', justifyContent: 'center', padding: 32 },
  menu: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 6, gap: 2 },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 20, paddingTop: 8, maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14 },
});
