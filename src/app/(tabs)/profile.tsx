// القسم 4: ملفي + الإعدادات (02 §7)
// رأس زمردي (الصورة + الاسم + ثلاث إحصاءات زجاجية)، بطاقة توثيق ملوّنة حسب الحالة،
// ثم إعدادات بأسلوب قوائم iPhone (أيقونة ملوّنة + عنوان + عنصر تحكم)، كلها تظهر بالتتابع.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { FadeIn } from '@/components/FadeIn';
import { ProfileHeader } from '@/components/ProfileHeader';
import { Screen } from '@/components/Screen';
import { AppText, Button, ErrorBox, LanguageButton, Notice, Sheet } from '@/components/ui';
import { useReducedMotion } from '@/lib/motion';
import { useAction } from '@/hooks/useAsync';
import { rpc } from '@/lib/api';
import { enablePush, openSettingsForPush, pushState, turnOffPush, type PushState } from '@/services/push';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/lib/theme';
import { isRTL } from '@/i18n';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/appearance';

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const [themePref, setThemePrefState] = useState<ThemePref>(getThemePref);
  const { signOut, refreshProfile } = useAuth();
  const [push, setPush] = useState<PushState | null>(null);
  const notif = useAction();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordDone, setPasswordDone] = useState(false);

  useEffect(() => { pushState().then(setPush).catch(() => setPush('unsupported')); }, []);

  // مفتاح واحد لكل الإشعارات (الرسائل والصفقات والعروض الجديدة)، كما في الموقع:
  // تشغيل = إذن + ربط الجهاز + إشعارات العروض الجديدة في الحساب. إيقاف = فصل هذا الجهاز + إيقافها.
  const togglePush = async (on: boolean) => {
    const r = await notif.run(async () => {
      const state = on ? await enablePush() : (await turnOffPush(), 'default' as PushState);
      await rpc('update_my_settings', { p_notify_new_offers: on && state === 'granted' });
      await refreshProfile();
      return state;
    });
    if (r) setPush(r);
  };

  const confirmSignOut = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    Alert.alert(t('profile.signOut'), t('profile.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen title={t('profile.title')}>
      <FadeIn><ProfileHeader profile={me} variant="me" /></FadeIn>
      <FadeIn delay={90}><VerificationCard /></FadeIn>

      <FadeIn delay={180} style={{ gap: 8 }}>
        <SectionTitle>{t('profile.settings')}</SectionTitle>
        <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingRow icon="globe-outline" colors={['#3b82f6', '#1d4ed8']} label={t('profile.language')} hint={t(`lang.${i18n.language}`)}>
            <LanguageButton />
          </SettingRow>
          <SettingRow icon="contrast-outline" colors={['#8b5cf6', '#6d28d9']} label={t('profile.appearance')} below={
            <ThemePicker value={themePref} onChange={(p) => { setThemePrefState(p); setThemePref(p); }} />
          } />
          <SettingRow
            icon="notifications-outline" colors={['#fb923c', '#ea580c']} label={t('profile.notifications')} hint={t('profile.notificationsHint')} last
            below={push === 'denied' || push === 'unsupported' || notif.error ? (
              <>
                {push === 'denied' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <AppText variant="small" color={theme.muted} style={{ flex: 1 }}>{t('profile.notificationsDenied')}</AppText>
                    <Button variant="ghost" title={t('common.openSettings')} onPress={openSettingsForPush} style={{ minHeight: 36, paddingHorizontal: 8 }} />
                  </View>
                )}
                {push === 'unsupported' && <AppText variant="small" color={theme.muted}>{t('profile.notificationsUnsupported')}</AppText>}
                <ErrorBox error={notif.error} />
              </>
            ) : undefined}
          >
            <Switch
              value={push === 'granted'}
              onValueChange={(on) => { Haptics.selectionAsync().catch(() => undefined); void togglePush(on); }}
              disabled={notif.busy || push === null || push === 'unsupported' || push === 'denied'}
              trackColor={{ true: theme.primary, false: theme.border }}
              thumbColor="#ffffff"
              accessibilityLabel={t('profile.notifications')}
            />
          </SettingRow>
        </View>
      </FadeIn>

      <FadeIn delay={270} style={{ gap: 8 }}>
        <SectionTitle>{t('profile.account')}</SectionTitle>
        {passwordDone && <Notice tone="success">{t('changePassword.done')}</Notice>}
        <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingRow icon="key-outline" colors={['#64748b', '#334155']} label={t('profile.changePassword')} hint={t('profile.passwordHint')} onPress={() => { setPasswordDone(false); setPasswordOpen(true); }} />
          <SettingRow icon="log-out-outline" colors={['#f87171', '#dc2626']} label={t('profile.signOut')} labelColor={theme.danger} onPress={confirmSignOut} last />
        </View>
      </FadeIn>

      <FadeIn delay={340}><Footer /></FadeIn>

      <Sheet open={passwordOpen} onClose={() => setPasswordOpen(false)} title={t('profile.changePassword')}>
        <ChangePasswordForm onDone={() => { setPasswordOpen(false); setPasswordDone(true); }} />
      </Sheet>
    </Screen>
  );
}

/** بطاقة التوثيق: أيقونة ولون ونص حسب الحالة، وزر عند الحاجة */
function VerificationCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    if (me.status !== 'rejected') return;
    supabase.from('my_verification_status').select('reject_reason').order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setReason((data?.[0]?.reject_reason as string | undefined) ?? null));
  }, [me.status]);

  const look = {
    verified: { icon: 'shield-checkmark', fg: theme.success, bg: theme.successSoft, title: t('profile.verifiedTitle'), text: t('profile.verifiedText') },
    pending: { icon: 'time', fg: theme.warning, bg: theme.warningSoft, title: t('profile.pendingTitle'), text: t('statusBar.pending') },
    unverified: { icon: 'shield-outline', fg: theme.link, bg: theme.primarySoft, title: t('profile.unverifiedTitle'), text: t('statusBar.unverified') },
    rejected: { icon: 'alert-circle', fg: theme.danger, bg: theme.dangerSoft, title: t('profile.rejectedTitle'), text: reason ? t('statusBar.rejected', { reason }) : '' },
    banned: { icon: 'ban', fg: theme.danger, bg: theme.dangerSoft, title: t('userStatus.banned'), text: '' },
  }[me.status] as { icon: keyof typeof Ionicons.glyphMap; fg: string; bg: string; title: string; text: string };

  return (
    <View style={[styles.verify, { backgroundColor: look.bg, borderColor: look.fg + '33' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.verifyIcon, { backgroundColor: look.fg }]}>
          <Ionicons name={look.icon} size={22} color="#ffffff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" color={look.fg}>{look.title}</AppText>
          {!!look.text && <AppText variant="small" color={theme.foreground2}>{look.text}</AppText>}
        </View>
      </View>
      {(me.status === 'unverified' || me.status === 'rejected') && (
        <Button
          variant="primary" icon="shield-checkmark-outline"
          title={me.status === 'unverified' ? t('profile.verify') : t('statusBar.newRequest')}
          onPress={() => router.push('/verify')}
        />
      )}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  const theme = useTheme();
  return <AppText variant="small" color={theme.muted} style={{ fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 6 }}>{children}</AppText>;
}

/** سطر إعدادات: أيقونة في مربع متدرّج + عنوان وتلميح + عنصر تحكم أو سهم، ومحتوى اختياري تحته */
function SettingRow({ icon, colors, label, hint, labelColor, children, below, onPress, last }: {
  icon: keyof typeof Ionicons.glyphMap; colors: [string, string]; label: string; hint?: string; labelColor?: string;
  children?: ReactNode; below?: ReactNode; onPress?: () => void; last?: boolean;
}) {
  const theme = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.rowIcon}>
          <Ionicons name={icon} size={19} color="#ffffff" />
        </LinearGradient>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="label" color={labelColor}>{label}</AppText>
          {!!hint && <AppText variant="small" color={theme.muted} numberOfLines={1}>{hint}</AppText>}
        </View>
        {children}
        {onPress && !children && (
          <View style={[styles.chevron, { backgroundColor: theme.surface2 }]}>
            <Ionicons name="chevron-forward" size={16} color={theme.muted} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
          </View>
        )}
      </View>
      {below ? <View style={{ gap: 8, paddingTop: 12 }}>{below}</View> : null}
    </>
  );
  const rowStyle = [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }];
  if (!onPress) return <View style={rowStyle}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [rowStyle, pressed && { backgroundColor: theme.surface2 }]}>
      {body}
    </Pressable>
  );
}

/** اختيار المظهر: ثلاث معاينات صغيرة لشاشة الهاتف (تلقائي نصف فاتح ونصف داكن) */
const MINI = {
  light: { bg: '#f5f8f6', bar: '#087a55', card: '#ffffff', line: '#dce5e0' },
  dark: { bg: '#0c1210', bar: '#0b5c40', card: '#141c19', line: '#26342e' },
};
function ThemePicker({ value, onChange }: { value: ThemePref; onChange: (p: ThemePref) => void }) {
  const { t } = useTranslation();
  const options: { key: ThemePref; label: string }[] = [
    { key: 'auto', label: t('profile.themeAuto') }, { key: 'light', label: t('profile.themeLight') }, { key: 'dark', label: t('profile.themeDark') },
  ];
  return (
    <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
      {options.map((o) => (
        <ThemeTile key={o.key} kind={o.key} label={o.label} selected={value === o.key} onPress={() => {
          if (value === o.key) return;
          Haptics.selectionAsync().catch(() => undefined);
          onChange(o.key);
        }} />
      ))}
    </View>
  );
}

function ThemeTile({ kind, label, selected, onPress }: { kind: ThemePref; label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const bounce = (to: number) => {
    if (reduced) return;
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  };
  return (
    <Pressable
      onPress={onPress} onPressIn={() => bounce(0.94)} onPressOut={() => bounce(1)}
      accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label}
      style={{ flex: 1 }}
    >
      <Animated.View style={{ gap: 6, alignItems: 'center', transform: [{ scale }] }}>
        <View style={[styles.mini, { borderColor: selected ? theme.primary : theme.border, borderWidth: selected ? 2 : 1 }]}>
          {kind === 'auto' ? (
            <View style={{ flex: 1, flexDirection: 'row', direction: 'ltr' }}>
              <MiniScreen look={MINI.light} />
              <MiniScreen look={MINI.dark} />
            </View>
          ) : <MiniScreen look={MINI[kind]} />}
          {selected && (
            <View style={[styles.check, { backgroundColor: theme.primary }]}>
              <Ionicons name="checkmark" size={12} color="#ffffff" />
            </View>
          )}
        </View>
        <AppText variant="small" color={selected ? theme.link : theme.foreground2} style={{ fontWeight: selected ? '800' : '600' }}>{label}</AppText>
      </Animated.View>
    </Pressable>
  );
}

function MiniScreen({ look }: { look: (typeof MINI)['light'] }) {
  return (
    <View style={{ flex: 1, backgroundColor: look.bg, overflow: 'hidden' }}>
      <View style={{ height: 16, backgroundColor: look.bar }} />
      <View style={{ margin: 6, padding: 5, gap: 4, borderRadius: 5, backgroundColor: look.card }}>
        <View style={{ height: 4, width: '70%', borderRadius: 2, backgroundColor: look.line }} />
        <View style={{ height: 4, width: '45%', borderRadius: 2, backgroundColor: look.line }} />
      </View>
    </View>
  );
}

/** التذييل: الشعار + الاسم + الإصدار */
function Footer() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 10 }}>
      <Image source={require('../../../assets/icon.png')} style={styles.footerLogo} accessibilityIgnoresInvertColors />
      <Text style={{ color: theme.foreground2, fontSize: 13, fontWeight: '700' }}>
        {t('app.name')} · {t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </Text>
      <Text style={{ color: theme.muted, fontSize: 12, textAlign: 'center' }}>{t('profile.madeFor')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  verify: { borderRadius: radius.lg, padding: 14, gap: 12, borderWidth: 1 },
  verifyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { paddingHorizontal: 14, paddingVertical: 10 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  chevron: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mini: { width: '100%', height: 70, borderRadius: 12, overflow: 'hidden' },
  check: { position: 'absolute', top: 5, end: 5, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff' },
  footerLogo: { width: 40, height: 40, borderRadius: 11 },
});
