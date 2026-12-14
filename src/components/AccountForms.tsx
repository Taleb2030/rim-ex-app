// نماذج الحساب في الملف الشخصي: البريد (برمز تأكيد) واسم المستخدم (مرة واحدة)
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { CodeField, ResendButton } from '@/components/EmailCode';
import { AppText, Button, ErrorBox, Field } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { authError, rpc } from '@/lib/api';
import { cleanEmail, EMAIL_CODE_RE, EMAIL_RE, supabase, USERNAME_RE } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

async function requestEmailCode(email: string) {
  const { error } = await supabase.auth.updateUser({ email });
  if (error) throw authError(error);
}

export function EmailForm({ current, onDone }: { current: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { refreshProfile } = useAuth();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  const address = cleanEmail(email);
  const canSend = EMAIL_RE.test(address) && address !== current;
  const codeOk = EMAIL_CODE_RE.test(code);

  const send = () => {
    if (!canSend || busy) return;
    void run(async () => { await requestEmailCode(address); setCode(''); setSentTo(address); });
  };
  const verify = async () => {
    if (!sentTo || !codeOk || busy) return;
    const ok = await run(async () => {
      const { error: e } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: 'email_change' });
      if (e) throw authError(e);
      await refreshProfile();
      return true;
    });
    if (ok) onDone();
  };

  if (sentTo) {
    return (
      <View style={{ gap: 14 }}>
        <AppText color={theme.foreground2}>{t('emailForm.sent', { email: sentTo })}</AppText>
        <CodeField value={code} onChange={setCode} onSubmit={verify} />
        <ErrorBox error={error} />
        <Button variant="primary" title={t('emailForm.confirm')} loading={busy} disabled={!codeOk} onPress={verify} />
        <ResendButton onSend={() => requestEmailCode(sentTo)} />
        <Button variant="ghost" title={t('emailCode.otherEmail')} disabled={busy} onPress={() => setSentTo(null)} />
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <AppText color={theme.foreground2}>{t('emailForm.intro')}</AppText>
      <Field icon="mail-outline" label={t(current ? 'emailForm.new' : 'signup.email')} value={email} onChangeText={setEmail} ltr keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" onSubmitEditing={send} />
      <ErrorBox error={error} />
      <Button variant="primary" title={t('emailCode.send')} loading={busy} disabled={!canSend} onPress={send} />
    </View>
  );
}

export function UsernameForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { refreshProfile } = useAuth();
  const [username, setUsername] = useState('');
  // نتيجة الفحص مربوطة بالاسم الذي فُحص، فلا تظهر نتيجة قديمة لاسم تغيّر
  const [check, setCheck] = useState<{ username: string; ok: boolean } | null>(null);
  const { busy, error, run } = useAction();
  const valid = USERNAME_RE.test(username);
  const available = check?.username === username ? check.ok : null;
  useEffect(() => {
    if (!valid) return;
    const timer = setTimeout(async () => {
      const { data, error: e } = await supabase.rpc('is_username_available', { p_username: username });
      if (!e) setCheck({ username, ok: data === true });
    }, 400);
    return () => clearTimeout(timer);
  }, [username, valid]);
  const canSave = valid && available !== false;

  const save = async () => {
    if (!canSave || busy) return;
    const ok = await run(async () => {
      await rpc('set_username', { p_username: username });
      await refreshProfile();
      return true;
    });
    if (ok) onDone();
  };

  return (
    <View style={{ gap: 14 }}>
      <AppText color={theme.foreground2}>{t('usernameForm.intro')}</AppText>
      <Field
        icon="at-outline" label={t('profile.username')} value={username} onChangeText={(v) => setUsername(v.toLowerCase().trim())} ltr autoCapitalize="none" autoCorrect={false} maxLength={20}
        error={username && !valid ? t('signup.usernameInvalid') : available === false ? t('signup.usernameTaken') : null}
        hint={available ? <AppText variant="small" color={theme.success}>{t('signup.usernameAvailable')}</AppText> : t('signup.usernameHint')}
        onSubmitEditing={save}
      />
      <ErrorBox error={error} />
      <Button variant="primary" title={t('changePassword.submit')} loading={busy} disabled={!canSave} onPress={save} />
    </View>
  );
}
