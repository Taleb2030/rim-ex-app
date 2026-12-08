// الدخول (02 §2.1): اسم المستخدم + كلمة المرور. نفس حسابات الموقع.
import { useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell } from '@/components/AuthShell';
import { AppText, Button, ErrorBox, Field, Notice } from '@/components/ui';
import { toAppError } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { useShake } from '@/lib/motion';

export default function LoginScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [shakeStyle, shake] = useShake();

  const submit = async () => {
    setBusy(true); setInvalid(false); setError(null);
    try {
      if ((await signIn(username, password)) === 'invalid') {
        setInvalid(true);
        shake();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      }
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <View style={{ gap: 2 }}>
        <AppText variant="heading">{t('auth.welcome')}</AppText>
        <AppText variant="small" color={theme.muted}>{t('login.title')}</AppText>
      </View>
      <Animated.View style={[{ gap: 16 }, shakeStyle]}>
        <Field icon="person-outline" label={t('login.username')} value={username} onChangeText={setUsername} ltr autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" invalid={invalid} />
        <Field icon="lock-closed-outline" label={t('login.password')} value={password} onChangeText={setPassword} ltr secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} invalid={invalid} />
      </Animated.View>
      {invalid && <Notice tone="danger">{t('login.invalid')}</Notice>}
      <ErrorBox error={error} />
      <Button variant="primary" icon="log-in-outline" title={t('login.submit')} onPress={submit} loading={busy} disabled={!username || !password} />
      <Pressable onPress={() => setShowForgot((v) => !v)} accessibilityRole="button" style={{ alignSelf: 'center', padding: 6 }}>
        <AppText variant="small" color={theme.muted}>{t('login.forgot')}</AppText>
      </Pressable>
      {showForgot && <Notice>{t('login.forgotText')}</Notice>}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
        <AppText variant="small" color={theme.foreground2}>{t('login.noAccount')}</AppText>
        <Link href="/signup"><AppText variant="small" color={theme.link} style={{ fontWeight: '700' }}>{t('login.createAccount')}</AppText></Link>
      </View>
    </AuthShell>
  );
}
