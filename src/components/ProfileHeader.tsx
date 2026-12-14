// رأس الملف الشخصي الزمردي (ملفي + الملف العام): الصورة بحلقة بيضاء وشارة التوثيق،
// الاسم و@اسم المستخدم، نجوم التقييم، وثلاث إحصاءات زجاجية تعدّ تصاعدياً.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Avatar, Num } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useCountUp, useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';
import { isRTL } from '@/i18n';
import type { Profile } from '@/lib/types';

type P = Pick<Profile, 'full_name' | 'username' | 'status' | 'rating_avg' | 'rating_count' | 'completed_trades' | 'created_at'> & { username_is_auto?: boolean };

/** variant: "me" = صورة ذهبية بحرف أخضر، "other" = الصورة الرمزية العادية */
export function ProfileHeader({ profile, variant = 'other' }: { profile: P; variant?: 'me' | 'other' }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const trades = useCountUp(profile.completed_trades);
  const rated = profile.rating_count > 0;
  const rating = useCountUp(rated ? Number(profile.rating_avg) : null);
  const letter = (profile.full_name.trim()[0] ?? '?').toUpperCase();
  const verified = profile.status === 'verified';

  return (
    <View>
      <View style={[styles.hero, { backgroundColor: theme.hero }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View>
            <View style={[styles.ring, { backgroundColor: theme.white }]}>
              {variant === 'me' ? (
                <View style={[styles.goldAvatar, { backgroundColor: theme.gold }]}>
                  <Text style={{ color: theme.onGold, fontSize: 30, fontWeight: '700' }}>{letter}</Text>
                </View>
              ) : <Avatar name={profile.full_name} size={66} />}
            </View>
            {verified && <VerifiedDot label={t('userStatus.verified')} />}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.name, { color: theme.heroFg, writingDirection: isRTL() ? 'rtl' : 'ltr' }]} numberOfLines={2}>{profile.full_name}</Text>
            {/* داخل صف: يلتصق ببداية الواجهة (يمين العربية) تحت الاسم، مع بقائه من اليسار لليمين */}
            {!profile.username_is_auto && (
              <View style={{ flexDirection: 'row' }}>
                <Num style={{ color: theme.heroFg2, fontSize: 14 }}>@{profile.username}</Num>
              </View>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 2 }}>
              {verified && (
                <View style={[styles.pill, { backgroundColor: theme.heroTile }]}>
                  <Ionicons name="shield-checkmark" size={13} color={theme.gold} />
                  <Text style={[styles.pillText, { color: theme.heroFg }]}>{t('userStatus.verified')}</Text>
                </View>
              )}
              {rated && <StarRow avg={Number(profile.rating_avg)} />}
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Stat icon="star" label={t('profile.rating')}>
            {rating == null ? t('profile.newMember') : (
              // رقمان منفصلان: "4.5 (3)" في نص واحد تنقلب أقواسه في العربية
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, direction: 'ltr' }}>
                <Num style={[styles.statValue, { color: theme.heroFg }]}>{fmtNumber(rating, 1)}</Num>
                <Num style={[styles.statValue, { color: theme.heroFg, fontSize: 12, fontWeight: '600' }]}>({fmtNumber(profile.rating_count, 0)})</Num>
              </View>
            )}
          </Stat>
          <Stat icon="swap-horizontal" label={t('profile.trades')}>{fmtNumber(Math.round(trades ?? 0), 0)}</Stat>
          <Stat icon="calendar-outline" label={t('profile.memberSince')}>{fmtDate(profile.created_at, i18n.language)}</Stat>
        </View>
      </View>
    </View>
  );
}

/** شارة التوثيق على الصورة: تقفز مرة بعد ظهور الرأس */
function VerifiedDot({ label }: { label: string }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) { pop.setValue(1); return; }
    const anim = Animated.sequence([Animated.delay(350), Animated.spring(pop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true })]);
    anim.start();
    return () => anim.stop();
  }, [pop, reduced]);
  return (
    <Animated.View style={[styles.verifiedDot, { backgroundColor: theme.white, borderColor: theme.hero, transform: [{ scale: pop }] }]} accessibilityLabel={label}>
      <Ionicons name="checkmark" size={13} color={theme.green} />
    </Animated.View>
  );
}

/**
 * خمس نجوم ذهبية (كاملة/نصف/فارغة) حسب المتوسط. تمتلئ من بداية الواجهة:
 * من اليمين في العربية (الصف يتبع الاتجاه، ونصف النجمة يُعكس ليكون نصفها الأيمن هو الممتلئ).
 */
function StarRow({ avg }: { avg: number }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${avg.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const half = avg < i - 0.25 && avg >= i - 0.75;
        return (
          <Ionicons
            key={i}
            name={avg >= i - 0.25 ? 'star' : half ? 'star-half' : 'star-outline'}
            size={14} color={theme.gold}
            style={half && isRTL() ? { transform: [{ scaleX: -1 }] } : undefined}
          />
        );
      })}
    </View>
  );
}

function Stat({ icon, label, children }: { icon: keyof typeof Ionicons.glyphMap; label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.heroTile }]}>
      <Ionicons name={icon} size={16} color={theme.gold} />
      {typeof children === 'string'
        ? <Text style={[styles.statValue, { color: theme.heroFg, writingDirection: isRTL() ? 'rtl' : 'ltr' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{children}</Text>
        : children}
      <Text style={{ color: theme.heroFg2, fontSize: 11, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  statValue: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  hero: { borderRadius: radius.xl, padding: 18, overflow: 'hidden' },
  ring: { padding: 3, borderRadius: 40 },
  goldAvatar: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  verifiedDot: {
    position: 'absolute', bottom: -2, end: -2, width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2.5,
  },
  name: { fontSize: 22, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  pillText: { fontSize: 12, fontWeight: '700' },
  stat: {
    flex: 1, alignItems: 'center', gap: 3, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.sm,
  },
});
