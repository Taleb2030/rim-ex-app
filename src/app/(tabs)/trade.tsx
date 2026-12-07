// مؤقت: يُبنى في الخطوات القادمة
import { useTranslation } from 'react-i18next';
import { ComingSoon, Screen } from '@/components/Screen';

export default function TradeScreen() {
  const { t } = useTranslation();
  return <Screen title={t('nav.trade')}><ComingSoon /></Screen>;
}
