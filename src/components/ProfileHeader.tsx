// رأس الملف الشخصي الزمردي (ملفي + الملف العام): الصورة بحلقة بيضاء وشارة التوثيق،
// الاسم و@اسم المستخدم، نجوم التقييم، وثلاث إحصاءات زجاجية تعدّ تصاعدياً.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Avatar, Num } from '@/components/ui';
import { fmtDate, fmtNumber } from '@/lib/format';
import { useCountUp, useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';
import { isRTL } from '@/i18n';
import type { Profile } from '@/lib/types';

type P = Pick<Profile, 'full_name' | 'username' | 'status' | 'rating_avg' | 'rating_count' | 'completed_trades' | 'created_at'>;

/** variant: "me" = صورة ذهبية بحرف أخضر، "other" = تدرّج لوني خاص بالشخص */
export function ProfileHeader({ profile, variant = 'other' }: { profile: P; variant?: 'me' | 'other' }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const trades = useCountUp(profile.completed_trades);
  const rated = profile.rating_count > 0;
  const rating = useCountUp(rated ? Number(profile.rating_avg) : null);
  const colors = theme.hero;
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
            {verified && <VerifiedDot border={colors[0]} label={t('userStatus.verified')} />}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.name, { writingDirection: isRTL() ? 'rtl' : 'ltr' }]} numberOfLines={2}>{profile.full_name}</Text>
            {/* داخل صف: يلتصق ببداية الواجهة (يمين العربية) تحت الاسم، مع بقائه من اليسار لليمين */}
            <View style={{ flexDirection: 'row' }}>
              <Num style={{ color: '#ffffff', fontSize: 14 }}>@{profile.username}</Num>
            </View>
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
            {rating == null ? t('profile.newMember') : (
              // رقمان منفصلان: "4.5 (3)" في نص واحد تنقلب أقواسه في العربية
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, direction: 'ltr' }}>
                <Num style={styles.statValue}>{fmtNumber(rating, 1)}</Num>
                <Num style={[styles.statValue, { fontSize: 12, fontWeight: '600' }]}>({fmtNumber(profile.rating_count, 0)})</Num>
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
function VerifiedDot({ border, label }: { border: string; label: string }) {
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) { pop.setValue(1); return; }
    const anim = Animated.sequence([Animated.delay(350), Animated.spring(pop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true })]);
    anim.start();
    return () => anim.stop();
  }, [pop, reduced]);
  return (
    <Animated.View style={[styles.verifiedDot, { borderColor: border, transform: [{ scale: pop }] }]} accessibilityLabel={label}>
      <Ionicons name="checkmark" size={13} color="#ffffff" />
    </Animated.View>
  );
}

/**
 * خمس نجوم ذهبية (كاملة/نصف/فارغة) حسب المتوسط. تمتلئ من بداية الواجهة:
 * من اليمين في العربية (الصف يتبع الاتجاه، ونصف النجمة يُعكس ليكون نصفها الأيمن هو الممتلئ).
 */
function StarRow({ avg }: { avg: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${avg.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const half = avg < i - 0.25 && avg >= i - 0.75;
        return (
          <Ionicons
            key={i}
            name={avg >= i - 0.25 ? 'star' : half ? 'star-half' : 'star-outline'}
            size={14} color="#ffe07a"
            style={half && isRTL() ? { transform: [{ scaleX: -1 }] } : undefined}
          />
        );
      })}
    </View>
  );
}

function Stat({ icon, label, children }: { icon: keyof typeof Ionicons.glyphMap; label: string; children: ReactNode }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color="#ffe07a" />
      {typeof children === 'string'
        ? <Text style={[styles.statValue, { writingDirection: isRTL() ? 'rtl' : 'ltr' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{children}</Text>
        : children}
      <Text style={{ color: '#ffffff', fontSize: 11, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  statValue: { color: '#ffffff', fontSize: 15, fontWeight: '800', textAlign: 'center' },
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
