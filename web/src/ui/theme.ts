import { computed, effect, signal } from '@preact/signals';
import { colorVars, type ThemeName } from '../core/colors';
import { settings } from '../data/store';
import { isNative, native } from '../platform/native';

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: light)') : null;
const systemLight = signal(media?.matches ?? false);
media?.addEventListener('change', (e) => (systemLight.value = e.matches));

export const themeName = computed<ThemeName>(() => {
  const pref = settings.value.theme;
  if (pref === 'light' || pref === 'dark') return pref;
  return systemLight.value ? 'light' : 'dark';
});

export const THEME_BG: Record<ThemeName, string> = { dark: '#09090B', light: '#F3F2EF' };

/** Applique le thème au document, à la barre d'état du navigateur et aux barres système Android. */
export function startTheme() {
  effect(() => {
    const t = themeName.value;
    document.documentElement.dataset.theme = t;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', THEME_BG[t]);
    try {
      localStorage.setItem('tsnx-theme', t); // lu par index.html avant le rendu (pas de flash)
    } catch {
      /* stockage indisponible : sans conséquence */
    }
    if (isNative()) void native.setSystemBars(t === 'dark', THEME_BG[t]).catch(() => {});
  });
}

/** Variables CSS d'une couleur d'identité pour le thème courant. */
export function cv(hex: string): Record<string, string> {
  return colorVars(hex, themeName.value);
}
