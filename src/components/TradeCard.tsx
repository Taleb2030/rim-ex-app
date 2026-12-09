// بطاقة الصفقة الثابتة تحت رأس المحادثة (02 §6.2)
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Amount, AppText, Button, Countdown, ErrorBox, Field, Notice, Num, Sheet, StarInput, TradeStatusBadge } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { useAction } from '@/hooks/useAsync';
import { rpc } from '@/lib/api';
import { fmtNumber, otherCurrency, toNewUm } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/lib/theme';
import type { Currency, Trade } from '@/lib/types';

type Props = { trade: Trade; have: Currency; meId: string; otherName: string; onChanged: () => void };
type Dialog = 'confirm' | 'reject' | 'cancel' | 'report' | null;

export function TradeCard({ trade, have, meId, otherName, onChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reportText, setReportText] = useState('');
  const [reported, setReported] = useState(false);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [stars, setStars] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const action = useAction();
  const rate = useAction();

  const isOwner = trade.owner_id === meId;
  const other = otherCurrency(have);
  const expired = new Date(trade.expires_at).getTime() <= now;
  const active = trade.status === 'active' && !expired;
  const myConfirmed = isOwner ? trade.owner_confirmed_at : trade.taker_confirmed_at;
  const otherConfirmed = isOwner ? trade.taker_confirmed_at : trade.owner_confirmed_at;

  // التقييم مرة واحدة بعد الاكتمال (A5)
  useEffect(() => {
    if (trade.status !== 'completed') return;
    supabase.from('ratings').select('stars').eq('trade_id', trade.id).eq('rater_id', meId).maybeSingle()
      .then(({ data }) => setMyRating((data?.stars as number | undefined) ?? 0));
  }, [trade.id, trade.status, meId]);

  const runAction = async (fn: string) => {
    const r = await action.run(() => rpc(fn, { p_trade_id: trade.id }));
    if (r !== undefined) {
      if (fn === 'confirm_trade') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setDialog(null);
      onChanged();
    }
  };

  const submitRating = async (n: number) => {
    setStars(n);
    const r = await rate.run(() => rpc('rate_trade', { p_trade_id: trade.id, p_stars: n }));
    if (r !== undefined) setMyRating(n);
  };

  const submitReport = async () => {
    const r = await action.run(() => rpc('report_trade', { p_trade_id: trade.id, p_description: reportText.trim() }));
    if (r !== undefined) { setDialog(null); setReported(true); }
  };

  // بالأوقية القديمة، مع الأوقية الجديدة بين قوسين (A1)
  const umAmount = have === 'UM' ? trade.amount : trade.counter_amount;
  const rubAmount = have === 'RUB' ? trade.amount : trade.counter_amount;
  const dialogTitle = dialog === 'confirm' ? t('tradeCard.confirmTitle') : dialog === 'reject' ? t('tradeCard.reject') : t('tradeCard.cancel');
  const dialogText = dialog === 'confirm' ? t('tradeCard.confirmText') : dialog === 'reject' ? t('tradeCard.rejectText') : t('tradeCard.cancelText');
  const dialogFn = dialog === 'confirm' ? 'confirm_trade' : dialog === 'reject' ? 'reject_trade' : 'cancel_trade';

  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 8 }}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable onPress={() => setCollapsed((c) => !c)} style={styles.row} accessibilityRole="button" accessibilityState={{ expanded: !collapsed }}>
          {/* كل رقم وكل كلمة عنصر مستقل في صف: الترتيب يتبع اتجاه الواجهة ولا يختلط النص العربي بالأرقام */}
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.pieces}>
              <Num style={[styles.amount, { color: theme.foreground }]}>{fmtNumber(rubAmount)}</Num>
              <Text style={[styles.amount, { color: theme.foreground }]}>{t('currency.RUB')}</Text>
              <Ionicons name="swap-horizontal" size={15} color={theme.muted} style={{ marginHorizontal: 2 }} />
              <Num style={[styles.amount, { color: theme.foreground }]}>{fmtNumber(umAmount)}</Num>
              <Text style={[styles.amount, { color: theme.foreground }]}>{t('currency.UM')}</Text>
            </View>
            <View style={styles.pieces}>
              <Num style={[styles.sub, { color: theme.muted }]}>{fmtNumber(toNewUm(umAmount))}</Num>
              <Text style={[styles.sub, { color: theme.muted }]}>{t('currency.newUm')}</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>·</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>{t('tradeCard.rate', { rate: fmtNumber(trade.rate, 4) })}</Text>
            </View>
          </View>
          {active ? (
            <View style={[styles.pill, { backgroundColor: theme.surface2 }]}>
              <Ionicons name="time-outline" size={15} color={theme.muted} />
              <Countdown until={trade.expires_at} onExpire={() => { setNow(Date.now()); setTimeout(onChanged, 4000); }} />
            </View>
          ) : trade.status === 'active'
            ? <AppText variant="small" color={theme.warning} style={{ fontWeight: '700' }}>{t('system.trade_expired')}</AppText>
            : <TradeStatusBadge status={trade.status} />}
          <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={18} color={theme.muted} />
        </Pressable>

        {!collapsed && (
          <FadeIn distance={6}>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={[styles.box, { backgroundColor: theme.surface2 }]}>
                <AppText variant="small" color={theme.muted}>{t('tradeCard.youSend')}</AppText>
                <Amount value={isOwner ? trade.amount : trade.counter_amount} currency={isOwner ? have : other} size={14} />
              </View>
              <View style={[styles.box, { backgroundColor: theme.primarySoft }]}>
                <AppText variant="small" color={theme.muted}>{t('tradeCard.youReceive')}</AppText>
                <Amount value={isOwner ? trade.counter_amount : trade.amount} currency={isOwner ? other : have} size={14} />
              </View>
            </View>

            {trade.status === 'active' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, marginTop: 8 }}>
                <AppText variant="small" color={myConfirmed ? theme.success : theme.muted}>{myConfirmed ? t('tradeCard.youConfirmed') : t('tradeCard.youNotConfirmed')}</AppText>
                <AppText variant="small" color={otherConfirmed ? theme.success : theme.muted}>{otherConfirmed ? t('tradeCard.otherConfirmed', { name: otherName }) : t('tradeCard.waitingFor', { name: otherName })}</AppText>
              </View>
            )}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
              {active && !myConfirmed && (
                <Pressable onPress={() => setDialog('confirm')} style={({ pressed }) => [styles.action, { backgroundColor: theme.success, opacity: pressed ? 0.85 : 1 }]}>
                  <Ionicons name="checkmark-circle" size={18} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '700' }}>{t('tradeCard.confirm')}</Text>
                </Pressable>
              )}
              {active && (
                <Pressable onPress={() => setDialog(isOwner ? 'reject' : 'cancel')} style={({ pressed }) => [styles.action, { backgroundColor: theme.dangerSoft, opacity: pressed ? 0.85 : 1 }]}>
                  <Text style={{ color: theme.danger, fontWeight: '700' }}>{isOwner ? t('tradeCard.reject') : t('tradeCard.cancel')}</Text>
                </Pressable>
              )}
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => { setReportText(''); action.setError(null); setDialog('report'); }} style={[styles.action, { paddingHorizontal: 8 }]} hitSlop={6}>
                <Ionicons name="warning-outline" size={16} color={theme.warning} />
                <Text style={{ color: theme.warning, fontWeight: '700', fontSize: 13 }}>{t('tradeCard.report')}</Text>
              </Pressable>
            </View>

            {trade.status === 'completed' && myRating === 0 && (
              <View style={{ marginTop: 10, gap: 8, borderRadius: radius.md, backgroundColor: theme.warningSoft, padding: 12, alignItems: 'center' }}>
                <AppText variant="label" color={theme.warning}>{t('tradeCard.rateTitle', { name: otherName })}</AppText>
                <StarInput value={stars} onChange={submitRating} disabled={rate.busy} />
                <ErrorBox error={rate.error} />
              </View>
            )}
            {trade.status === 'completed' && !!myRating && (
              <AppText variant="small" color={theme.muted} style={{ marginTop: 6 }}>{t('tradeCard.rated')} · <Text style={{ color: '#f59e0b' }}>{'★'.repeat(myRating)}</Text></AppText>
            )}
            {reported && <View style={{ marginTop: 8 }}><Notice tone="success">{t('tradeCard.reported')}</Notice></View>}
          </FadeIn>
        )}
      </View>

      {/* نوافذ التأكيد */}
      <Sheet
        open={dialog === 'confirm' || dialog === 'reject' || dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title={dialogTitle}
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={t('common.back')} onPress={() => setDialog(null)} style={{ flex: 1 }} />
            <Button
              variant={dialog === 'confirm' ? 'primary' : 'danger'}
              title={dialog === 'confirm' ? t('tradeCard.confirm') : dialogTitle}
              loading={action.busy}
              onPress={() => runAction(dialogFn)}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <AppText color={dialog === 'confirm' ? theme.foreground : theme.foreground2} style={dialog === 'confirm' ? { fontWeight: '600' } : undefined}>{dialogText}</AppText>
        <ErrorBox error={action.error} />
      </Sheet>

      <Sheet
        open={dialog === 'report'}
        onClose={() => setDialog(null)}
        title={t('tradeCard.reportTitle')}
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={t('common.cancel')} onPress={() => setDialog(null)} style={{ flex: 1 }} />
            <Button variant="danger" title={t('tradeCard.reportSubmit')} loading={action.busy} disabled={!reportText.trim()} onPress={submitReport} style={{ flex: 1 }} />
          </View>
        }
      >
        <AppText color={theme.foreground2}>{t('tradeCard.reportText')}</AppText>
        <Field label={t('tradeCard.reportTitle')} value={reportText} onChangeText={setReportText} maxLength={2000} multiline style={{ minHeight: 120, textAlignVertical: 'top' }} />
        <ErrorBox error={action.error} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, shadowColor: '#0f2421', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pieces: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4 },
  amount: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  box: { flex: 1, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.sm, paddingHorizontal: 14, minHeight: 40 },
});
