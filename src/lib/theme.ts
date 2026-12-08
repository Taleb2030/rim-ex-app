// ألوان ريم-أكس: أخضر الشعار الزمردي + ذهبي العملة (فُحص تباينها حسب WCAG في الوضعين)
import { useColorScheme } from 'react-native';

const light = {
  background: '#f1f6f3', surface: '#ffffff', surface2: '#e6f0ea',
  foreground: '#0e231b', foreground2: '#3a5046', muted: '#54695f', border: '#d6e5dc',
  primary: '#07784f', primaryHover: '#06603f', primaryForeground: '#ffffff', primarySoft: '#e2f5ec', link: '#07784f',
  accent: '#a87412', accentSoft: '#fbf1dc', accentText: '#7f560a',
  success: '#137337', successSoft: '#e6f5ea', warning: '#9a5806', warningSoft: '#fcf0dc',
  danger: '#bf2630', dangerSoft: '#fceaea', verified: '#02679f', infoSoft: '#e4f1f9',
  chatBg: '#ebe8df', chatMine: '#d6f4e3', chatTheirs: '#ffffff', chatMeta: '#4a5d54',
  heroFrom: '#bde8d2', heroTo: '#f6e2a6', heroFg: '#0e231b', heroFg2: '#2c4a3d',
  heroTile: 'rgba(255,255,255,0.45)', heroTileActive: 'rgba(255,255,255,0.85)', heroRing: 'rgba(7,120,79,0.14)', heroRingActive: '#07784f',
};
type Palette = typeof light;
const dark: Palette = {
  background: '#0b1712', surface: '#12221b', surface2: '#192e24',
  foreground: '#e5f1eb', foreground2: '#c1d4ca', muted: '#9bb2a6', border: '#26453a',
  primary: '#08744d', primaryHover: '#065f3f', primaryForeground: '#ffffff', primarySoft: '#10301f', link: '#4fd9a0',
  accent: '#f2c14e', accentSoft: '#2e2512', accentText: '#f2c14e',
  success: '#4ade80', successSoft: '#0f2a1b', warning: '#fbbf24', warningSoft: '#2d2410',
  danger: '#f87171', dangerSoft: '#351719', verified: '#38bdf8', infoSoft: '#0d2533',
  chatBg: '#0d1c16', chatMine: '#13503a', chatTheirs: '#192e24', chatMeta: '#bccfc5',
  heroFrom: '#0a5238', heroTo: '#052e20', heroFg: '#ffffff', heroFg2: 'rgba(255,255,255,0.9)',
  heroTile: 'rgba(255,255,255,0.08)', heroTileActive: 'rgba(255,255,255,0.15)', heroRing: 'rgba(255,255,255,0.15)', heroRingActive: 'rgba(255,255,255,0.7)',
};

export type Theme = Palette & { dark: boolean };

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? { ...dark, dark: true } : { ...light, dark: false };
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 28 };
