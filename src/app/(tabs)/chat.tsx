// مؤقت: يُبنى في الخطوات القادمة
import { useTranslation } from 'react-i18next';
import { ComingSoon, Screen } from '@/components/Screen';

export default function ChatScreen() {
  const { t } = useTranslation();
  return <Screen title={t('nav.chat')}><ComingSoon /></Screen>;
}
