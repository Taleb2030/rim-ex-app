// رأس الملف الشخصي الزمردي (ملفي + الملف العام): الصورة بحلقة بيضاء وشارة التوثيق،
// الاسم و@اسم المستخدم، نجوم التقييم، وثلاث إحصاءات زجاجية تعدّ تصاعدياً.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Avatar, Num } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useCountUp } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';
import type { Profile } from '@/lib/types';

type P = Pick<Profile, 'full_name' | 'username' | 'status' | 'rating_avg' | 'rating_count' | 'completed_trades' | 'created_at'>;

/** variant: "me" = صورة ذهبية بحرف أخضر، "other" = تدرّج لوني خاص بالشخص */
export function ProfileHeader({ profile, variant = 'other' }: { profile: P; variant?: 'me' | 'other' }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const trades = useCountUp(profile.completed_trades);
  const rated = profile.rating_count > 0;
  const rating = useCountUp(rated ? Number(profile.rating_avg) : null);
  const colors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#076f49', '#04452f'] as const);
  const letter = (profile.full_name.trim()[0] ?? '?').toUpperCase();
  const verified = profile.status === 'verified';

  return (
    <View style={styles.shadow}>
      <View style={styles.hero}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View>
            <View style={styles.ring}>
              {variant === 'me' ? (
                <View style={styles.goldAvatar}>
                  <LinearGradient colors={['#ffe07a', '#f2b526']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 33 }]} />
                  <Text style={{ color: '#0a5c3e', fontSize: 30, fontWeight: '800' }}>{letter}</Text>
                </View>
              ) : <Avatar name={profile.full_name} size={66} />}
            </View>
            {verified && (
              <View style={[styles.verifiedDot, { borderColor: colors[0] }]} accessibilityLabel={t('userStatus.verified')}>
                <Ionicons name="checkmark" size={13} color="#ffffff" />
              </View>
            )}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name} numberOfLines={2}>{profile.full_name}</Text>
            <Num style={{ color: '#ffffff', fontSize: 14 }}>@{profile.username}</Num>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 2 }}>
              {verified && (
                <View style={styles.pill}>
                  <Ionicons name="shield-checkmark" size={13} color="#ffe07a" />
                  <Text style={styles.pillText}>{t('userStatus.verified')}</Text>
                </View>
              )}
              {rated && <StarRow avg={Number(profile.rating_avg)} />}
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Stat icon="star" label={t('profile.rating')}>
            {rating == null ? t('profile.newMember') : `${fmtNumber(rating, 1)} (${fmtNumber(profile.rating_count, 0)})`}
          </Stat>
          <Stat icon="swap-horizontal" label={t('profile.trades')}>{fmtNumber(Math.round(trades ?? 0), 0)}</Stat>
          <Stat icon="calendar-outline" label={t('profile.memberSince')}>{fmtDate(profile.created_at, i18n.language)}</Stat>
        </View>
      </View>
    </View>
  );
}

/** خمس نجوم ذهبية (كاملة/نصف/فارغة) حسب المتوسط */
function StarRow({ avg }: { avg: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1, direction: 'ltr' }} accessibilityLabel={`${avg.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={avg >= i - 0.25 ? 'star' : avg >= i - 0.75 ? 'star-half' : 'star-outline'} size={14} color="#ffe07a" />
      ))}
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

const styles = StyleSheet.create({
  shadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 7 },
  hero: { borderRadius: radius.xl, padding: 18, overflow: 'hidden' },
  ring: { padding: 3, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.9)' },
  goldAvatar: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  verifiedDot: {
    position: 'absolute', bottom: -2, end: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: '#02679f',
    alignItems: 'center', justifyContent: 'center', borderWidth: 2.5,
  },
  name: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  pillText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  stat: {
    flex: 1, alignItems: 'center', gap: 3, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
});
