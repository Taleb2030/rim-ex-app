// عرض جديد / تعديل عرض (02 §5.1، A10). للموثَّقين فقط. /offer أو /offer?id=...
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { Amount, AppText, Button, Card, ErrorBox, Field, Loading, Notice, Num, Segmented } from '@/components/ui';
import { useAction, useAsync } from '@/hooks/useAsync';
import { must, rpc } from '@/lib/api';
import { canTrade } from '@/lib/canTrade';
import { counterAmount, fmtNumber, otherCurrency, parseAmount } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/lib/theme';
import type { Currency, Offer } from '@/lib/types';

type Existing = Offer & { note: string | null };

export default function OfferFormScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useMe();
  const editing = !!id;

  const { data: existing, loading, error } = useAsync(async () => {
    if (!id) return null;
    return must(await supabase.from('offers').select('*').eq('id', id).eq('owner_id', me.id).maybeSingle()) as Existing | null;
  }, [id, me.id]);

  if (!canTrade(me)) return <Redirect href="/verify" />;
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: editing ? t('offerForm.titleEdit') : t('offerForm.titleNew') }} />
      {editing && loading ? <Loading /> : editing && error ? <View style={{ padding: 20 }}><ErrorBox error={error} /></View> : (
        editing && (!existing || existing.status !== 'open')
          ? <View style={{ padding: 20 }}><Notice tone="warning">{t('offerForm.notEditable')}</Notice></View>
          : <OfferForm existing={editing ? existing : null} />
      )}
    </View>
  );
}

function OfferForm({ existing }: { existing: Existing | null }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const editing = !!existing;
  const [have, setHave] = useState<Currency>(existing?.have_currency ?? 'RUB');
  const [amountText, setAmountText] = useState(existing ? String(existing.total_amount) : '');
  const [rateText, setRateText] = useState(existing ? String(existing.rate) : '');
  const [partial, setPartial] = useState(existing?.allow_partial ?? false);
  const [note, setNote] = useState(existing?.note ?? '');
  const { busy, error, run } = useAction();

  const amount = parseAmount(amountText);
  const rate = parseAmount(rateText);
  const done = existing ? Number(existing.total_amount) - Number(existing.remaining_amount) : 0;
  const amountOk = Number.isFinite(amount) && amount > done && amount > 0;
  const rateOk = Number.isFinite(rate) && rate > 0;
  const other = otherCurrency(have);

  const submit = async () => {
    if (!amountOk || !rateOk) return;
    const ok = await run(async () => {
      if (existing) {
        await rpc('update_offer', { p_offer_id: existing.id, p_rate: rate, p_total_amount: amount, p_allow_partial: partial, p_note: note });
      } else {
        await rpc('create_offer', { p_have_currency: have, p_rate: rate, p_total_amount: amount, p_allow_partial: partial, p_note: note });
      }
      return true;
    });
    if (ok) {
      // يغلق النموذج ويعود إلى "عروضي" مع رسالة النجاح
      router.dismissTo({ pathname: '/trade', params: { tab: 'offers', flash: editing ? 'updated' : 'published' } });
    }
  };

  const numberInput = (value: string, onChange: (v: string) => void, placeholder: string, bad: boolean) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={theme.muted}
      style={{ flex: 1, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: bad ? theme.danger : theme.border, backgroundColor: theme.surface, color: theme.foreground, paddingHorizontal: 14, fontSize: 20, fontWeight: '700', textAlign: 'left', writingDirection: 'ltr' }}
    />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Card style={{ gap: 16 }}>
          {!editing && (
            <View style={{ gap: 8 }}>
              <AppText variant="label" color={theme.foreground2}>{t('offerForm.have')}</AppText>
              <Segmented<Currency> value={have} onChange={setHave} options={[{ key: 'RUB', label: t('currency.RUB') }, { key: 'UM', label: t('currency.UM') }]} />
              <AppText variant="small" color={theme.muted}>{t('offerForm.wantAuto', { currency: t(`currency.${other}`) })}</AppText>
            </View>
          )}

          <View style={{ gap: 6 }}>
            <AppText variant="label" color={theme.foreground2}>{t('offerForm.amount', { currency: t(`currency.${have}`) })}</AppText>
            <View style={{ flexDirection: 'row' }}>{numberInput(amountText, setAmountText, '0', !!amountText && !amountOk)}</View>
            {amountText && !amountOk ? (
              <AppText variant="small" color={theme.danger}>{done > 0 ? t('offerForm.alreadyTraded', { amount: fmtNumber(done) }) : t('errors.INVALID_AMOUNT')}</AppText>
            ) : amountOk && have === 'UM' ? <Amount value={amount} currency="UM" size={14} /> : null}
          </View>

          <View style={{ gap: 6 }}>
            <AppText variant="label" color={theme.foreground2}>{t('offerForm.rate')}</AppText>
            {/* "1 روبل = [ ] أوقية" يُقرأ دائماً من اليسار كمعادلة */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' }}>
              <AppText variant="small" color={theme.foreground2}>{t('offerForm.ratePrefix')}</AppText>
              {numberInput(rateText, setRateText, '4.5', !!rateText && !rateOk)}
              <AppText variant="small" color={theme.foreground2}>{t('offerForm.rateSuffix')}</AppText>
            </View>
            <AppText variant="small" color={rateText && !rateOk ? theme.danger : theme.muted}>{rateText && !rateOk ? t('errors.INVALID_RATE') : t('offerForm.rateHint')}</AppText>
          </View>

          {amountOk && rateOk && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, backgroundColor: theme.primarySoft, borderRadius: radius.md, padding: 14 }}>
              <AppText variant="small" color={theme.foreground2}>{t('offerForm.total')}</AppText>
              <Amount value={counterAmount(have, amount, rate)} currency={other} align="end" />
            </View>
          )}
        </Card>

        <Card style={{ gap: 10 }}>
          <AppText variant="label" color={theme.foreground2}>{t('offerForm.mode')}</AppText>
          {[
            { value: false, label: t('offerForm.onePayment'), hint: t('offerForm.onePaymentHint') },
            { value: true, label: t('offerForm.partial'), hint: t('offerForm.partialHint') },
          ].map((o) => {
            const on = partial === o.value;
            return (
              <Pressable
                key={String(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setPartial(o.value)}
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: radius.md, padding: 12, borderWidth: on ? 2 : 1, borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primarySoft : 'transparent' }}
              >
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? theme.primary : theme.muted} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="label">{o.label}</AppText>
                  <AppText variant="small" color={theme.muted}>{o.hint}</AppText>
                </View>
              </Pressable>
            );
          })}
        </Card>

        <Card>
          <Field
            label={`${t('offerForm.note')} (${t('common.optional')})`}
            value={note}
            onChangeText={(v) => setNote(v.slice(0, 200))}
            placeholder={t('offerForm.notePlaceholder')}
            maxLength={200}
            multiline
            style={{ minHeight: 84, textAlignVertical: 'top' }}
            hint={<Num>{note.length}/200</Num>}
          />
        </Card>

        <ErrorBox error={error} />
        <Button variant="primary" icon={editing ? 'checkmark' : 'paper-plane-outline'} title={editing ? t('offerForm.save') : t('offerForm.publish')} loading={busy} disabled={!amountOk || !rateOk} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
