// إنشاء حساب (02 §2.2): الاسم كما في الجواز + اسم مستخدم يُفحص مباشرة + كلمة مرور
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell } from '@/components/AuthShell';
import { AppText, Button, ErrorBox, Field } from '@/components/ui';
import { toAppError } from '@/lib/api';
import { supabase, USERNAME_RE } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

export default function SignupScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // نتيجة الفحص مربوطة بالاسم الذي فُحص، فلا تظهر نتيجة قديمة لاسم تغيّر
  const [check, setCheck] = useState<{ username: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const validUsername = USERNAME_RE.test(username);
  const available = check?.username === username ? check.ok : null;
  useEffect(() => {
    if (!validUsername) return;
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('is_username_available', { p_username: username });
      setCheck({ username, ok: data === true });
    }, 400);
    return () => clearTimeout(timer);
  }, [username, validUsername]);

  const canSubmit = fullName.trim().length >= 2 && validUsername && available !== false && password.length >= 8 && password === confirm;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true); setError(null);
    try {
      await signUp({ fullName, username, password }); // بعدها يدخل مباشرة إلى الرئيسية (يتصفح فقط)
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  const usernameError = username && !validUsername ? t('signup.usernameInvalid') : available === false ? t('signup.usernameTaken') : null;

  return (
    <AuthShell>
      <AppText variant="heading">{t('signup.title')}</AppText>
      <Field icon="id-card-outline" label={t('signup.fullName')} hint={<AppText variant="small" color={theme.warning}>{t('signup.fullNameHint')}</AppText>} value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" maxLength={100} />
      <Field
        icon="at-outline" label={t('signup.username')} value={username} onChangeText={(v) => setUsername(v.toLowerCase().trim())} ltr autoCapitalize="none" autoCorrect={false} maxLength={20}
        error={usernameError}
        hint={available ? <AppText variant="small" color={theme.success}>{t('signup.usernameAvailable')}</AppText> : t('signup.usernameHint')}
      />
      <Field icon="lock-closed-outline" label={t('signup.password')} value={password} onChangeText={setPassword} ltr secureTextEntry textContentType="newPassword" error={password && password.length < 8 ? t('signup.tooShort') : null} />
      <Field icon="shield-checkmark-outline" label={t('signup.confirm')} value={confirm} onChangeText={setConfirm} ltr secureTextEntry textContentType="newPassword" error={confirm && confirm !== password ? t('signup.mismatch') : null} />
      <ErrorBox error={error} />
      <Button variant="primary" icon="person-add-outline" title={t('signup.submit')} onPress={submit} loading={busy} disabled={!canSubmit} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
        <AppText variant="small" color={theme.foreground2}>{t('signup.haveAccount')}</AppText>
        <Link href="/login"><AppText variant="small" color={theme.link} style={{ fontWeight: '700' }}>{t('signup.login')}</AppText></Link>
      </View>
    </AuthShell>
  );
}
