// نسيت كلمة المرور: البريد ← رمز يصل إليه + كلمة مرور جديدة ← دخول مباشر
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { createPasswordReset, sendResetCode } from '@/auth/recovery';
import { AuthShell } from '@/components/AuthShell';
import { CodeField, ResendButton } from '@/components/EmailCode';
import { AppText, Button, ErrorBox, Field, Notice } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { AppError } from '@/lib/api';
import { cleanEmail, EMAIL_CODE_RE, EMAIL_RE } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

type Reset = { email: string; finish: ReturnType<typeof createPasswordReset> };

export default function ForgotScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [reset, setReset] = useState<Reset | null>(null); // null = لم يُرسل الرمز بعد
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, run } = useAction();

  const address = cleanEmail(email);
  const canSend = EMAIL_RE.test(address);
  const canFinish = EMAIL_CODE_RE.test(code) && password.length >= 8 && password === confirm;

  const send = () => {
    if (!canSend || busy) return;
    void run(async () => {
      await sendResetCode(address);
      setCode('');
      setReset({ email: address, finish: createPasswordReset(address) });
    });
  };

  const finish = () => {
    if (!reset || !canFinish || busy) return;
    void run(async () => {
      await reset.finish(code, password);
      if ((await signIn(reset.email, password)) === 'invalid') throw new AppError('UNKNOWN');
    });
  };

  return (
    <AuthShell>
      <View style={{ gap: 2 }}>
        <AppText variant="heading">{t('forgot.title')}</AppText>
        <AppText variant="small" color={theme.muted}>{reset ? t('forgot.sent', { email: reset.email }) : t('forgot.intro')}</AppText>
      </View>
      {reset ? (
        <View style={{ gap: 16 }}>
          <CodeField value={code} onChange={setCode} />
          <Field icon="lock-closed-outline" label={t('changePassword.new')} value={password} onChangeText={setPassword} ltr secureTextEntry textContentType="newPassword" autoComplete="new-password" error={password && password.length < 8 ? t('signup.tooShort') : null} />
          <Field icon="shield-checkmark-outline" label={t('changePassword.confirm')} value={confirm} onChangeText={setConfirm} ltr secureTextEntry textContentType="newPassword" autoComplete="new-password" error={confirm && confirm !== password ? t('signup.mismatch') : null} onSubmitEditing={finish} />
          <ErrorBox error={error} />
          <Button variant="primary" icon="checkmark-circle-outline" title={t('forgot.submit')} onPress={finish} loading={busy} disabled={!canFinish} />
          <ResendButton onSend={() => sendResetCode(reset.email)} />
          <Pressable onPress={() => setReset(null)} disabled={busy} accessibilityRole="button" style={{ alignSelf: 'center', padding: 6 }}>
            <AppText variant="small" color={theme.muted}>{t('emailCode.otherEmail')}</AppText>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Field icon="mail-outline" label={t('signup.email')} value={email} onChangeText={setEmail} ltr keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send} />
          <ErrorBox error={error} />
          <Button variant="primary" icon="send-outline" title={t('emailCode.send')} onPress={send} loading={busy} disabled={!canSend} />
          <Notice>{t('forgot.noEmail')}</Notice>
        </View>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        <Link href="/login"><AppText variant="small" color={theme.link} style={{ fontWeight: '700' }}>{t('forgot.back')}</AppText></Link>
      </View>
    </AuthShell>
  );
}
