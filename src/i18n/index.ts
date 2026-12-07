// اللغات الثلاث + اتجاه التطبيق.
// في التطبيق (بخلاف الموقع) اتجاه الواجهة كلها يُحدَّد عند التشغيل عبر I18nManager،
// فتغيير اللغة بين العربية (من اليمين) والفرنسية/الإنجليزية (من اليسار) يتطلب إعادة تشغيل التطبيق.
import 'expo-sqlite/localStorage/install';
import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';
import en from './locales/en.json';
import fr from './locales/fr.json';

export const LANGS = ['ar', 'en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];

const LANG_KEY = 'hawwili-lang';
const RELOAD_KEY = 'hawwili-rtl-reload';

const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** اللغة المحفوظة، وإلا لغة الجهاز إن كانت مدعومة، وإلا العربية */
function initialLang(): Lang {
  const saved = localStorage.getItem(LANG_KEY);
  if (isLang(saved)) return saved;
  const device = getLocales()[0]?.languageCode;
  return isLang(device) ? device : 'ar';
}

i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en }, fr: { translation: fr } },
  lng: initialLang(),
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
});

/** هل يطابق اتجاه الواجهة الحالي اللغة؟ إذا لا، نطبّقه ونعيد التشغيل مرة واحدة فقط (تجنباً لحلقة لا تنتهي) */
export function ensureDirection() {
  const wantRtl = i18n.language === 'ar';
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === wantRtl) {
    localStorage.removeItem(RELOAD_KEY);
    return;
  }
  I18nManager.forceRTL(wantRtl);
  if (localStorage.getItem(RELOAD_KEY) === i18n.language) return; // حاولنا من قبل (مثلاً داخل Expo Go)
  localStorage.setItem(RELOAD_KEY, i18n.language);
  Updates.reloadAsync().catch(() => undefined);
}

/** تغيير اللغة: يُحفظ، وإذا تغيّر الاتجاه يُعاد تشغيل التطبيق ليُقلب كله */
export async function setLanguage(lang: Lang) {
  localStorage.setItem(LANG_KEY, lang);
  await i18n.changeLanguage(lang);
  ensureDirection();
}

export default i18n;
