// نفس ألوان الموقع (فُحص تباينها حسب WCAG في الوضعين)
import { useColorScheme } from 'react-native';

const light = {
  background: '#f1f5f4', surface: '#ffffff', surface2: '#e7efed',
  foreground: '#0f2421', foreground2: '#3b4f4c', muted: '#566865', border: '#d8e4e1',
  primary: '#0f766e', primaryHover: '#0b5f58', primaryForeground: '#ffffff', primarySoft: '#e3f3f0', link: '#0f766e',
  accent: '#a87412', accentSoft: '#fbf1dc', accentText: '#7f560a',
  success: '#137337', successSoft: '#e6f5ea', warning: '#9a5806', warningSoft: '#fcf0dc',
  danger: '#bf2630', dangerSoft: '#fceaea', verified: '#02679f', infoSoft: '#e4f1f9',
  chatBg: '#ece7df', chatMine: '#d8f3e6', chatTheirs: '#ffffff', chatMeta: '#4a5d5a',
  heroFrom: '#bfe3db', heroTo: '#ecdcb3', heroFg: '#0f2421', heroFg2: '#2e4844',
  heroTile: 'rgba(255,255,255,0.45)', heroTileActive: 'rgba(255,255,255,0.85)', heroRing: 'rgba(15,118,110,0.14)', heroRingActive: '#0f766e',
};
type Palette = typeof light;
const dark: Palette = {
  background: '#0d1918', surface: '#142422', surface2: '#1b302d',
  foreground: '#e6f0ee', foreground2: '#c3d3d0', muted: '#9db1ae', border: '#284541',
  primary: '#0f7068', primaryHover: '#0c5e57', primaryForeground: '#ffffff', primarySoft: '#12302c', link: '#5fdac9',
  accent: '#e3b453', accentSoft: '#2e2512', accentText: '#e3b453',
  success: '#4ade80', successSoft: '#0f2a1b', warning: '#fbbf24', warningSoft: '#2d2410',
  danger: '#f87171', dangerSoft: '#351719', verified: '#38bdf8', infoSoft: '#0d2533',
  chatBg: '#0f1e1d', chatMine: '#155049', chatTheirs: '#1b302d', chatMeta: '#bccfcb',
  heroFrom: '#0c524c', heroTo: '#072e2b', heroFg: '#ffffff', heroFg2: 'rgba(255,255,255,0.9)',
  heroTile: 'rgba(255,255,255,0.08)', heroTileActive: 'rgba(255,255,255,0.15)', heroRing: 'rgba(255,255,255,0.15)', heroRingActive: 'rgba(255,255,255,0.7)',
};

export type Theme = Palette & { dark: boolean };

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? { ...dark, dark: true } : { ...light, dark: false };
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 28 };
