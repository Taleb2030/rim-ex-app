// اللغات الثلاث + اتجاه التطبيق.
// العربية من اليمين، والفرنسية/الإنجليزية من اليسار؛ التبديل فوري دون إعادة تشغيل.
import 'expo-sqlite/localStorage/install';
import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';
import en from './locales/en.json';
import fr from './locales/fr.json';

export const LANGS = ['ar', 'en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];

const LANG_KEY = 'hawwili-lang';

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

/** هل الواجهة من اليمين؟ يتبع اللغة مباشرة (لا ينتظر إعادة تشغيل التطبيق) */
export const isRTL = () => i18n.language === 'ar';

/**
 * الاتجاه يُطبَّق على التخطيط كله من الجذر (style.direction + LocaleProvider) فيتبدّل فوراً.
 * نحفظه أيضاً في I18nManager لأجزاء النظام الأصلية (التنبيهات، لوحة المفاتيح) عند التشغيل التالي.
 */
export function ensureDirection() {
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== isRTL()) I18nManager.forceRTL(isRTL());
}

/** تغيير اللغة: يُحفظ ويُقلب الاتجاه فوراً */
export async function setLanguage(lang: Lang) {
  localStorage.setItem(LANG_KEY, lang);
  await i18n.changeLanguage(lang);
  ensureDirection();
}

export default i18n;
