// سمة "واحة" (Oasis): ثلاثة ألوان فقط + الأبيض. هذا الملف هو المكان الوحيد للألوان في التطبيق.
//   الأخضر  #0A5C44  العلامة، البطاقات الكبيرة، القسم النشط، علامة التوثيق، المفاتيح، أشرطة التقدم
//   الذهبي  #F2B33D  أسعار الصرف، زر التبديل، النجوم، زر "عرض جديد"
//   الكريمي #F5F4EF  خلفية الصفحات
//   الأبيض  #FFFFFF  البطاقات وشريط التنقل
// النص أخضر داكن (درجة من الأخضر). الخلفيات الفاتحة = شفافيات من الألوان نفسها فقط. لا تدرجات.
import { useColorScheme } from 'react-native';

const GREEN = '#0A5C44';
const GOLD = '#F2B33D';
const CREAM = '#F5F4EF';
const WHITE = '#FFFFFF';
const INK = '#0B2E24'; // النص: أخضر داكن

/** شفافية لون: rgba */
const tint = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
};

const light = {
  // ── الأساس ──
  background: CREAM, surface: WHITE, surface2: tint(GREEN, 0.08),
  foreground: INK, foreground2: GREEN, muted: tint(INK, 0.7), border: tint(GREEN, 0.1),
  primary: GREEN, primaryHover: INK, primaryForeground: WHITE, primarySoft: tint(GREEN, 0.1), link: GREEN,
  accent: GOLD, accentSoft: tint(GOLD, 0.28), accentText: INK,
  // الحالات بالألوان الثلاثة فقط (لا أحمر ولا أزرق ولا بني)
  success: GREEN, successSoft: tint(GREEN, 0.1), warning: INK, warningSoft: tint(GOLD, 0.28),
  danger: INK, dangerSoft: tint(INK, 0.08), verified: GREEN, infoSoft: tint(GREEN, 0.1),
  // ── المحادثة ──
  chatBg: CREAM, chatMine: GREEN, chatTheirs: WHITE, chatMeta: tint(INK, 0.7),
  // ── البطاقات الخضراء الكبيرة (لون واحد صلب) ──
  hero: GREEN, heroFg: WHITE, heroFg2: tint(WHITE, 0.85),
  /** المربعات داخل البطاقة الخضراء: أبيض 10% */
  heroTile: tint(WHITE, 0.1), heroTileActive: tint(WHITE, 0.18),
  heroRing: tint(CREAM, 0.25), heroRingActive: WHITE,
  /** جانب الأوقية في بطاقة السعر: كريمي 10% بحد كريمي رفيع */
  heroCream: tint(CREAM, 0.1), heroCreamBorder: tint(CREAM, 0.35),
  // ── Oasis ──
  green: GREEN, gold: GOLD, cream: CREAM, white: WHITE, ink: INK,
  /** النص فوق الذهبي */
  onGold: INK,
  greenSoft: tint(GREEN, 0.1), greenTrack: tint(GREEN, 0.08), goldSoft: tint(GOLD, 0.28),
  /** نقطة "غير متصل" */
  offlineDot: tint(INK, 0.3),
  /** طبقة التعتيم خلف النوافذ */
  scrim: tint(INK, 0.45),
  /** خلفية عارض الصور بملء الشاشة */
  photoBackdrop: tint(INK, 0.96),
  /** شاشة البداية */
  splash: CREAM,
  /** البطاقات: بطاقة بيضاء على الكريمي، والنافذة السفلية/القوائم بلا شفافية */
  card: WHITE, sheet: WHITE,
  /** شريط التنقل السفلي */
  nav: WHITE, navInactive: tint(INK, 0.7),
};
type Palette = typeof light;

// الوضع الداكن: خلفية #0B2E24، بطاقات أبيض 6%، نص كريمي، والذهبي للتمييز
const dark: Palette = {
  background: INK, surface: '#1A3A31' /* = أبيض 6% فوق الخلفية، بلا شفافية للنوافذ */, surface2: tint(CREAM, 0.08),
  foreground: CREAM, foreground2: tint(CREAM, 0.8), muted: tint(CREAM, 0.7), border: tint(CREAM, 0.1),
  primary: GREEN, primaryHover: GREEN, primaryForeground: WHITE, primarySoft: tint(GOLD, 0.14), link: GOLD,
  accent: GOLD, accentSoft: tint(GOLD, 0.2), accentText: GOLD,
  success: GOLD, successSoft: tint(GOLD, 0.14), warning: GOLD, warningSoft: tint(GOLD, 0.16),
  danger: CREAM, dangerSoft: tint(CREAM, 0.08), verified: GOLD, infoSoft: tint(CREAM, 0.08),
  chatBg: INK, chatMine: GREEN, chatTheirs: '#1A3A31', chatMeta: tint(CREAM, 0.7),
  hero: GREEN, heroFg: WHITE, heroFg2: tint(WHITE, 0.85),
  heroTile: tint(WHITE, 0.1), heroTileActive: tint(WHITE, 0.18),
  heroRing: tint(CREAM, 0.25), heroRingActive: WHITE,
  heroCream: tint(CREAM, 0.1), heroCreamBorder: tint(CREAM, 0.35),
  green: GREEN, gold: GOLD, cream: CREAM, white: WHITE, ink: INK,
  onGold: INK,
  greenSoft: tint(CREAM, 0.08), greenTrack: tint(CREAM, 0.08), goldSoft: tint(GOLD, 0.2),
  offlineDot: tint(CREAM, 0.3),
  scrim: tint(INK, 0.6),
  photoBackdrop: tint(INK, 0.96),
  splash: INK,
  card: tint(WHITE, 0.06), sheet: '#1A3A31',
  nav: '#1A3A31', navInactive: tint(CREAM, 0.7),
};

export type Theme = Palette & { dark: boolean };

/** الألوان الأساسية لمن لا يستطيع استعمال useTheme (مثل قناة إشعارات Android) */
export const brand = { green: GREEN, gold: GOLD, cream: CREAM, ink: INK, white: WHITE };

/** معاينة صغيرة للوضعين في اختيار المظهر */
export const themePreview = {
  light: { bg: light.background, bar: light.hero, card: light.surface, line: light.border },
  dark: { bg: dark.background, bar: dark.hero, card: dark.surface, line: dark.border },
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? { ...dark, dark: true } : { ...light, dark: false };
}

/** الزوايا: البطاقات الكبيرة 28، البطاقات 22، الصناديق الداخلية والرقائق 12، الشارات والكبسولات دائرية */
export const radius = { sm: 12, md: 12, lg: 22, xl: 28, pill: 999 };

/** المسافات: حواف الصفحة 20 وبين الأقسام 18 */
export const space = { page: 20, section: 18 };

/** أصغر مساحة لمس */
export const TOUCH = 44;

// ───────────── الخط: IBM Plex Sans Arabic للعربية والإنجليزية والفرنسية ─────────────

type Weight = '400' | '500' | '600' | '700';
const FAMILY: Record<Weight, string> = {
  '400': 'IBMPlexSansArabic_400Regular',
  '500': 'IBMPlexSansArabic_500Medium',
  '600': 'IBMPlexSansArabic_600SemiBold',
  '700': 'IBMPlexSansArabic_700Bold',
};

let fontsReady = false;
/** يُستدعى من الجذر بعد تحميل الخطوط. قبلها (أو إن فشل التحميل) يُستخدم خط النظام */
export function markFontsReady() { fontsReady = true; }

/** اسم الخط لكل وزن (على Android لكل وزن اسم مستقل، fontWeight وحده لا يكفي) */
export function fontFamilyFor(weight: string | number | undefined): string | undefined {
  if (!fontsReady) return undefined;
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 400 : Number(weight) || 400;
  const key: Weight = w >= 700 ? '700' : w >= 600 ? '600' : w >= 500 ? '500' : '400';
  return FAMILY[key];
}
