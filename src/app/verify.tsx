// شاشة التوثيق (02 §7): رقم واتساب + 1 إلى 3 صور للجواز.
// الصور تُرفع إلى passports/{user_id}/ ثم submit_verification. لا يمكن حذفها بعد الرفع.
// التصميم: رأس زمردي بدرع ينبض وفوائد التوثيق، شريط خطوات يتقدّم، اختيار الدولة بالأعلام،
// ثلاث خانات للصور (الأولى صفحة البيانات)، وعدّاد أثناء الرفع.
import { useEffect, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, Stack, router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { FadeIn } from '@/components/FadeIn';
import { FormScroll } from '@/components/FormScroll';
import { AppText, Button, ErrorBox, Field, Num } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { AppError, rpc, uploadFile } from '@/lib/api';
import { useReducedMotion } from '@/lib/motion';
import { radius, useTheme } from '@/lib/theme';
import { MAX_IMAGE_BYTES, compressImage, openSettings, pickImages, readFile } from '@/services/media';

type Photo = { id: string; asset: ImagePickerAsset };
type Code = '+7' | '+222' | 'other';

export default function VerifyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMe();
  const { refreshProfile } = useAuth();
  const [code, setCode] = useState<Code>('+7');
  const [otherCode, setOtherCode] = useState('+');
  const [number, setNumber] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState<number | null>(null); // رقم الصورة الجاري رفعها
  const [pickError, setPickError] = useState<AppError | null>(null);
  const { busy, error, run } = useAction();

  if (me.status !== 'unverified' && me.status !== 'rejected') return <Redirect href="/profile" />;

  const prefix = code === 'other' ? otherCode.replace(/[^+0-9]/g, '') : code;
  const digits = number.replace(/[^0-9]/g, '');
  const whatsapp = `${prefix.startsWith('+') ? prefix : `+${prefix}`}${digits}`;
  const numberOk = /^\+[1-9][0-9]{7,14}$/.test(whatsapp);
  const photosOk = photos.length >= 1 && photos.length <= 3;
  const canSubmit = numberOk && photosOk;

  const add = async (source: 'camera' | 'gallery') => {
    setPickError(null);
    try {
      const assets = await pickImages(source, true);
      if (assets.length) Haptics.selectionAsync().catch(() => undefined);
      setPhotos((ps) => [...ps, ...assets.map((asset) => ({ id: Crypto.randomUUID(), asset }))].slice(0, 3));
    } catch (e) {
      setPickError(e instanceof AppError ? e : new AppError('UNKNOWN'));
    }
  };

  // الضغط على خانة فارغة: كاميرا أو معرض
  const choose = () => {
    Alert.alert(t('verify.photos'), undefined, [
      { text: t('verify.camera'), onPress: () => add('camera') },
      { text: t('verify.gallery'), onPress: () => add('gallery') },
      { text: t('common.back'), style: 'cancel' },
    ]);
  };

  const submit = async () => {
    if (!canSubmit) return;
    const ok = await run(async () => {
      const paths: string[] = [];
      for (const [i, p] of photos.entries()) {
        setUploading(i + 1);
        // جودة أعلى من صور المحادثة: يجب أن تُقرأ بيانات الجواز
        const img = await compressImage(p.asset, 2400, 0.9);
        if (img.size > MAX_IMAGE_BYTES) throw new AppError('IMAGE_TOO_LARGE');
        const path = `${me.id}/${p.id}.${img.ext}`;
        await uploadFile('passports', path, await readFile(img.uri), img.type);
        paths.push(path);
      }
      await rpc('submit_verification', { p_whatsapp: whatsapp, p_passport_paths: paths });
      await refreshProfile();
      return true;
    });
    setUploading(null);
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      router.back();
    }
  };

  const countries: { key: Code; flag: string; label: string }[] = [
    { key: '+7', flag: '🇷🇺', label: t('verify.russia') },
    { key: '+222', flag: '🇲🇷', label: t('verify.mauritania') },
    { key: 'other', flag: '🌍', label: t('verify.other') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: t('verify.title') }} />
      <FormScroll contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <FadeIn><Hero /></FadeIn>

        <FadeIn delay={80}>
          <Steps done={[numberOk, photosOk, false]} labels={[t('verify.stepNumber'), t('verify.stepPhotos'), t('verify.stepSend')]} />
        </FadeIn>

        {/* ١. رقم واتساب */}
        <FadeIn delay={150} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle icon="logo-whatsapp" color="#16a34a" done={numberOk}>{t('verify.whatsapp')}</SectionTitle>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {countries.map((c) => {
              const on = code === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => { Haptics.selectionAsync().catch(() => undefined); setCode(c.key); }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.country, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primarySoft : theme.surface, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                >
                  <Text style={{ fontSize: 24 }}>{c.flag}</Text>
                  <Text style={{ color: on ? theme.link : theme.foreground2, fontSize: 12, fontWeight: on ? '800' : '600', textAlign: 'center' }} numberOfLines={2}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {code === 'other' && <Field label={t('verify.otherCode')} value={otherCode} onChangeText={setOtherCode} ltr keyboardType="phone-pad" placeholder="+33" />}
          {/* رقم الهاتف يُكتب دائماً من اليسار. لون الحد يتغيّر للخطأ فقط (لا ظل/خلفية عند التركيز: يغلق لوحة المفاتيح على iPhone) */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' }}>
            <View style={[styles.prefix, { backgroundColor: theme.primarySoft }]}>
              <Num style={{ color: theme.link, fontSize: 17, fontWeight: '800' }}>{prefix || '+'}</Num>
            </View>
            <TextInput
              value={number}
              onChangeText={setNumber}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              placeholder={t('verify.number')}
              placeholderTextColor={theme.muted}
              style={[styles.phone, { borderColor: number && !numberOk ? theme.danger : numberOk ? theme.success : theme.border, backgroundColor: theme.surface2, color: theme.foreground }]}
            />
          </View>
          {number && !numberOk ? <AppText variant="small" color={theme.danger}>{t('verify.invalidNumber')}</AppText>
            : numberOk ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="logo-whatsapp" size={15} color={theme.success} />
                <Num style={{ color: theme.success, fontSize: 13, fontWeight: '700' }}>{whatsapp}</Num>
              </View>
            ) : null}
        </FadeIn>

        {/* ٢. صور الجواز */}
        <FadeIn delay={220} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle icon="id-card-outline" color="#2563eb" done={photosOk}>{t('verify.photos')}</SectionTitle>
          <AppText variant="small" color={theme.muted}>{t('verify.photosHint')}</AppText>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[0, 1, 2].map((i) => {
              const p = photos[i];
              if (p) {
                return (
                  <View key={p.id} style={[styles.slot, { borderColor: theme.primary, backgroundColor: theme.surface2 }]}>
                    <Image source={{ uri: p.asset.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    <View style={[styles.slotNum, { backgroundColor: theme.primary }]}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{i + 1}</Text></View>
                    {uploading === null && (
                      <Pressable
                        onPress={() => setPhotos((ps) => ps.filter((x) => x.id !== p.id))}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.remove')}
                        hitSlop={6}
                        style={styles.remove}
                      >
                        <Ionicons name="close" size={15} color="#fff" />
                      </Pressable>
                    )}
                    {uploading !== null && uploading > i && (
                      <View style={styles.uploaded}><Ionicons name="checkmark-circle" size={28} color="#ffffff" /></View>
                    )}
                  </View>
                );
              }
              const next = i === photos.length;
              return (
                <Pressable
                  key={`empty-${i}`}
                  onPress={choose}
                  disabled={!next || uploading !== null}
                  accessibilityRole="button"
                  accessibilityLabel={t('verify.gallery')}
                  style={({ pressed }) => [
                    styles.slot,
                    styles.slotEmpty,
                    { borderColor: next ? theme.primary : theme.border, backgroundColor: next ? theme.primarySoft : theme.surface2, opacity: next ? 1 : 0.55, transform: [{ scale: pressed ? 0.97 : 1 }] },
                  ]}
                >
                  <Ionicons name={i === 0 ? 'id-card-outline' : 'add'} size={26} color={next ? theme.link : theme.muted} />
                  <Text style={{ color: next ? theme.link : theme.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' }} numberOfLines={2}>
                    {i === 0 ? t('verify.slotRequired') : t('verify.slotOptional')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {photos.length < 3 && uploading === null && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button icon="camera-outline" title={t('verify.camera')} onPress={() => add('camera')} style={{ flex: 1 }} />
              <Button icon="images-outline" title={t('verify.gallery')} onPress={() => add('gallery')} style={{ flex: 1 }} />
            </View>
          )}
          <ErrorBox error={pickError} />
          {pickError?.code === 'CAMERA_DENIED' && <Button variant="ghost" icon="settings-outline" title={t('common.openSettings')} onPress={openSettings} />}
        </FadeIn>

        <FadeIn delay={290}>
          <View style={[styles.privacy, { backgroundColor: theme.warningSoft, borderColor: theme.warning + '40' }]}>
            <View style={[styles.privacyIcon, { backgroundColor: theme.warning }]}><Ionicons name="lock-closed" size={16} color="#fff" /></View>
            <AppText variant="small" color={theme.foreground2} style={{ flex: 1 }}>{t('verify.notice')}</AppText>
          </View>
        </FadeIn>

        <ErrorBox error={error} />
        <FadeIn delay={340}>
          <Button
            variant="primary"
            icon="paper-plane-outline"
            title={uploading !== null ? t('verify.uploadingN', { n: uploading, total: photos.length }) : t('verify.submit')}
            loading={busy}
            disabled={!canSubmit}
            onPress={submit}
            style={{ minHeight: 54 }}
          />
        </FadeIn>
      </FormScroll>
    </View>
  );
}

/** الرأس الزمردي: درع ذهبي بهالة نابضة + العنوان + فوائد التوثيق */
function Hero() {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const anim = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.out(Easing.cubic), useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [pulse, reduced]);
  const colors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#076f49', '#04452f'] as const);
  const benefits = [
    { icon: 'pricetags-outline' as const, text: t('verify.benefitOffers') },
    { icon: 'swap-horizontal' as const, text: t('verify.benefitTrades') },
    { icon: 'checkmark-circle-outline' as const, text: t('verify.benefitBadge') },
  ];
  return (
    <View style={styles.heroShadow}>
      <View style={styles.hero}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View
              style={{
                position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#ffe07a',
                opacity: pulse.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.8, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
              }}
            />
            <View style={styles.shield}>
              <LinearGradient colors={['#ffe07a', '#f2b526']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 32 }]} />
              <Ionicons name="shield-checkmark" size={32} color="#0a5c3e" />
            </View>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#ffffff', fontSize: 21, fontWeight: '800' }}>{t('verify.heroTitle')}</Text>
            <Text style={{ color: '#ffffff', fontSize: 13, lineHeight: 19 }}>{t('verify.heroText')}</Text>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          {benefits.map((b) => (
            <View key={b.text} style={styles.benefit}>
              <Ionicons name={b.icon} size={17} color="#ffe07a" />
              <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '600', flex: 1 }}>{b.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** شريط الخطوات: دائرة لكل خطوة تصبح ✓ عند اكتمالها، والخط بينها يتلوّن */
function Steps({ done, labels }: { done: boolean[]; labels: string[] }) {
  const theme = useTheme();
  const current = done.findIndex((d) => !d);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 6 }}>
      {labels.map((label, i) => {
        const ok = done[i];
        const active = i === current;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i === 0 ? 'transparent' : done[i - 1] ? theme.primary : theme.border }} />
              <View style={[styles.stepDot, { backgroundColor: ok ? theme.primary : active ? theme.primarySoft : theme.surface2, borderColor: ok || active ? theme.primary : theme.border }]}>
                {ok ? <Ionicons name="checkmark" size={16} color="#fff" /> : <Text style={{ color: active ? theme.link : theme.muted, fontWeight: '800', fontSize: 13 }}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i === labels.length - 1 ? 'transparent' : ok ? theme.primary : theme.border }} />
            </View>
            <Text style={{ color: ok || active ? theme.foreground : theme.muted, fontSize: 12, fontWeight: ok || active ? '700' : '500' }} numberOfLines={1}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function SectionTitle({ icon, color, done, children }: { icon: keyof typeof Ionicons.glyphMap; color: string; done: boolean; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={[styles.sectionIcon, { backgroundColor: color }]}><Ionicons name={icon} size={18} color="#fff" /></View>
      <AppText variant="heading" style={{ flex: 1, fontSize: 17 }}>{children}</AppText>
      {done && <Ionicons name="checkmark-circle" size={22} color={theme.success} />}
    </View>
  );
}

const styles = StyleSheet.create({
  heroShadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 7 },
  hero: { borderRadius: radius.xl, padding: 18, gap: 16, overflow: 'hidden' },
  shield: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.1)' },
  stepDot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 12,
    shadowColor: '#0e231b', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  sectionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  country: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: 1.5 },
  prefix: { minHeight: 54, minWidth: 64, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: radius.md },
  phone: { flex: 1, minHeight: 54, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 18, fontWeight: '700', textAlign: 'left', writingDirection: 'ltr' },
  slot: { flex: 1, aspectRatio: 3 / 4, borderRadius: radius.md, borderWidth: 2, overflow: 'hidden' },
  slotEmpty: { borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 },
  slotNum: { position: 'absolute', top: 6, start: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 6, end: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center' },
  uploaded: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: 'rgba(7,120,79,0.55)', alignItems: 'center', justifyContent: 'center' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1 },
  privacyIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
