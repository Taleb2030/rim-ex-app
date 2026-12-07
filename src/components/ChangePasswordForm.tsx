// تغيير كلمة المرور: إجباري (كلمة مؤقتة من اللجنة، A18) أو من الإعدادات
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell } from '@/components/AuthShell';
import { AppText, Button, ErrorBox, Field, Notice } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { AppError, rpc, toAppError } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export function ChangePasswordForm({ forced, onDone }: { forced?: boolean; onDone?: () => void }) {
  const { t } = useTranslation();
  const { refreshProfile } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, run } = useAction();
  const ok = password.length >= 8 && password === confirm;

  const submit = async () => {
    if (!ok) return;
    const done = await run(async () => {
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) {
        const code = (authError as { code?: string }).code;
        if (code === 'same_password') throw new AppError('SAME_PASSWORD');
        if (code === 'weak_password') throw new AppError('WEAK_PASSWORD');
        throw toAppError(authError);
      }
      await rpc('clear_must_change_password');
      await refreshProfile();
      return true;
    });
    if (done) onDone?.();
  };

  return (
    <View style={{ gap: 14 }}>
      {forced && <Notice tone="warning">{t('changePassword.forcedHint')}</Notice>}
      <Field label={t('changePassword.new')} value={password} onChangeText={setPassword} ltr secureTextEntry textContentType="newPassword" autoComplete="new-password" error={password && password.length < 8 ? t('signup.tooShort') : null} />
      <Field label={t('changePassword.confirm')} value={confirm} onChangeText={setConfirm} ltr secureTextEntry textContentType="newPassword" autoComplete="new-password" error={confirm && confirm !== password ? t('signup.mismatch') : null} onSubmitEditing={submit} />
      <ErrorBox error={error} />
      <Button variant="primary" title={t('changePassword.submit')} loading={busy} disabled={!ok} onPress={submit} />
    </View>
  );
}

/** شاشة كاملة قبل الدخول إلى التطبيق عندما تكون كلمة المرور مؤقتة */
export function ForcedPasswordScreen() {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  return (
    <AuthShell>
      <AppText variant="heading">{t('changePassword.title')}</AppText>
      <ChangePasswordForm forced />
      <Button variant="ghost" title={t('profile.signOut')} onPress={signOut} />
    </AuthShell>
  );
}
