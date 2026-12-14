// حقل الرمز الذي يصل بالبريد + إعادة الإرسال (مشتركان بين نسيان كلمة المرور وإضافة البريد)
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ErrorBox, Field } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';

/** أرقام فقط، والأرقام العربية (٠-٩ و۰-۹) تصبح غربية */
const digits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/\D/g, '');

export function CodeField({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit?: () => void }) {
  const { t } = useTranslation();
  return (
    <Field
      icon="keypad-outline" label={t('emailCode.label')} hint={t('emailCode.hint')} value={value} onChangeText={(v) => onChange(digits(v).slice(0, 10))} ltr
      keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={onSubmit}
    />
  );
}

const WAIT_SECONDS = 60; // الخادم يرفض رسالتين في أقل من دقيقة

/** يظهر بعد إرسال أول رمز، فيبدأ بالعدّ التنازلي */
export function ResendButton({ onSend }: { onSend: () => Promise<void> }) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(WAIT_SECONDS);
  const { busy, error, run } = useAction();
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  return (
    <View style={{ gap: 8 }}>
      <ErrorBox error={error} />
      <Button
        variant="ghost" loading={busy} disabled={waiting}
        title={waiting ? t('emailCode.resendIn', { seconds: left }) : t('emailCode.resend')}
        onPress={() => void run(async () => { await onSend(); setLeft(WAIT_SECONDS); })}
      />
    </View>
  );
}
