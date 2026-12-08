// ألوان ريم-أكس: أخضر الشعار الزمردي + ذهبي العملة (فُحص تباينها حسب WCAG في الوضعين)
import { useColorScheme } from 'react-native';

type Grad = [string, string];

// الخيار A "زمردي مُنقّح": رماديات محايدة بلمسة خضراء خفيفة، زمردي أغنى، ذهبي أعمق،
// والوضع الداكن فحمي بدل الأخضر المسودّ. كل نص فوق خلفيته ≥ 4.5:1 (WCAG AA).
const light = {
  background: '#f5f8f6', surface: '#ffffff', surface2: '#ebf1ee',
  foreground: '#10201a', foreground2: '#3b4b44', muted: '#5a6b63', border: '#dce5e0',
  primary: '#087a55', primaryHover: '#066245', primaryForeground: '#ffffff', primarySoft: '#e3f3ec', link: '#087a55',
  accent: '#b07a12', accentSoft: '#fbf2de', accentText: '#7f5608',
  success: '#15803d', successSoft: '#e7f5ec', warning: '#a16207', warningSoft: '#fcf1dd',
  danger: '#c0262d', dangerSoft: '#fcebeb', verified: '#02679f', infoSoft: '#e5f1f9',
  chatBg: '#eef3f0', chatMine: '#087a55', chatTheirs: '#ffffff', chatMeta: '#4f5f58',
  heroFrom: '#bde8d2', heroTo: '#f6e2a6', heroFg: '#10201a', heroFg2: '#2c4a3d',
  heroTile: 'rgba(255,255,255,0.45)', heroTileActive: 'rgba(255,255,255,0.85)', heroRing: 'rgba(8,122,85,0.14)', heroRingActive: '#087a55',
  /** البطاقات الزمردية الكبيرة (الرئيسية، الصفقات، الملف، رأس المحادثة...) */
  hero: ['#08774f', '#05432f'] as Grad,
  /** الأزرار الأساسية وكبسولة القسم النشط */
  button: ['#087a55', '#055a3d'] as Grad,
  /** خلفية شاشات الدخول والتسجيل (ثلاث درجات) */
  auth: ['#08774f', '#066645', '#05432f'] as [string, string, string],
  /** خلفية شاشة البداية */
  splash: '#ffffff',
};
type Palette = typeof light;
const dark: Palette = {
  background: '#0c1210', surface: '#141c19', surface2: '#1b2622',
  foreground: '#eaf2ee', foreground2: '#c3d0ca', muted: '#93a59c', border: '#26342e',
  primary: '#0b875e', primaryHover: '#08704e', primaryForeground: '#ffffff', primarySoft: '#12301f', link: '#4fd6a0',
  accent: '#f0c14b', accentSoft: '#2b2413', accentText: '#f0c14b',
  success: '#4ade80', successSoft: '#10291b', warning: '#fbbf24', warningSoft: '#2c2311',
  danger: '#f87171', dangerSoft: '#341819', verified: '#38bdf8', infoSoft: '#0e2430',
  chatBg: '#0a0f0d', chatMine: '#0b6f4d', chatTheirs: '#1b2622', chatMeta: '#bcc9c3',
  heroFrom: '#0b5c40', heroTo: '#06362a', heroFg: '#ffffff', heroFg2: 'rgba(255,255,255,0.9)',
  heroTile: 'rgba(255,255,255,0.08)', heroTileActive: 'rgba(255,255,255,0.15)', heroRing: 'rgba(255,255,255,0.15)', heroRingActive: 'rgba(255,255,255,0.7)',
  hero: ['#0b5c40', '#06362a'],
  button: ['#0b875e', '#075039'],
  auth: ['#0b5c40', '#073a2b', '#0c1210'],
  splash: '#0c1210',
};

export type Theme = Palette & { dark: boolean };

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? { ...dark, dark: true } : { ...light, dark: false };
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 28 };
