import { signal } from '@preact/signals';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
  duration: number;
}

export const toasts = signal<Toast[]>([]);
let next = 1;

export function toast(text: string, opts: Partial<Omit<Toast, 'id' | 'text'>> = {}): number {
  const t: Toast = {
    id: next++,
    text,
    tone: opts.tone ?? 'info',
    action: opts.action,
    duration: opts.duration ?? (opts.action ? 5000 : 2600),
  };
  // Un seul toast à la fois : le plus récent remplace le précédent (lisible, pas d'empilement).
  toasts.value = [t];
  if (t.duration > 0) setTimeout(() => dismissToast(t.id), t.duration);
  return t.id;
}

export function dismissToast(id: number) {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

/** Toast avec « Annuler » pour toute action destructive. */
export function undoToast(text: string, undo: () => void) {
  toast(text, { action: { label: 'Annuler', run: undo }, duration: 6000 });
}
