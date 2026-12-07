/**
 * Couleurs d'identité (habitudes, séances, to-do) et dérivations automatiques :
 * à partir d'une seule couleur on calcule la teinte de carte, l'échelle de heatmap
 * (une seule teinte, du discret au plein) et l'encre lisible sur un aplat.
 */

export interface PaletteColor {
  name: string;
  hex: string;
}

export const BRAND = '#FF0F57';
export const SPORT = '#FF5A1F';
export const READING = '#9DB2F7';
export const SUCCESS = '#5ED36B';

export const PALETTE: PaletteColor[] = [
  { name: 'Rose tsnx', hex: '#FF0F57' },
  { name: 'Orange', hex: '#FF5A1F' },
  { name: 'Ambre', hex: '#FFB020' },
  { name: 'Citron', hex: '#D6E03C' },
  { name: 'Vert', hex: '#4CD964' },
  { name: 'Menthe', hex: '#2BD3A6' },
  { name: 'Cyan', hex: '#22B6E0' },
  { name: 'Bleu', hex: '#3D7BFF' },
  { name: 'Pervenche', hex: '#9DB2F7' },
  { name: 'Violet', hex: '#8B6CF6' },
  { name: 'Magenta', hex: '#E048D6' },
  { name: 'Ardoise', hex: '#8E9AAF' },
  { name: 'Kaki', hex: '#6E7B4E' },
];

export function normalizeHex(hex: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  return `#${h.toUpperCase()}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? BRAND;
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`;
}

/** Mélange linéaire en sRGB : t = 0 → a, t = 1 → b */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const INK_DARK = '#121214';
const INK_LIGHT = '#FFFFFF';

/** Encre (texte/icône) lisible posée sur un aplat de cette couleur. */
export function inkOn(hex: string): string {
  return contrast(hex, INK_DARK) >= contrast(hex, INK_LIGHT) ? INK_DARK : INK_LIGHT;
}

export type ThemeName = 'dark' | 'light';

export const SURFACES: Record<ThemeName, { bg: string; surface: string; empty: string }> = {
  dark: { bg: '#09090B', surface: '#17171A', empty: '#26262B' },
  light: { bg: '#F3F2EF', surface: '#FFFFFF', empty: '#EAE8E4' },
};

/**
 * Variante d'accent lisible sur la surface du thème : en clair, une couleur trop pâle
 * (citron, pervenche…) est assombrie jusqu'à un contraste suffisant pour une icône ou un trait.
 */
export function accentFor(hex: string, theme: ThemeName): string {
  const surface = SURFACES[theme].surface;
  let c = normalizeHex(hex) ?? BRAND;
  for (let i = 0; i < 12 && contrast(c, surface) < 2.6; i++) c = mix(c, theme === 'light' ? '#000000' : '#FFFFFF', 0.12);
  return c;
}

export interface Derived {
  base: string;
  accent: string;
  ink: string;
  tint: string; // fond de carte teintée
  tintStrong: string; // fond du bouton de carte
  heat: [string, string, string, string, string]; // niveaux 0–4
}

export function derive(hex: string, theme: ThemeName): Derived {
  const base = normalizeHex(hex) ?? BRAND;
  const { surface, empty } = SURFACES[theme];
  const accent = accentFor(base, theme);
  if (theme === 'dark') {
    const tint = mix(surface, base, 0.16);
    return {
      base,
      accent,
      ink: inkOn(base),
      tint,
      tintStrong: mix(surface, base, 0.3),
      heat: [mix(tint, '#FFFFFF', 0.07), mix(tint, base, 0.32), mix(tint, base, 0.55), mix(tint, base, 0.78), base],
    };
  }
  const tint = mix(surface, base, 0.1);
  return {
    base,
    accent,
    ink: inkOn(base),
    tint,
    tintStrong: mix(surface, base, 0.2),
    heat: [mix(empty, base, 0.04), mix(surface, accent, 0.3), mix(surface, accent, 0.52), mix(surface, accent, 0.76), accent],
  };
}

/** Variables CSS d'une couleur d'identité pour un thème donné. */
export function colorVars(hex: string, theme: ThemeName): Record<string, string> {
  const d = derive(hex, theme);
  return {
    '--c': d.base,
    '--c-accent': d.accent,
    '--c-ink': d.ink,
    '--c-tint': d.tint,
    '--c-tint-strong': d.tintStrong,
    '--c-h0': d.heat[0],
    '--c-h1': d.heat[1],
    '--c-h2': d.heat[2],
    '--c-h3': d.heat[3],
    '--c-h4': d.heat[4],
  };
}

/** Première couleur de la palette pas encore utilisée (sinon la moins utilisée). */
export function suggestColor(used: string[]): string {
  const counts = new Map(PALETTE.map((p) => [p.hex, 0]));
  for (const u of used) {
    const n = normalizeHex(u);
    if (n && counts.has(n)) counts.set(n, counts.get(n)! + 1);
  }
  let best = PALETTE[0].hex;
  let min = Infinity;
  for (const p of PALETTE) {
    const c = counts.get(p.hex)!;
    if (c < min) {
      min = c;
      best = p.hex;
    }
  }
  return best;
}
