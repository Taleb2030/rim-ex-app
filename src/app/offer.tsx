// عرض جديد / تعديل عرض (02 §5.1، A10). للموثَّقين فقط. /offer أو /offer?id=...
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/auth/AuthProvider';
import { Amount, AppText, Button, ErrorBox, Field, Loading, Notice, Num } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { FormScroll } from '@/components/FormScroll';
import { isRTL } from '@/i18n';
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
  let n = 0; // ترقيم الخطوات (اختيار العملة غير موجود عند التعديل)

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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      // يغلق النموذج ويعود إلى "عروضي" مع رسالة النجاح
      router.dismissTo({ pathname: '/trade', params: { tab: 'offers', flash: editing ? 'updated' : 'published' } });
    }
  };

  // حقل رقم كبير. لونه ثابت أثناء الكتابة (تغيير الظل/الخلفية عند التركيز يغلق لوحة المفاتيح على iPhone)
  const numberInput = (value: string, onChange: (v: string) => void, placeholder: string, bad: boolean, size = 26) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={theme.muted}
      style={{ flex: 1, minHeight: 58, borderRadius: radius.md, borderWidth: 1.5, borderColor: bad ? theme.danger : theme.border, backgroundColor: theme.surface2, color: theme.foreground, paddingHorizontal: 16, fontSize: size, fontWeight: '800', textAlign: 'left', writingDirection: 'ltr' }}
    />
  );

  return (
    <FormScroll contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      {!editing && (
        <FadeIn style={{ gap: 10 }}>
          <StepTitle n={++n}>{t('offerForm.have')}</StepTitle>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {(['RUB', 'UM'] as const).map((c) => (
              <CurrencyTile key={c} currency={c} on={have === c} label={t('offerForm.iHave', { currency: t(`currency.${c}`) })} onPress={() => { Haptics.selectionAsync().catch(() => undefined); setHave(c); }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
            <Ionicons name="return-down-forward" size={16} color={theme.link} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
            <AppText variant="small" color={theme.foreground2}>{t('offerForm.wantAuto', { currency: t(`currency.${other}`) })}</AppText>
          </View>
        </FadeIn>
      )}

      <FadeIn delay={70} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <StepTitle n={++n}>{t('offerForm.amount', { currency: t(`currency.${have}`) })}</StepTitle>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr' }}>
          {numberInput(amountText, setAmountText, '0', !!amountText && !amountOk, 28)}
          <MiniChip currency={have} />
        </View>
        {amountText && !amountOk ? (
          <AppText variant="small" color={theme.danger}>{done > 0 ? t('offerForm.alreadyTraded', { amount: fmtNumber(done) }) : t('errors.INVALID_AMOUNT')}</AppText>
        ) : amountOk && have === 'UM' ? <Amount value={amount} currency="UM" size={14} /> : null}
      </FadeIn>

      <FadeIn delay={140} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <StepTitle n={++n}>{t('offerForm.rate')}</StepTitle>
        {/* "1 ₽ = [ ] UM" يُقرأ دائماً من اليسار كمعادلة */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr' }}>
          <View style={[styles.eq, { backgroundColor: theme.primarySoft }]}>
            <Text style={{ color: theme.link, fontWeight: '800', fontSize: 16 }}>1 ₽ =</Text>
          </View>
          {numberInput(rateText, setRateText, '4.5', !!rateText && !rateOk, 24)}
          <MiniChip currency="UM" />
        </View>
        <AppText variant="small" color={rateText && !rateOk ? theme.danger : theme.muted}>{rateText && !rateOk ? t('errors.INVALID_RATE') : t('offerForm.rateHint')}</AppText>
      </FadeIn>

      {amountOk && rateOk && (
        <FadeIn key={`${have}`}>
          <Preview have={have} amount={amount} rate={rate} />
        </FadeIn>
      )}

      <FadeIn delay={210} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <StepTitle n={++n}>{t('offerForm.mode')}</StepTitle>
        {[
          { value: false, icon: 'cash-outline' as const, label: t('offerForm.onePayment'), hint: t('offerForm.onePaymentHint') },
          { value: true, icon: 'pie-chart-outline' as const, label: t('offerForm.partial'), hint: t('offerForm.partialHint') },
        ].map((o) => {
          const on = partial === o.value;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => { Haptics.selectionAsync().catch(() => undefined); setPartial(o.value); }}
              style={({ pressed }) => [styles.option, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primarySoft : theme.surface, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
            >
              <View style={[styles.optionIcon, { backgroundColor: on ? theme.primary : theme.surface2 }]}>
                <Ionicons name={o.icon} size={20} color={on ? '#ffffff' : theme.muted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label">{o.label}</AppText>
                <AppText variant="small" color={theme.muted}>{o.hint}</AppText>
              </View>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? theme.primary : theme.border} />
            </Pressable>
          );
        })}
      </FadeIn>

      <FadeIn delay={280} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Field
          icon="create-outline"
          label={`${t('offerForm.note')} (${t('common.optional')})`}
          value={note}
          onChangeText={(v) => setNote(v.slice(0, 200))}
          placeholder={t('offerForm.notePlaceholder')}
          maxLength={200}
          multiline
          style={{ minHeight: 84, textAlignVertical: 'top' }}
          hint={<Num>{note.length}/200</Num>}
        />
      </FadeIn>

      <ErrorBox error={error} />
      <FadeIn delay={340}>
        <Button variant="primary" icon={editing ? 'checkmark' : 'paper-plane-outline'} title={editing ? t('offerForm.save') : t('offerForm.publish')} loading={busy} disabled={!amountOk || !rateOk} onPress={submit} style={{ minHeight: 54 }} />
      </FadeIn>
    </FormScroll>
  );
}

/** عنوان خطوة برقم في دائرة */
function StepTitle({ n, children }: { n: number; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={[styles.stepNum, { backgroundColor: theme.primary }]}>
        <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>{n}</Text>
      </View>
      <AppText variant="label" style={{ flex: 1 }}>{children}</AppText>
    </View>
  );
}

/** بطاقة اختيار العملة: رمز كبير ملوّن، وعلامة صح عند الاختيار */
function CurrencyTile({ currency, on, label, onPress }: { currency: Currency; on: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  const rub = currency === 'RUB';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: on ? theme.primarySoft : theme.surface, borderColor: on ? theme.primary : theme.border, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      <View style={[styles.tileChip, { backgroundColor: rub ? '#07784f' : '#f2b526' }]}>
        <Text style={{ color: rub ? '#ffffff' : '#0a5c3e', fontWeight: '800', fontSize: rub ? 26 : 18 }}>{rub ? '₽' : 'UM'}</Text>
      </View>
      <AppText variant="label" style={{ textAlign: 'center' }}>{label}</AppText>
      {on && <Ionicons name="checkmark-circle" size={22} color={theme.primary} style={{ position: 'absolute', top: 8, end: 8 }} />}
    </Pressable>
  );
}

function MiniChip({ currency }: { currency: Currency }) {
  const rub = currency === 'RUB';
  return (
    <View style={[styles.miniChip, { backgroundColor: rub ? '#07784f' : '#f2b526' }]}>
      <Text style={{ color: rub ? '#ffffff' : '#0a5c3e', fontWeight: '800', fontSize: rub ? 20 : 14 }}>{rub ? '₽' : 'UM'}</Text>
    </View>
  );
}

/** معاينة حية للعرض: تعطي ← تحصل على، على بطاقة زمردية */
function Preview({ have, amount, rate }: { have: Currency; amount: number; rate: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const other = otherCurrency(have);
  const colors = theme.dark ? (['#0a5238', '#073a28'] as const) : (['#076f49', '#04452f'] as const);
  return (
    <View style={styles.previewShadow}>
      <View style={styles.preview}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>{t('offerForm.preview')}</Text>
          <View style={{ backgroundColor: 'rgba(255,224,122,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={{ color: '#ffe07a', fontWeight: '800', fontSize: 12 }}>{t('home.rate', { rate: fmtNumber(rate, 4) })}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PreviewSide label={t('offerForm.youGive')} value={amount} currency={have} />
          <View style={styles.previewArrow}>
            <Ionicons name="arrow-forward" size={18} color="#0a5c3e" style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
          </View>
          <PreviewSide label={t('offerForm.youGet')} value={counterAmount(have, amount, rate)} currency={other} />
        </View>
      </View>
    </View>
  );
}

function PreviewSide({ label, value, currency }: { label: string; value: number; currency: Currency }) {
  const { t } = useTranslation();
  return (
    <View style={styles.previewSide}>
      <Text style={{ color: '#ffffff', fontSize: 12 }}>{label}</Text>
      <Text style={{ color: '#ffffff', fontSize: 18, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        <Num>{fmtNumber(value)}</Num> {t(`currency.${currency}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 12,
    shadowColor: '#0e231b', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: 10, borderRadius: radius.lg, borderWidth: 2 },
  tileChip: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  miniChip: { width: 52, height: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  eq: { height: 58, borderRadius: radius.md, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 12, borderWidth: 1.5 },
  optionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  previewShadow: { borderRadius: radius.xl, shadowColor: '#022b1c', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  preview: { borderRadius: radius.xl, padding: 16, gap: 14, overflow: 'hidden' },
  previewSide: { flex: 1, gap: 4, padding: 12, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  previewArrow: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffe07a', alignItems: 'center', justifyContent: 'center' },
});
