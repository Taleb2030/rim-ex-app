// بطاقة العرض + نافذة بدء الصفقة (02 §4) — نفس منطق الموقع.
// الزائر بلا حساب: يرى العرض وتوثيق صاحبه وتقييمه دون اسمه، ولمس العرض يطلب إنشاء حساب.
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { isRTL } from '@/i18n';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useMaybeMe } from '@/auth/AuthProvider';
import { AuthButtons } from '@/components/Guest';
import { Amount, AppText, Avatar, Badge, Button, ErrorBox, Notice, Num, Sheet, Stars, VerifiedMark } from '@/components/ui';
import { useAction } from '@/hooks/useAsync';
import { rpc } from '@/lib/api';
import { canTrade } from '@/lib/canTrade';
import { counterAmount, fmtAgo, fmtNumber, otherCurrency, parseAmount } from '@/lib/format';
import { useFadeUp } from '@/lib/motion';
import { textDir } from '@/lib/textDir';
import { radius, useTheme } from '@/lib/theme';
import type { Currency, Offer, OfferStatus, ProfileLite, UserStatus } from '@/lib/types';

export type OfferWithOwner = Offer & { note: string | null; created_at: string; owner: ProfileLite | null };

export const OFFER_SELECT = 'id, owner_id, have_currency, want_currency, rate, total_amount, remaining_amount, allow_partial, status, note, created_at, owner:profiles(id, username, full_name, status, rating_avg, rating_count, completed_trades)';

/** صف من public_offers(): ما يراه الزائر. لا هوية لصاحب العرض ولا اسم */
type PublicOfferRow = {
  id: string; have_currency: Currency; want_currency: Currency; rate: number; total_amount: number; remaining_amount: number;
  allow_partial: boolean; status: OfferStatus; note: string | null; created_at: string;
  owner_status: UserStatus; owner_rating_avg: number; owner_rating_count: number; owner_completed_trades: number;
};

/** يحوّل صف الزائر إلى شكل العرض المعتاد (الاسم والهوية فارغان) */
export function fromPublicOffer(r: PublicOfferRow): OfferWithOwner {
  return {
    id: r.id, owner_id: '', have_currency: r.have_currency, want_currency: r.want_currency, rate: Number(r.rate),
    total_amount: Number(r.total_amount), remaining_amount: Number(r.remaining_amount), allow_partial: r.allow_partial,
    status: r.status, locked_by_trade: null, note: r.note, created_at: r.created_at,
    owner: {
      id: '', username: '', full_name: '', status: r.owner_status, rating_avg: Number(r.owner_rating_avg),
      rating_count: r.owner_rating_count, completed_trades: r.owner_completed_trades,
    },
  };
}

export function OfferCard({ offer, onOpen, highlight, index = 0 }: { offer: OfferWithOwner; onOpen: (o: OfferWithOwner) => void; highlight?: boolean; index?: number }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const me = useMaybeMe();
  const guest = !me;
  const appear = useFadeUp(Math.min(index, 8) * 45);
  const mine = !!me && offer.owner_id === me.id;
  const locked = offer.status === 'locked';
  const clickable = !mine && !locked && offer.status === 'open';
  const owner = offer.owner;
  const noteDir = offer.note ? textDir(offer.note) : undefined;

  return (
    <Animated.View style={appear}>
      <Pressable
        onPress={() => clickable && onOpen(offer)}
        disabled={!clickable}
        accessibilityRole={clickable ? 'button' : undefined}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: theme.card, borderColor: highlight ? theme.primary : theme.border, borderWidth: highlight ? 2 : 1 },
          locked && { opacity: 0.55 },
          pressed && { transform: [{ scale: 0.99 }], borderColor: theme.primary },
        ]}
      >
        {/* شريط لوني صغير على جانب البطاقة حسب العملة */}
        <View style={[styles.stripe, { backgroundColor: offer.have_currency === 'RUB' ? theme.primary : theme.accent }]} />

        <View style={styles.row}>
          {owner && (
            <Pressable
              onPress={() => router.push({ pathname: '/u/[id]', params: { id: owner.id } })}
              disabled={guest}
              accessibilityRole={guest ? undefined : 'link'}
              hitSlop={4}
              style={[styles.row, { flex: 1, justifyContent: 'flex-start', gap: 10 }]}
            >
              {guest ? (
                // الزائر لا يرى الاسم: أيقونة عضو بدل الحرف الأول
                <View style={[styles.guestAvatar, { backgroundColor: theme.primarySoft }]}>
                  <Ionicons name="person" size={18} color={theme.link} />
                </View>
              ) : <Avatar name={owner.full_name} size={36} />}
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{guest ? t('guest.member') : owner.full_name}</AppText>
                  <VerifiedMark status={owner.status} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Stars avg={owner.rating_avg} count={owner.rating_count} />
                  <AppText variant="small" color={theme.muted}>{t('home.trades', { count: owner.completed_trades })}</AppText>
                </View>
              </View>
            </Pressable>
          )}
          <View style={{ gap: 4, alignItems: 'flex-end' }}>
            {mine && (
              // "عرضي": كبسولة بحد أخضر
              <View style={[styles.pill, { borderColor: theme.link }]}>
                <Text style={{ color: theme.link, fontSize: 12, fontWeight: '700' }}>{t('home.myOffer')}</Text>
              </View>
            )}
            {locked && <Badge tone="amber">{t('home.locked')}</Badge>}
          </View>
        </View>

        <View style={[styles.row, { alignItems: 'flex-end', marginTop: 12 }]}>
          <Amount value={offer.remaining_amount} currency={offer.have_currency} size={28} />
          <View style={[styles.chip, { backgroundColor: theme.goldSoft }]}>
            <Text style={{ color: theme.dark ? theme.gold : theme.onGold, fontWeight: '700', fontSize: 13 }}>{t('home.rate', { rate: fmtNumber(offer.rate, 4) })}</Text>
          </View>
        </View>

        <View style={[styles.row, { marginTop: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <View style={[styles.chip, { backgroundColor: offer.allow_partial ? theme.greenSoft : theme.greenTrack }]}>
              <Text style={{ color: theme.link, fontSize: 12, fontWeight: '600' }}>{offer.allow_partial ? t('home.partial') : t('home.onePayment')}</Text>
            </View>
            <AppText variant="small" color={theme.link}>{fmtAgo(offer.created_at, i18n.language)}</AppText>
          </View>
          {clickable && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <AppText variant="small" color={theme.link} style={{ fontWeight: '700' }}>{t('home.start')}</AppText>
              <Ionicons name="chevron-forward" size={16} color={theme.link} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
            </View>
          )}
        </View>

        {offer.note && (
          <View style={{ marginTop: 12, backgroundColor: theme.background, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: theme.foreground2, fontSize: 14, writingDirection: noteDir ?? (isRTL() ? 'rtl' : 'ltr'), textAlign: (noteDir ?? (isRTL() ? 'rtl' : 'ltr')) === 'rtl' === isRTL() ? 'left' : 'right' }}>{offer.note}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** نافذة سفلية لبدء الصفقة. غير الموثَّق يرى رسالة "يجب توثيق حسابك أولاً". */
export function StartTradeSheet({ offer, onClose, onTaken }: { offer: OfferWithOwner | null; onClose: () => void; onTaken?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const me = useMaybeMe();
  const [input, setInput] = useState('');
  const { busy, error, run, setError } = useAction();

  // تهيئة الحقل كلما فُتحت النافذة على عرض جديد
  const [shownFor, setShownFor] = useState<string | null>(null);
  if (offer && offer.id !== shownFor) {
    setShownFor(offer.id);
    setInput(offer.allow_partial ? '' : String(offer.remaining_amount));
    setError(null);
  }
  if (!offer && shownFor !== null) setShownFor(null);

  if (!offer) return null;

  // زائر بلا حساب: إنشاء حساب أولاً (ثم التوثيق)
  if (!me) {
    return (
      <Sheet open onClose={onClose} title={t('guest.tradeTitle')}>
        <AppText color={theme.foreground2}>{t('guest.tradeText')}</AppText>
        <AuthButtons onBefore={onClose} />
      </Sheet>
    );
  }

  if (!canTrade(me)) {
    return (
      <Sheet open onClose={onClose} title={t('startTrade.verifyFirst')}>
        <AppText color={theme.foreground2}>{t('startTrade.verifyFirstText')}</AppText>
        {me.status === 'pending'
          ? <Notice tone="warning">{t('statusBar.pending')}</Notice>
          : <Button variant="primary" icon="shield-checkmark-outline" title={t('startTrade.verifyNow')} onPress={() => { onClose(); router.push('/verify'); }} />}
      </Sheet>
    );
  }

  const remaining = Number(offer.remaining_amount);
  const amount = offer.allow_partial ? parseAmount(input) : remaining;
  const valid = Number.isFinite(amount) && amount > 0 && amount <= remaining;
  const other = otherCurrency(offer.have_currency);
  const send = valid ? counterAmount(offer.have_currency, amount, Number(offer.rate)) : 0;
  const tooMuch = offer.allow_partial && Number.isFinite(amount) && amount > remaining;

  const start = async () => {
    const tradeId = await run(() => rpc<string>('start_trade', { p_offer_id: offer.id, p_amount: amount }));
    if (tradeId) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
      router.push({ pathname: '/chat/[id]', params: { id: tradeId } }); // تُفتح المحادثة مباشرة
    } else {
      onTaken?.();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('startTrade.title', { name: offer.owner?.full_name ?? '' })}
      footer={<Button variant="primary" title={t('startTrade.submit')} loading={busy} disabled={!valid} onPress={start} />}
    >
      <View style={{ gap: 6 }}>
        <AppText variant="label" color={theme.foreground2}>{t('startTrade.amount', { currency: t(`currency.${offer.have_currency}`) })}</AppText>
        {offer.allow_partial ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={theme.muted}
              autoFocus
              style={[styles.amountInput, { color: theme.foreground, backgroundColor: theme.surface, borderColor: tooMuch ? theme.danger : theme.primary }]}
            />
            <Button title={t('startTrade.all')} onPress={() => setInput(String(remaining))} />
          </View>
        ) : (
          <View style={{ backgroundColor: theme.surface2, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12 }}>
            <Num style={{ color: theme.foreground, fontSize: 18, fontWeight: '700' }}>{fmtNumber(remaining)}</Num>
          </View>
        )}
        <AppText variant="small" color={tooMuch ? theme.danger : theme.muted}>
          {offer.allow_partial ? t('startTrade.max', { max: fmtNumber(remaining) }) : t('startTrade.fixed')}
        </AppText>
      </View>

      {valid && (
        <View style={{ backgroundColor: theme.primarySoft, borderRadius: radius.md, padding: 14, gap: 10 }}>
          <View style={styles.row}>
            <AppText variant="small" color={theme.foreground2}>{t('startTrade.receive')}</AppText>
            <Amount value={amount} currency={offer.have_currency} align="end" />
          </View>
          <View style={styles.row}>
            <AppText variant="small" color={theme.foreground2}>{t('startTrade.send')}</AppText>
            <Amount value={send} currency={other} align="end" />
          </View>
          <AppText variant="small" color={theme.muted}>{t('home.rate', { rate: fmtNumber(offer.rate, 4) })}</AppText>
        </View>
      )}

      <Notice tone="warning">{t('startTrade.notice')}</Notice>
      <ErrorBox error={error} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: 16, overflow: 'hidden' },
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  chip: { borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  stripe: { position: 'absolute', top: 16, bottom: 16, start: 0, width: 4, borderTopEndRadius: 4, borderBottomEndRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  guestAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  amountInput: { flex: 1, minHeight: 50, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 20, fontWeight: '700', textAlign: 'left', writingDirection: 'ltr' },
});
