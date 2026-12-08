// القسم 4: ملفي + الإعدادات (02 §7)
// رأس زمردي (الصورة + الاسم + ثلاث إحصاءات زجاجية)، بطاقة توثيق ملوّنة حسب الحالة،
// ثم إعدادات بأسلوب قوائم iPhone (أيقونة ملوّنة + عنوان + عنصر تحكم)، كلها تظهر بالتتابع.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { FadeIn } from '@/components/FadeIn';
import { Screen } from '@/components/Screen';
import { AppText, Button, ErrorBox, LanguageButton, Notice, Num, Segmented, Sheet } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { rpc } from '@/lib/api';
import { enablePush, openSettingsForPush, pushState, turnOffPush, type PushState } from '@/services/push';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useCountUp } from '@/lib/motion';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/lib/theme';
import { isRTL } from '@/i18n';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/appearance';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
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

  return (
    <Screen title={t('profile.title')}>
      <FadeIn><ProfileHero /></FadeIn>
      <FadeIn delay={90}><VerificationCard /></FadeIn>

      <FadeIn delay={180} style={{ gap: 8 }}>
        <SectionTitle>{t('profile.settings')}</SectionTitle>
        <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingRow icon="globe-outline" color="#2563eb" label={t('profile.language')}>
            <LanguageButton />
          </SettingRow>
          <SettingRow icon="contrast-outline" color="#7c3aed" label={t('profile.appearance')} below={
            <Segmented<ThemePref>
              value={themePref}
              onChange={(p) => { setThemePrefState(p); setThemePref(p); }}
              options={[{ key: 'auto', label: t('profile.themeAuto') }, { key: 'light', label: t('profile.themeLight') }, { key: 'dark', label: t('profile.themeDark') }]}
            />
          } />
          <SettingRow
            icon="notifications-outline" color="#ea580c" label={t('profile.notifications')} last
            below={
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
            }
          >
            <Switch
              value={push === 'granted'}
              onValueChange={togglePush}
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
          <SettingRow icon="key-outline" color="#475569" label={t('profile.changePassword')} onPress={() => { setPasswordDone(false); setPasswordOpen(true); }} />
          <SettingRow icon="log-out-outline" color={theme.danger} label={t('profile.signOut')} labelColor={theme.danger} onPress={signOut} last />
        </View>
      </FadeIn>

      <FadeIn delay={340}>
        <Text style={{ color: theme.muted, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 8 }}>
          {t('app.name')} · {t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
        </Text>
      </FadeIn>

      <Sheet open={passwordOpen} onClose={() => setPasswordOpen(false)} title={t('profile.changePassword')}>
        <ChangePasswordForm onDone={() => { setPasswordOpen(false); setPasswordDone(true); }} />
      </Sheet>
    </Screen>
  );
}

/** الرأس الزمردي: الصورة بحلقة بيضاء وشارة التوثيق، الاسم، وثلاث إحصاءات */
function ProfileHero() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const trades = useCountUp(me.completed_trades);
  const rating = useCountUp(me.rating_count > 0 ? Number(me.rating_avg) : null);
  const letter = (me.full_name.trim()[0] ?? '?').toUpperCase();
  const colors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#076f49', '#04452f'] as const);

  return (
    <View style={styles.heroShadow}>
      <View style={styles.hero}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View>
            <View style={styles.avatarRing}>
              <LinearGradient colors={['#ffe07a', '#f2b526']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 36 }]} />
              <Text style={styles.avatarLetter}>{letter}</Text>
            </View>
            {me.status === 'verified' && (
              <View style={[styles.verifiedDot, { borderColor: colors[0] }]}>
                <Ionicons name="checkmark" size={13} color="#ffffff" />
              </View>
            )}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.name} numberOfLines={2}>{me.full_name}</Text>
            <Num style={{ color: '#ffffff', fontSize: 14, opacity: 0.95 }}>@{me.username}</Num>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Stat icon="star" label={t('profile.rating')}>
            {rating == null ? t('profile.newMember') : fmtNumber(rating, 1)}
          </Stat>
          <Stat icon="swap-horizontal" label={t('profile.trades')}>
            {fmtNumber(Math.round(trades ?? 0), 0)}
          </Stat>
          <Stat icon="calendar-outline" label={t('profile.memberSince')}>
            {fmtDate(me.created_at, i18n.language)}
          </Stat>
        </View>
      </View>
    </View>
  );
}

function Stat({ icon, label, children }: { icon: keyof typeof Ionicons.glyphMap; label: string; children: ReactNode }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color="#ffe07a" />
      <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '800', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{children}</Text>
      <Text style={{ color: '#ffffff', fontSize: 11, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </View>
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

/** سطر إعدادات: أيقونة في مربع ملوّن + عنوان + عنصر تحكم أو سهم، ومحتوى اختياري تحته */
function SettingRow({ icon, color, label, labelColor, children, below, onPress, last }: {
  icon: keyof typeof Ionicons.glyphMap; color: string; label: string; labelColor?: string;
  children?: ReactNode; below?: ReactNode; onPress?: () => void; last?: boolean;
}) {
  const theme = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
        <View style={[styles.rowIcon, { backgroundColor: color }]}>
          <Ionicons name={icon} size={18} color="#ffffff" />
        </View>
        <AppText variant="label" color={labelColor} style={{ flex: 1 }}>{label}</AppText>
        {children}
        {onPress && !children && (
          <Ionicons name="chevron-forward" size={18} color={theme.muted} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
        )}
      </View>
      {below ? <View style={{ gap: 8, paddingTop: 10, paddingStart: 44 }}>{below}</View> : null}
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

const styles = StyleSheet.create({
  heroShadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 7 },
  hero: { borderRadius: radius.xl, padding: 18, overflow: 'hidden' },
  avatarRing: {
    width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)',
  },
  avatarLetter: { color: '#0a5c3e', fontSize: 30, fontWeight: '800' },
  verifiedDot: {
    position: 'absolute', bottom: -2, end: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: '#02679f',
    alignItems: 'center', justifyContent: 'center', borderWidth: 2.5,
  },
  name: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  stat: {
    flex: 1, alignItems: 'center', gap: 3, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  verify: { borderRadius: radius.lg, padding: 14, gap: 12, borderWidth: 1 },
  verifyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { paddingHorizontal: 14, paddingVertical: 10 },
  rowIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
