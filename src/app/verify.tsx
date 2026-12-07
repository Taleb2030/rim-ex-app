// شاشة التوثيق (02 §7): رقم واتساب + 1 إلى 3 صور للجواز.
// الصور تُرفع إلى passports/{user_id}/ ثم submit_verification. لا يمكن حذفها بعد الرفع.
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Redirect, Stack, router } from 'expo-router';
import { Image } from 'expo-image';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useAuth, useMe } from '@/auth/AuthProvider';
import { AppText, Button, Card, ErrorBox, Field, Notice, Num, Segmented } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { AppError, rpc, uploadFile } from '@/lib/api';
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
  const [stage, setStage] = useState<'idle' | 'uploading'>('idle');
  const [pickError, setPickError] = useState<AppError | null>(null);
  const { busy, error, run } = useAction();

  if (me.status !== 'unverified' && me.status !== 'rejected') return <Redirect href="/profile" />;

  const prefix = code === 'other' ? otherCode.replace(/[^+0-9]/g, '') : code;
  const digits = number.replace(/[^0-9]/g, '');
  const whatsapp = `${prefix.startsWith('+') ? prefix : `+${prefix}`}${digits}`;
  const numberOk = /^\+[1-9][0-9]{7,14}$/.test(whatsapp);
  const canSubmit = numberOk && photos.length >= 1 && photos.length <= 3;

  const add = async (source: 'camera' | 'gallery') => {
    setPickError(null);
    try {
      const assets = await pickImages(source, true);
      setPhotos((ps) => [...ps, ...assets.map((asset) => ({ id: Crypto.randomUUID(), asset }))].slice(0, 3));
    } catch (e) {
      setPickError(e instanceof AppError ? e : new AppError('UNKNOWN'));
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    const ok = await run(async () => {
      setStage('uploading');
      const paths: string[] = [];
      for (const p of photos) {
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
    setStage('idle');
    if (ok) router.back();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: t('verify.title') }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Card style={{ gap: 12 }}>
          <AppText variant="heading">{t('verify.whatsapp')}</AppText>
          <Segmented<Code> value={code} onChange={setCode} options={[{ key: '+7', label: t('verify.russia') }, { key: '+222', label: t('verify.mauritania') }, { key: 'other', label: t('verify.other') }]} />
          {code === 'other' && <Field label={t('verify.otherCode')} value={otherCode} onChangeText={setOtherCode} ltr keyboardType="phone-pad" placeholder="+33" />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' }}>
            <View style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: theme.surface2 }}>
              <Num style={{ color: theme.foreground, fontSize: 16, fontWeight: '700' }}>{prefix || '+'}</Num>
            </View>
            <TextInput
              value={number}
              onChangeText={setNumber}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              placeholder={t('verify.number')}
              placeholderTextColor={theme.muted}
              style={{ flex: 1, minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: number && !numberOk ? theme.danger : theme.border, backgroundColor: theme.surface, color: theme.foreground, paddingHorizontal: 14, fontSize: 17, textAlign: 'left', writingDirection: 'ltr' }}
            />
          </View>
          {digits ? <Num style={{ color: theme.muted, fontSize: 12 }}>{whatsapp}</Num> : null}
          {number && !numberOk ? <AppText variant="small" color={theme.danger}>{t('verify.invalidNumber')}</AppText> : null}
        </Card>

        <Card style={{ gap: 12 }}>
          <AppText variant="heading">{t('verify.photos')}</AppText>
          <AppText variant="small" color={theme.muted}>{t('verify.photosHint')}</AppText>
          {photos.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {photos.map((p) => (
                <View key={p.id} style={{ flex: 1, maxWidth: '33%', aspectRatio: 3 / 4, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: theme.surface2 }}>
                  <Image source={{ uri: p.asset.uri }} style={{ flex: 1 }} contentFit="cover" />
                  {stage === 'idle' && (
                    <Pressable
                      onPress={() => setPhotos((ps) => ps.filter((x) => x.id !== p.id))}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.remove')}
                      hitSlop={6}
                      style={{ position: 'absolute', top: 6, end: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Ionicons name="close" size={16} color="#fff" />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}
          {photos.length < 3 && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button icon="camera-outline" title={t('verify.camera')} onPress={() => add('camera')} style={{ flex: 1 }} />
              <Button icon="images-outline" title={t('verify.gallery')} onPress={() => add('gallery')} style={{ flex: 1 }} />
            </View>
          )}
          <ErrorBox error={pickError} />
          {pickError?.code === 'CAMERA_DENIED' && <Button variant="ghost" icon="settings-outline" title={t('common.openSettings')} onPress={openSettings} />}
        </Card>

        <Notice tone="warning">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Ionicons name="lock-closed" size={15} color={theme.warning} style={{ marginTop: 2 }} />
            <AppText variant="small" color={theme.warning} style={{ flex: 1 }}>{t('verify.notice')}</AppText>
          </View>
        </Notice>
        <ErrorBox error={error} />
        <Button variant="primary" icon="paper-plane-outline" title={stage === 'uploading' ? t('verify.uploading') : t('verify.submit')} loading={busy} disabled={!canSubmit} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
