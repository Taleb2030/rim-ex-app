// مكوّنات واجهة مشتركة للتطبيق (نفس روح الموقع: ألوان، زوايا، مساحات لمس كبيرة)
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, I18nManager, Modal, Pressable, StyleSheet, Text, TextInput,
  View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { AppError } from '@/lib/api';
import { textDir } from '@/lib/textDir';
import { radius, useTheme } from '@/lib/theme';
import { LANGS, setLanguage, type Lang } from '@/i18n';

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
    <Text numberOfLines={numberOfLines} style={[sizes[variant], { color: color ?? theme.foreground, textAlign: 'auto', writingDirection: I18nManager.isRTL ? 'rtl' : 'ltr' }, style]}>
      {children}
    </Text>
  );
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
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed && !off ? 0.98 : 1 }] },
        variant === 'primary' && styles.shadow,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : icon ? <Ionicons name={icon} size={20} color={palette.fg} /> : null}
      <Text style={[styles.buttonText, { color: palette.fg }]}>{title}</Text>
    </Pressable>
  );
}

// ───────────── الحقول ─────────────

/**
 * حقل نص: اتجاه الكتابة حسب أول حرف (العربية من اليمين، الفرنسية والإنجليزية من اليسار).
 * الحقل الفارغ يتبع اتجاه التطبيق. ltr لاسم المستخدم وكلمة المرور والأرقام.
 */
export function Field({ label, hint, error, ltr, style, value, ...rest }: TextInputProps & { label: string; hint?: ReactNode; error?: string | null; ltr?: boolean }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const dir = ltr ? 'ltr' : textDir(typeof value === 'string' ? value : '') ?? (I18nManager.isRTL ? 'rtl' : 'ltr');
  // textAlign في React Native نسبي لاتجاه الواجهة عند 'left'/'right' مع isRTL، لذلك نحسبه صراحةً
  const align = (dir === 'rtl') === I18nManager.isRTL ? 'left' : 'right';
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color={theme.foreground2}>{label}</AppText>
      <TextInput
        value={value}
        placeholderTextColor={theme.muted}
        onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[
          styles.input,
          { backgroundColor: theme.surface, color: theme.foreground, borderColor: error ? theme.danger : focused ? theme.primary : theme.border, borderWidth: focused ? 2 : 1, textAlign: align, writingDirection: dir },
          style,
        ]}
        {...rest}
      />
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

export function ErrorBox({ error }: { error: unknown }) {
  const text = useErrorText();
  if (!error) return null;
  return <Notice tone="danger">{text(error)}</Notice>;
}

// ───────────── زر اللغة ─────────────

const SHORT: Record<Lang, string> = { ar: 'ع', en: 'EN', fr: 'FR' };

/** زر صغير (🌐 + اللغة) يفتح قائمة. تغيير الاتجاه يعيد تشغيل التطبيق */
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
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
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
  input: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  shadow: { shadowColor: '#0f2421', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  langButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  backdrop: { flex: 1, backgroundColor: 'rgba(5,15,14,0.45)', justifyContent: 'center', padding: 32 },
  menu: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 6, gap: 2 },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14 },
});
