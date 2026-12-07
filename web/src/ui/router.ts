import { signal } from '@preact/signals';
import type { VNode } from 'preact';

/**
 * Routage par ancre (#/…) + pile de feuilles glissantes intégrée à l'historique :
 * le bouton Retour (Android ou navigateur) ferme d'abord la feuille ouverte,
 * puis revient à l'onglet Accueil, puis quitte l'application.
 */

export type Route = '/' | '/habitudes' | '/sport' | '/sport/seance' | '/lecture' | '/progres' | '/montagne' | '/todo' | '/reglages';
export const TABS: Route[] = ['/', '/habitudes', '/sport', '/lecture', '/progres'];

function parse(): Route {
  const h = location.hash.replace(/^#/, '') || '/';
  const known: Route[] = ['/', '/habitudes', '/sport', '/sport/seance', '/lecture', '/progres', '/montagne', '/todo', '/reglages'];
  return (known.includes(h as Route) ? h : '/') as Route;
}

export const route = signal<Route>(typeof location !== 'undefined' ? parse() : '/');

export function navigate(to: Route) {
  if (to === route.value) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const fromTab = TABS.includes(route.value);
  const toTab = TABS.includes(to);
  // Onglets : on n'empile qu'une entrée depuis l'Accueil, pour que Retour y ramène.
  const replace = fromTab && toTab && route.value !== '/';
  const url = `#${to}`;
  if (replace) history.replaceState({ route: to }, '', url);
  else history.pushState({ route: to }, '', url);
  route.value = to;
  window.scrollTo(0, 0);
}

export function goBack(fallback: Route = '/') {
  if (history.state && (history.state as { route?: string }).route && history.length > 1) history.back();
  else navigate(fallback);
}

// ——— Feuilles ———

export interface SheetSpec {
  id: number;
  render: () => VNode;
  closing?: boolean;
  onClose?: () => void;
}

export const sheets = signal<SheetSpec[]>([]);
let sheetSeq = 1;

export function openSheet(render: () => VNode, onClose?: () => void): number {
  const id = sheetSeq++;
  sheets.value = [...sheets.value, { id, render, onClose }];
  history.pushState({ sheet: id, route: route.value }, '', location.href);
  return id;
}

/** Ferme la feuille du dessus (via l'historique, pour rester synchronisé avec Retour). */
export function closeSheet() {
  if (!sheets.value.length) return;
  const top = sheets.value[sheets.value.length - 1];
  if ((history.state as { sheet?: number } | null)?.sheet === top.id) history.back();
  else animateClose(top.id);
}

function animateClose(id: number) {
  const s = sheets.value.find((x) => x.id === id);
  if (!s || s.closing) return;
  sheets.value = sheets.value.map((x) => (x.id === id ? { ...x, closing: true } : x));
  setTimeout(() => {
    sheets.value = sheets.value.filter((x) => x.id !== id);
    s.onClose?.();
  }, 220);
}

/** Ferme toutes les feuilles (après une action qui change d'écran). */
export function closeAllSheets() {
  const n = sheets.value.filter((s) => !s.closing).length;
  if (!n) return;
  for (const s of sheets.value) animateClose(s.id);
  history.go(-n);
}

export function startRouter() {
  history.replaceState({ ...(history.state ?? {}), route: route.value }, '', location.href);
  window.addEventListener('popstate', (e) => {
    const st = (e.state ?? {}) as { sheet?: number };
    // Fermer les feuilles plus récentes que l'état atteint
    const open = sheets.value.filter((s) => !s.closing);
    for (const s of open) if (!st.sheet || s.id > st.sheet) animateClose(s.id);
    const r = parse();
    if (r !== route.value) {
      route.value = r;
      window.scrollTo(0, 0);
    }
  });
  window.addEventListener('hashchange', () => {
    const r = parse();
    if (r !== route.value) route.value = r;
  });
  // Bouton Retour Android (appelé par l'application native).
  window.tsnxOnBack = () => {
    if (sheets.value.some((s) => !s.closing)) {
      closeSheet();
      return true;
    }
    if (route.value !== '/') {
      if (history.length > 1) history.back();
      else navigate('/');
      return true;
    }
    return false;
  };
}
