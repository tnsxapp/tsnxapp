import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { X } from 'lucide-preact';
import { closeSheet, sheets } from '../router';

/** Hôte des feuilles glissantes (rendu en bas de l'application). */
export function SheetHost() {
  const list = sheets.value;
  useEffect(() => {
    document.body.style.overflow = list.length ? 'hidden' : '';
  }, [list.length]);
  return (
    <>
      {list.map((s) => (
        <div key={s.id} class={`sheet-root${s.closing ? ' is-closing' : ''}`}>
          <div class="sheet-backdrop" onClick={closeSheet} />
          {s.render()}
        </div>
      ))}
    </>
  );
}

/**
 * Feuille glissante : poignée, titre, contenu défilant, pied d'actions optionnel.
 * Glisser la poignée vers le bas ferme la feuille.
 */
export function Sheet({
  title,
  children,
  foot,
  headExtra,
  style,
}: {
  title: ComponentChildren;
  children: ComponentChildren;
  foot?: ComponentChildren;
  headExtra?: ComponentChildren;
  style?: Record<string, string>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return; // le bouton Fermer garde son clic
    drag.current = { y: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag.current || !ref.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    ref.current.style.transform = `translateY(${drag.current.dy}px)`;
    ref.current.style.transition = 'none';
  };
  const onUp = () => {
    if (!drag.current || !ref.current) return;
    const { dy } = drag.current;
    drag.current = null;
    ref.current.style.transition = '';
    ref.current.style.transform = '';
    if (dy > 90) closeSheet();
  };

  return (
    <div ref={ref} class="sheet" role="dialog" aria-modal="true" style={style}>
      <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ touchAction: 'none' }}>
        <div class="sheet__grab" />
        <div class="sheet__head">
          <h2 class="sheet__title">{title}</h2>
          {headExtra}
          <button type="button" class="icon-btn icon-btn--plain" aria-label="Fermer" onClick={closeSheet}>
            <X size={20} strokeWidth={2.4} />
          </button>
        </div>
      </div>
      <div class="sheet__body">{children}</div>
      {foot && <div class="sheet__foot">{foot}</div>}
    </div>
  );
}

/** Confirmation explicite pour les actions importantes. */
export function ConfirmSheet({
  title,
  text,
  confirm,
  danger,
  onConfirm,
}: {
  title: string;
  text: ComponentChildren;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Sheet
      title={title}
      foot={
        <>
          <button type="button" class="btn grow" onClick={closeSheet}>
            Annuler
          </button>
          <button
            type="button"
            class={`btn grow ${danger ? 'btn--danger' : 'btn--primary'}`}
            onClick={() => {
              closeSheet();
              onConfirm();
            }}
          >
            {confirm}
          </button>
        </>
      }
    >
      <div class="muted" style={{ lineHeight: 1.5 }}>
        {text}
      </div>
    </Sheet>
  );
}
