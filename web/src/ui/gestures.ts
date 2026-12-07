import { useRef } from 'preact/hooks';

/**
 * Appui long (≈ 0,45 s) : déclenche une action secondaire, avec une vibration de confirmation.
 * Le clic qui suit un appui long est neutralisé, pour ne jamais enchaîner deux actions.
 * Un déplacement du doigt (> 10 px) annule l'appui : le défilement reste naturel.
 *
 * `pick` permet la délégation : l'appui long ne vaut que si la cible est un élément voulu
 * (ex. une case de calendrier) ; il reçoit alors cet élément.
 */
export const LONG_PRESS_MS = 450;

export function useLongPress<T extends HTMLElement = HTMLElement>(
  onLong: (target: T) => void,
  opts: { pick?: (el: HTMLElement) => T | null; stopPropagation?: boolean } = {},
) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number; el: HTMLElement } | null>(null);

  const cancel = () => {
    clearTimeout(timer.current);
    origin.current?.el.classList.remove('is-pressing');
    origin.current = null;
  };

  return {
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return;
      const src = e.target as HTMLElement;
      const target = opts.pick ? opts.pick(src) : (e.currentTarget as T);
      if (!target) return;
      if (opts.stopPropagation) e.stopPropagation();
      fired.current = false;
      origin.current = { x: e.clientX, y: e.clientY, el: target };
      target.classList.add('is-pressing');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        fired.current = true;
        target.classList.remove('is-pressing');
        origin.current = null;
        if (navigator.vibrate) navigator.vibrate(18);
        onLong(target);
      }, LONG_PRESS_MS);
    },
    onPointerMove(e: PointerEvent) {
      const o = origin.current;
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onClickCapture(e: MouseEvent) {
      if (fired.current) {
        e.preventDefault();
        e.stopPropagation();
        fired.current = false;
      }
    },
    onContextMenu(e: MouseEvent) {
      // Pas de menu contextuel du navigateur ni de sélection de texte sur un appui long.
      e.preventDefault();
    },
  };
}
