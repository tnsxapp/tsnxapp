import { ChartNoAxesColumn, Dumbbell, House, LayoutGrid, BookOpen } from 'lucide-preact';
import { saveState } from '../../data/store';
import { navigate, route, type Route } from '../router';
import { dismissToast, toasts } from '../toast';

const ITEMS: { to: Route; label: string; Icon: typeof House }[] = [
  { to: '/', label: 'Accueil', Icon: House },
  { to: '/habitudes', label: 'Habitudes', Icon: LayoutGrid },
  { to: '/sport', label: 'Sport', Icon: Dumbbell },
  { to: '/lecture', label: 'Lecture', Icon: BookOpen },
  { to: '/progres', label: 'Progrès', Icon: ChartNoAxesColumn },
];

export function BottomNav() {
  const r = route.value;
  const active = r === '/sport/seance' ? '/sport' : r;
  if (r === '/todo' || r === '/reglages' || r === '/sport/seance' || r === '/montagne') return null;
  return (
    <nav class="nav" aria-label="Navigation principale">
      {ITEMS.map(({ to, label, Icon }) => (
        <button
          type="button"
          key={to}
          class="nav__item"
          aria-current={active === to ? 'page' : undefined}
          aria-label={label}
          onClick={() => navigate(to)}
        >
          <span class="nav__icon">
            <Icon size={21} strokeWidth={2.3} />
          </span>
          <span class="nav__label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function Toasts() {
  const list = toasts.value;
  if (!list.length) return null;
  return (
    <div class="toast-wrap" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} class={`toast${t.tone === 'error' ? ' toast--error' : ''}`}>
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              class="toast__action"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Indicateur discret visible seulement si un enregistrement est en échec. */
export function SaveIndicator() {
  if (saveState.value !== 'error') return null;
  return (
    <div class="saving-dot" role="alert">
      Non enregistré · nouvel essai
    </div>
  );
}
