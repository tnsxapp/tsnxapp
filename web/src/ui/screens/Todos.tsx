import { useRef, useState } from 'preact/hooks';
import { ArrowLeft, Check, Clock, ListTodo, Plus } from 'lucide-preact';
import { addDays, capitalize, formatShort, isHHMM, relativeDay } from '../../core/dates';
import { bucketTodos } from '../../core/todos';
import type { ISODate, Todo } from '../../core/types';
import { addTodo, deleteTodo, liveTodos, postponeTodo, today, toggleTodo, updateTodo } from '../../data/store';
import { closeSheet, goBack, openSheet } from '../router';
import { cv } from '../theme';
import { Sheet } from '../components/Sheet';
import { Empty, Field, Segmented } from '../components/basics';
import { ColorPicker } from '../components/Pickers';
import { toast } from '../toast';
import { LONG_PRESS_MS } from '../gestures';

// ——— Éditeur ———

type DateMode = 'today' | 'tomorrow' | 'pick' | 'later';

export function openTodoEditor(todo?: Todo, preset: ISODate | null = today.value) {
  openSheet(() => <TodoEditor todo={todo} preset={preset} />);
}

function TodoEditor({ todo, preset }: { todo?: Todo; preset: ISODate | null }) {
  const t = today.value;
  const initDate = todo ? todo.date : preset;
  const mode0: DateMode = initDate === null ? 'later' : initDate === t ? 'today' : initDate === addDays(t, 1) ? 'tomorrow' : 'pick';
  const [title, setTitle] = useState(todo?.title ?? '');
  const [mode, setMode] = useState<DateMode>(mode0);
  const [picked, setPicked] = useState<ISODate>(initDate && mode0 === 'pick' ? initDate : addDays(t, 2));
  const [hasTime, setHasTime] = useState(!!todo?.time);
  const [time, setTime] = useState(todo?.time ?? '18:00');
  const [note, setNote] = useState(todo?.note ?? '');
  const [color, setColor] = useState<string | null>(todo?.color ?? null);

  const date = mode === 'today' ? t : mode === 'tomorrow' ? addDays(t, 1) : mode === 'pick' ? picked : null;
  const submit = () => {
    if (!title.trim()) return;
    const input = { title, date, time: date && hasTime && isHHMM(time) ? time : null, note, color };
    if (todo) updateTodo(todo.id, input);
    else addTodo(input);
    toast(todo ? 'To-do mise à jour' : date ? `Ajoutée pour ${relativeDay(date, t)}` : 'Ajoutée à « Plus tard »', { tone: 'success' });
    closeSheet();
  };

  return (
    <Sheet
      title={todo ? 'Modifier la to-do' : 'Nouvelle to-do'}
      foot={
        <>
          {todo && (
            <button
              type="button"
              class="btn btn--danger"
              onClick={() => {
                closeSheet();
                deleteTodo(todo.id);
              }}
            >
              Supprimer
            </button>
          )}
          <button type="button" class="btn btn--primary grow" disabled={!title.trim()} onClick={submit}>
            {todo ? 'Enregistrer' : 'Ajouter'}
          </button>
        </>
      }
    >
      <div class="form">
        <input
          class="input"
          value={title}
          maxLength={120}
          placeholder="Que dois-tu faire ?"
          aria-label="Titre"
          onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          autoFocus={!todo}
        />
        <div class="field">
          <span class="field-label">Quand</span>
          <div class="chips">
            {(
              [
                ['today', "Aujourd'hui"],
                ['tomorrow', 'Demain'],
                ['pick', 'Choisir une date'],
                ['later', 'Plus tard'],
              ] as [DateMode, string][]
            ).map(([k, l]) => (
              <button type="button" key={k} class="chip" aria-pressed={mode === k} onClick={() => setMode(k)}>
                {l}
              </button>
            ))}
          </div>
          {mode === 'pick' && (
            <input
              class="input"
              type="date"
              value={picked}
              min={t}
              onInput={(e) => setPicked((e.target as HTMLInputElement).value || picked)}
            />
          )}
          {mode === 'later' && <div class="hint">Sans date : elle attend dans « Plus tard » jusqu'à ce que tu la planifies.</div>}
        </div>
        {date && (
          <div class="field">
            <div class="row">
              <span class="field-label grow">Heure (rappel)</span>
              <button
                type="button"
                class="switch"
                role="switch"
                aria-checked={hasTime}
                aria-label="Heure"
                onClick={() => setHasTime(!hasTime)}
              />
            </div>
            {hasTime && <input class="input" type="time" value={time} onInput={(e) => setTime((e.target as HTMLInputElement).value)} />}
          </div>
        )}
        <Field label="Note (optionnelle)">
          <textarea
            class="textarea"
            value={note}
            maxLength={500}
            placeholder="Détails…"
            onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          />
        </Field>
        <div class="field">
          <span class="field-label">Couleur</span>
          <ColorPicker value={color} onChange={setColor} allowNone />
        </div>
      </div>
    </Sheet>
  );
}

// ——— Options (appui long) ———

export function openTodoActions(todo: Todo) {
  const t = today.value;
  const act = (fn: () => void) => () => {
    closeSheet();
    fn();
  };
  openSheet(() => (
    <Sheet title={todo.title}>
      <div class="list">
        <button type="button" class="list-item" onClick={act(() => setTimeout(() => openTodoEditor(todo), 260))}>
          <span class="list-item__title">Modifier</span>
        </button>
        <button type="button" class="list-item" onClick={act(() => toggleTodo(todo.id))}>
          <span class="list-item__title">{todo.done ? 'Rouvrir' : 'Marquer comme faite'}</span>
        </button>
        {todo.date !== t && (
          <button type="button" class="list-item" onClick={act(() => (postponeTodo(todo.id, t), toast("Déplacée à aujourd'hui")))}>
            <span class="list-item__title">Aujourd'hui</span>
          </button>
        )}
        <button type="button" class="list-item" onClick={act(() => (postponeTodo(todo.id, addDays(t, 1)), toast('Reportée à demain')))}>
          <span class="list-item__title">Demain</span>
        </button>
        <button type="button" class="list-item" onClick={act(() => setTimeout(() => openTodoEditor(todo), 260))}>
          <span class="list-item__title">Choisir une date…</span>
        </button>
        {todo.date !== null && (
          <button type="button" class="list-item" onClick={act(() => (postponeTodo(todo.id, null), toast('Déplacée dans « Plus tard »')))}>
            <span class="list-item__title">Plus tard (sans date)</span>
          </button>
        )}
        <button type="button" class="list-item" style={{ color: 'var(--danger)' }} onClick={act(() => deleteTodo(todo.id))}>
          <span class="list-item__title">Supprimer</span>
        </button>
      </div>
    </Sheet>
  ));
}

// ——— Ligne (glisser à droite = fait, à gauche = demain, appui long = options) ———

export function TodoRow({ todo }: { todo: Todo }) {
  const t = today.value;
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; locked: boolean | null; long: boolean } | null>(null);
  const longTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [dx, setDx] = useState(0);
  const late = !!todo.date && todo.date < t && !todo.done;

  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, locked: null, long: false };
    // Appui long : options de la to-do (annulé dès que le doigt glisse).
    clearTimeout(longTimer.current);
    row.current?.classList.add('is-pressing');
    longTimer.current = setTimeout(() => {
      const d = drag.current;
      row.current?.classList.remove('is-pressing');
      if (!d || d.locked !== null) return;
      d.long = true;
      if (navigator.vibrate) navigator.vibrate(18);
      openTodoActions(todo);
    }, LONG_PRESS_MS);
  };
  const stopLong = () => {
    clearTimeout(longTimer.current);
    row.current?.classList.remove('is-pressing');
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (d.locked === null && Math.hypot(mx, my) > 8) {
      stopLong();
      d.locked = Math.abs(mx) > Math.abs(my);
      if (d.locked) row.current?.setPointerCapture(e.pointerId);
    }
    if (!d.locked) return;
    d.dx = Math.max(-120, Math.min(120, mx));
    setDx(d.dx);
  };
  const onUp = () => {
    stopLong();
    const d = drag.current;
    drag.current = null;
    if (!d || d.long) return;
    if (d.locked === null) {
      openTodoEditor(todo);
      return;
    }
    if (d.dx > 80) toggleTodo(todo.id);
    else if (d.dx < -80) {
      postponeTodo(todo.id, addDays(t, 1));
      toast('Reportée à demain');
    }
    setDx(0);
  };

  return (
    <div class={`todo${todo.done ? ' is-done' : ''}`} style={todo.color ? cv(todo.color) : undefined}>
      <div class="todo__actions" aria-hidden="true">
        <span class="left">{dx > 0 ? (todo.done ? 'Rouvrir' : 'Fait') : ''}</span>
        <span class="right">{dx < 0 ? 'Demain' : ''}</span>
      </div>
      <div
        ref={row}
        class={`todo__row${drag.current ? ' is-dragging' : ''}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onContextMenu={(e) => e.preventDefault()}
        onPointerCancel={() => {
          stopLong();
          drag.current = null;
          setDx(0);
        }}
      >
        <button
          type="button"
          class="todo__check"
          aria-label={todo.done ? `Rouvrir « ${todo.title} »` : `Terminer « ${todo.title} »`}
          onClick={() => {
            toggleTodo(todo.id);
            if (!todo.done && navigator.vibrate) navigator.vibrate(12);
          }}
        >
          {todo.done && <Check size={16} strokeWidth={3.2} />}
        </button>
        <div class="todo__text">
          <div class="todo__title">{todo.title}</div>
          {(todo.time || late || (todo.date && todo.date !== t) || todo.note) && (
            <div class="todo__meta">
              {late && <span class="late">En retard · {relativeDay(todo.date!, t)}</span>}
              {!late && todo.date && todo.date !== t && <span>{capitalize(relativeDay(todo.date, t))}</span>}
              {todo.time && (
                <span class="row" style={{ gap: 3 }}>
                  <Clock size={12} strokeWidth={2.6} />
                  {todo.time.replace(':', ' h ')}
                </span>
              )}
              {todo.note && <span class="ellipsis">{todo.note}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ——— Page complète ———

type Tab = 'today' | 'upcoming' | 'later' | 'done';

export function TodosScreen() {
  const t = today.value;
  const b = bucketTodos(liveTodos.value, t);
  const [tab, setTab] = useState<Tab>('today');
  const lists: Record<Tab, Todo[]> = {
    today: [...b.overdue, ...b.today, ...b.doneToday],
    upcoming: b.upcoming,
    later: b.later,
    done: b.done.slice(0, 60),
  };
  const list = lists[tab];
  const groups = new Map<string, Todo[]>();
  if (tab === 'upcoming') for (const x of list) groups.set(x.date!, [...(groups.get(x.date!) ?? []), x]);

  return (
    <main class="page page--sub">
      <header class="page-head">
        <button type="button" class="icon-btn" aria-label="Retour" onClick={() => goBack('/')}>
          <ArrowLeft size={20} strokeWidth={2.4} />
        </button>
        <h1 class="sub-title">To-do</h1>
        <button type="button" class="pill-btn" onClick={() => openTodoEditor(undefined, tab === 'later' ? null : t)}>
          Ajouter
          <span class="pill-btn__icon">
            <Plus size={18} strokeWidth={2.8} />
          </span>
        </button>
      </header>
      <Segmented
        label="Filtre"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'today', label: `Aujourd'hui${b.overdue.length + b.today.length ? ` · ${b.overdue.length + b.today.length}` : ''}` },
          { value: 'upcoming', label: 'À venir' },
          { value: 'later', label: 'Plus tard' },
          { value: 'done', label: 'Faites' },
        ]}
      />
      <p class="hint" style={{ margin: '12px 4px 14px' }}>
        Glisse vers la droite pour terminer, vers la gauche pour reporter à demain. Touche pour modifier.
      </p>
      {list.length === 0 ? (
        <Empty
          icon={<ListTodo size={28} />}
          title={tab === 'done' ? 'Rien de terminé pour l’instant' : 'Rien ici'}
          text={tab === 'later' ? 'Note ici ce que tu veux faire un jour, sans date précise.' : undefined}
        />
      ) : tab === 'upcoming' ? (
        <div class="stack">
          {[...groups.entries()].map(([d, items]) => (
            <div key={d}>
              <div class="section-head" style={{ marginTop: 8 }}>
                <h2 style={{ fontSize: 16 }}>{capitalize(relativeDay(d, t))}</h2>
                <span class="faint small">{formatShort(d)}</span>
              </div>
              <div class="todo-list">
                {items.map((x) => (
                  <TodoRow key={x.id} todo={x} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div class="todo-list">
          {list.map((x) => (
            <TodoRow key={x.id} todo={x} />
          ))}
        </div>
      )}
    </main>
  );
}
