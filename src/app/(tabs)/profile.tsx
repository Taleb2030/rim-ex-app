// القسم 4: ملفي + الإعدادات (02 §7)
// رأس زمردي (الصورة + الاسم + ثلاث إحصاءات زجاجية)، بطاقة توثيق ملوّنة حسب الحالة،
// ثم إعدادات بأسلوب قوائم iPhone (أيقونة ملوّنة + عنوان + عنصر تحكم)، كلها تظهر بالتتابع.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { FadeIn } from '@/components/FadeIn';
import { ProfileHeader } from '@/components/ProfileHeader';
import { Screen } from '@/components/Screen';
import { AppText, Avatar, Button, ErrorBox, LanguageButton, Loading, Notice, Sheet } from '@/components/ui';
import { useAction, useAsync } from '@/hooks/useAsync';
import { useLoop, useReducedMotion } from '@/lib/motion';
import { invokeFunction, must, rpc } from '@/lib/api';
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
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);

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
        {passwordDone && <FadeIn distance={8}><Notice tone="success">{t('changePassword.done')}</Notice></FadeIn>}
        <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingRow icon="key-outline" colors={['#64748b', '#334155']} label={t('profile.changePassword')} hint={t('profile.passwordHint')} onPress={() => { setPasswordDone(false); setPasswordOpen(true); }} />
          <SettingRow icon="ban-outline" colors={['#a78bfa', '#7c3aed']} label={t('profile.blockedUsers')} hint={t('profile.blockedHint')} onPress={() => setBlockedOpen(true)} />
          <SettingRow icon="log-out-outline" colors={['#fb923c', '#ea580c']} label={t('profile.signOut')} onPress={confirmSignOut} />
          <SettingRow icon="trash-outline" colors={['#f87171', '#dc2626']} label={t('profile.deleteAccount')} hint={t('profile.deleteHint')} labelColor={theme.danger} onPress={() => setDeleteOpen(true)} last />
        </View>
      </FadeIn>

      <FadeIn delay={340}><Footer /></FadeIn>

      <Sheet open={blockedOpen} onClose={() => setBlockedOpen(false)} title={t('profile.blockedUsers')}>
        {blockedOpen && <BlockedUsers />}
      </Sheet>

      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t('profile.deleteTitle')}>
        <DeleteAccount onCancel={() => setDeleteOpen(false)} onDeleted={signOut} />
      </Sheet>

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
        {me.status === 'pending'
          ? <PendingIcon color={look.fg} icon={look.icon} />
          : (
            <View style={[styles.verifyIcon, { backgroundColor: look.fg }]}>
              <Ionicons name={look.icon} size={22} color="#ffffff" />
            </View>
          )}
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

/** أيقونة "قيد المراجعة": هالة تتسع بهدوء حولها (الطلب ما زال يُراجَع) */
function PendingIcon({ color, icon }: { color: string; icon: keyof typeof Ionicons.glyphMap }) {
  const v = useLoop(1400);
  return (
    <View style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[styles.verifyIcon, {
          position: 'absolute', backgroundColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
        }]}
      />
      <View style={[styles.verifyIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={22} color="#ffffff" />
      </View>
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  const theme = useTheme();
  return <AppText variant="small" color={theme.muted} style={{ fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 6 }}>{children}</AppText>;
}

/**
 * سطر إعدادات: أيقونة ملوّنة على خلفية فاتحة من لونها (أهدأ من المربع المتدرّج الكامل)
 * + عنوان وتلميح + عنصر تحكم أو سهم، ومحتوى اختياري تحته.
 * colors: [فاتح، غامق] — الغامق للأيقونة في الوضع الفاتح، والفاتح في الداكن.
 */
function SettingRow({ icon, colors, label, hint, labelColor, children, below, onPress, last }: {
  icon: keyof typeof Ionicons.glyphMap; colors: [string, string]; label: string; hint?: string; labelColor?: string;
  children?: ReactNode; below?: ReactNode; onPress?: () => void; last?: boolean;
}) {
  const theme = useTheme();
  const tint = theme.dark ? colors[0] : colors[1];
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
        <View style={[styles.rowIcon, { backgroundColor: tint + (theme.dark ? '2e' : '1f') }]}>
          <Ionicons name={icon} size={19} color={tint} />
        </View>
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

/** قائمة من حظرتهم، مع إلغاء الحظر */
function BlockedUsers() {
  const { t } = useTranslation();
  const theme = useTheme();
  const unblock = useAction();
  const { data, error, loading, reload } = useAsync(async () => {
    const res = await supabase.from('user_blocks')
      .select('blocked_id, profile:profiles!user_blocks_blocked_id_fkey(full_name, username)')
      .order('created_at', { ascending: false });
    return must(res) as unknown as { blocked_id: string; profile: { full_name: string; username: string } | null }[];
  }, []);
  if (loading && !data) return <Loading />;
  return (
    <View style={{ gap: 10 }}>
      <ErrorBox error={error ?? unblock.error} onRetry={reload} />
      {data?.length === 0 && <AppText color={theme.muted} style={{ textAlign: 'center', paddingVertical: 16 }}>{t('profile.noBlocked')}</AppText>}
      {data?.map((b) => (
        <View key={b.blocked_id} style={[styles.blockedRow, { backgroundColor: theme.surface2 }]}>
          <Avatar name={b.profile?.full_name ?? '?'} size={38} />
          <View style={{ flex: 1 }}>
            <AppText variant="label" numberOfLines={1}>{b.profile?.full_name ?? ''}</AppText>
            <AppText variant="small" color={theme.muted} numberOfLines={1}>@{b.profile?.username ?? ''}</AppText>
          </View>
          <Button
            variant="secondary" title={t('profile.unblock')} disabled={unblock.busy} style={{ minHeight: 38, paddingHorizontal: 12 }}
            onPress={async () => { if (await unblock.run(async () => { await rpc('unblock_user', { p_user_id: b.blocked_id }); return true; })) reload(); }}
          />
        </View>
      ))}
    </View>
  );
}

/** حذف الحساب (شرط App Store): شرح واضح لما سيحدث، ثم تأكيد */
function DeleteAccount({ onCancel, onDeleted }: { onCancel: () => void; onDeleted: () => Promise<void> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const del = useAction();
  const run = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    const ok = await del.run(async () => { await invokeFunction('delete-account'); return true; });
    if (ok) await onDeleted();
  };
  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={[styles.deleteIcon, { backgroundColor: theme.dangerSoft }]}>
          <Ionicons name="trash" size={28} color={theme.danger} />
        </View>
      </View>
      <AppText color={theme.foreground2}>{t('profile.deleteIntro')}</AppText>
      {(['deletePoint1', 'deletePoint2', 'deletePoint3'] as const).map((k) => (
        <View key={k} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Ionicons name="ellipse" size={7} color={theme.danger} style={{ marginTop: 8 }} />
          <AppText style={{ flex: 1 }}>{t(`profile.${k}`)}</AppText>
        </View>
      ))}
      <ErrorBox error={del.error} />
      <Button variant="danger" icon="trash-outline" title={t('profile.deleteConfirm')} loading={del.busy} onPress={run} />
      <Button variant="ghost" title={t('common.cancel')} onPress={onCancel} disabled={del.busy} />
    </View>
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
          {selected && <ThemeCheck />}
        </View>
        <AppText variant="small" color={selected ? theme.link : theme.foreground2} style={{ fontWeight: selected ? '800' : '600' }}>{label}</AppText>
      </Animated.View>
    </Pressable>
  );
}

/** علامة ✓ على المظهر المختار: تقفز عند الاختيار */
function ThemeCheck() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { pop.setValue(1); return; }
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [pop, reduced]);
  return (
    <Animated.View style={[styles.check, { backgroundColor: theme.primary, transform: [{ scale: pop }] }]}>
      <Ionicons name="checkmark" size={12} color="#ffffff" />
    </Animated.View>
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
  blockedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14 },
  deleteIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  footerLogo: { width: 40, height: 40, borderRadius: 11 },
});
