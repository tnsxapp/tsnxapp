import { Check, ChevronRight, Dumbbell, MountainSnow, Plus, Settings as SettingsIcon } from 'lucide-preact';
import { capitalize, formatLong, relativeDay } from '../../core/dates';
import { encouragement } from '../../core/encouragement';
import { formatSpec, isComplete, isGymDay, nextGymDay, sessionProgress, allExercises } from '../../core/gym';
import { currentVersion, formatTarget, formatValue, isDoneOn, weekCount } from '../../core/habits';
import { bookProgress } from '../../core/reading';
import { bucketTodos } from '../../core/todos';
import type { Habit } from '../../core/types';
import {
  getHabitValue,
  liveBooks,
  liveTodos,
  logIndex,
  mountain,
  progress,
  sessionsByDate,
  settings,
  today,
  todayProgram,
  todayStatus,
  toggleExercise,
  yesterdayStatus,
} from '../../data/store';
import { HabitIcon } from '../icons';
import { navigate } from '../router';
import { cv } from '../theme';
import { Bar, LogoMark, Ring } from '../components/basics';
import { Mountain } from '../components/Mountain';
import { logHabit, quickLog } from './HabitSheets';
import { useLongPress } from '../gestures';
import { openBookEditor, openPageSheet } from './Reading';
import { openTodoEditor, TodoRow } from './Todos';
import { openHabitEditor } from './HabitSheets';

function greeting(name: string): string {
  const h = new Date().getHours();
  const base = h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
  return name ? `${base} ${name}` : base;
}

function SportCard() {
  const t = today.value;
  const s = settings.value;
  const program = todayProgram.value;
  const session = sessionsByDate.value.get(t);
  const gymDay = isGymDay(s.gymDays, t);
  const noDays = s.gymDays.length === 0 || s.gymDays[s.gymDays.length - 1].days.length === 0;

  if (noDays && !session) {
    return (
      <div class="sport-card">
        <div class="sport-card__head">
          <div class="sport-card__title">Sport</div>
          <span class="round-glass">
            <Dumbbell size={19} strokeWidth={2.4} />
          </span>
        </div>
        <p style={{ padding: '0 4px', fontWeight: 600, opacity: 0.9, fontSize: 14 }}>
          Choisis tes jours de salle pour que tes séances alternent automatiquement.
        </p>
        <button type="button" class="dash-pill" style={{ marginTop: 'auto' }} onClick={() => navigate('/sport')}>
          <span class="dash-pill__name">Choisir mes jours</span>
        </button>
      </div>
    );
  }

  if (!gymDay && !session) {
    const next = nextGymDay(s.gymDays, t);
    return (
      <button type="button" class="sport-card" style={{ textAlign: 'left' }} onClick={() => navigate('/sport')}>
        <div class="sport-card__head">
          <div class="sport-card__title">Jour de repos</div>
          <span class="round-glass">
            <Dumbbell size={19} strokeWidth={2.4} />
          </span>
        </div>
        <p style={{ padding: '0 4px', fontWeight: 600, opacity: 0.9, fontSize: 14 }}>Récupère bien. La salle ne compte pas aujourd'hui.</p>
        {next && program && (
          <div class="dash-pill" style={{ marginTop: 'auto' }}>
            <span class="grow">
              <span class="dash-pill__name" style={{ display: 'block' }}>
                {program.name}
              </span>
              <span class="dash-pill__spec">{capitalize(relativeDay(next, t))}</span>
            </span>
          </div>
        )}
      </button>
    );
  }

  const groups = session ? session.groups : (program?.groups ?? []);
  const doneIds = session?.done ?? [];
  const remaining = allExercises(groups).filter((e) => !doneIds.includes(e.id));
  const shown = remaining.slice(0, 2);
  const prog = session ? sessionProgress(session) : null;
  return (
    <div class="sport-card">
      <button
        type="button"
        class="sport-card__head"
        style={{ textAlign: 'left', color: 'inherit' }}
        onClick={() => navigate('/sport/seance')}
      >
        <div class="sport-card__title">
          {program?.name ?? session?.programName ?? 'Séance'}
          <div style={{ fontSize: 12, fontWeight: 650, opacity: 0.8, marginTop: 3 }}>
            {prog ? `${prog.done}/${prog.total} exercices` : `${allExercises(groups).length} exercices`}
          </div>
        </div>
        <span class="round-glass">
          <ChevronRight size={20} strokeWidth={2.6} />
        </span>
      </button>
      {isComplete(session) ? (
        <button type="button" class="dash-pill is-done" style={{ marginTop: 'auto' }} onClick={() => navigate('/sport/seance')}>
          <span class="dash-pill__check">
            <Check size={15} strokeWidth={3.2} />
          </span>
          <span class="dash-pill__name">Séance terminée</span>
        </button>
      ) : (
        shown.map((e, i) => (
          <button
            type="button"
            key={e.id}
            class="dash-pill"
            style={i === 0 ? { marginTop: 'auto' } : undefined}
            onClick={() => {
              toggleExercise(t, e.id);
              if (navigator.vibrate) navigator.vibrate(12);
            }}
            aria-label={`Valider ${e.name}`}
          >
            <span class="dash-pill__check" />
            <span class="grow" style={{ minWidth: 0 }}>
              <span class="dash-pill__name clamp-2" style={{ display: 'block' }}>
                {e.name}
              </span>
              <span class="dash-pill__spec">{formatSpec(e.spec)}</span>
            </span>
          </button>
        ))
      )}
    </div>
  );
}

function ReadingCardMini() {
  const reading = liveBooks.value.filter((b) => b.status === 'reading');
  const b = reading[0];
  if (!b) {
    return (
      <div class="read-card">
        <div class="read-card__kicker">Lecture</div>
        <div class="read-card__title">Quel livre lis-tu en ce moment ?</div>
        <button type="button" class="start-btn" onClick={() => openBookEditor()}>
          Ajouter
          <span class="start-btn__go">
            <Plus size={18} strokeWidth={2.8} />
          </span>
        </button>
      </div>
    );
  }
  const p = bookProgress(b);
  return (
    <div class="read-card">
      <button type="button" class="read-card__kicker" style={{ textAlign: 'left', color: 'inherit' }} onClick={() => navigate('/lecture')}>
        En cours · {Math.round(p * 100)} %{reading.length > 1 ? ` · +${reading.length - 1}` : ''}
      </button>
      <button
        type="button"
        class="read-card__title clamp-3"
        style={{ textAlign: 'left', color: 'inherit' }}
        onClick={() => navigate('/lecture')}
      >
        {b.title}
      </button>
      <div style={{ padding: '0 4px' }}>
        <Bar value={p} color="#121214" track="rgba(18,18,20,0.15)" height={6} />
      </div>
      <button type="button" class="start-btn" onClick={() => openPageSheet(b.id)}>
        Page {b.currentPage}
        <span class="start-btn__go">
          <Plus size={18} strokeWidth={2.8} />
        </span>
      </button>
    </div>
  );
}

function ObjectiveRow({ h }: { h: Habit }) {
  const t = today.value;
  const idx = logIndex.value;
  const done = isDoneOn(h, idx, t);
  const val = getHabitValue(h.id, t);
  const v = currentVersion(h);
  const weekly = v.schedule.type === 'weekly';
  const quick = h.kind !== 'check' && h.kind !== 'text';
  const valuePress = useLongPress(() => quickLog(h, t));
  const sub = weekly
    ? `${weekCount(h, idx, t)} sur ${v.schedule.type === 'weekly' ? v.schedule.times : 0} cette semaine`
    : val !== undefined && h.kind !== 'check'
      ? formatValue(h, val) + (v.target && !done ? ` · objectif ${formatTarget(h, v.target)}` : '')
      : v.target
        ? `Objectif ${formatTarget(h, v.target)}`
        : h.category;
  return (
    <div class={`tl-item${done ? ' is-done' : ''}`} style={cv(h.color)}>
      <div class="tl-dot">
        <div class="tl-dot__inner">
          {done ? <Check size={20} strokeWidth={3} class="check-burst" /> : <HabitIcon name={h.icon} size={19} />}
        </div>
      </div>
      <button type="button" class="tl-body" onClick={() => logHabit(h, t)}>
        <div class="tl-title">{h.name}</div>
        <div class="tl-sub">{sub}</div>
      </button>
      {done ? (
        <button type="button" class="now-btn now-btn--done" aria-label={`${h.name} : modifier`} onClick={() => logHabit(h, t)}>
          <Check size={18} strokeWidth={3} />
        </button>
      ) : (
        <button
          type="button"
          class={`now-btn${h.kind === 'check' ? '' : ' now-btn--value long-pressable'}`}
          {...(quick ? valuePress : {})}
          onClick={() => logHabit(h, t)}
        >
          {h.kind === 'check' ? 'Fait' : 'Saisir'}
        </button>
      )}
    </div>
  );
}

function GymRow() {
  const t = today.value;
  const session = sessionsByDate.value.get(t);
  const program = todayProgram.value;
  const done = isComplete(session);
  const prog = session ? sessionProgress(session) : null;
  return (
    <div class={`tl-item${done ? ' is-done' : ''}`} style={cv(program?.color ?? '#FF5A1F')}>
      <div class="tl-dot">
        <div class="tl-dot__inner">{done ? <Check size={20} strokeWidth={3} /> : <Dumbbell size={19} />}</div>
      </div>
      <button type="button" class="tl-body" onClick={() => navigate('/sport/seance')}>
        <div class="tl-title">{program?.name ?? 'Séance'}</div>
        <div class="tl-sub">{prog ? `${prog.done} sur ${prog.total} exercices` : 'Salle · tous les exercices à cocher'}</div>
      </button>
      <button
        type="button"
        class={done ? 'now-btn now-btn--done' : 'now-btn now-btn--value'}
        onClick={() => navigate('/sport/seance')}
        aria-label="Ouvrir la séance"
      >
        {done ? <Check size={18} strokeWidth={3} /> : prog?.done ? 'Continuer' : 'Ouvrir'}
      </button>
    </div>
  );
}

export function HomeScreen() {
  const t = today.value;
  const s = settings.value;
  const st = todayStatus.value;
  const m = mountain.value;
  const p = progress.value;
  const enc = encouragement(st, yesterdayStatus.value, m, t);
  const todos = bucketTodos(liveTodos.value, t);
  const habitsToday = st.objectives.filter((o) => o.type === 'habit');
  const gymToday = st.objectives.some((o) => o.type === 'gym');
  const ratio = st.required ? st.done / st.required : 0;
  const openTodos = [...todos.overdue, ...todos.today];

  return (
    <main class="page">
      <header class="hello">
        <div class="hello__avatar" aria-hidden="true">
          <LogoMark size={34} />
        </div>
        <div class="grow">
          <div class="hello__kicker">{greeting(s.name)}</div>
          <h1 class="hello__date">{capitalize(formatLong(t))}</h1>
        </div>
        <button type="button" class="icon-btn" aria-label="Réglages" onClick={() => navigate('/reglages')}>
          <SettingsIcon size={20} strokeWidth={2.3} />
        </button>
      </header>

      <div class="card day-banner" style={{ marginBottom: 12 }}>
        <div class="day-banner__n">
          {p.state === 'before' ? (
            'Bientôt'
          ) : p.state === 'finished' ? (
            '365 / 365'
          ) : (
            <>
              Jour <b>{p.day}</b>
              <span class="muted"> / 365</span>
            </>
          )}
        </div>
        <div class="grow">
          <Bar value={p.ratio} />
        </div>
        <div class="muted small" style={{ whiteSpace: 'nowrap', fontWeight: 650 }}>
          {p.state === 'before' ? `Début ${relativeDay(s.startDate, t)}` : p.state === 'finished' ? 'Terminé' : `${p.remaining} j restants`}
        </div>
      </div>

      <div class="duo">
        <SportCard />
        <ReadingCardMini />
      </div>

      <button
        type="button"
        class="card card--inverse card--press focus-card"
        style={{ marginTop: 12, width: '100%', textAlign: 'left' }}
        onClick={() => navigate('/progres')}
      >
        <div class="focus-card__badge">
          <MountainSnow size={30} strokeWidth={2.2} />
        </div>
        <div class="grow">
          <div class="focus-card__title">{enc.title}</div>
          <div class="focus-card__sub muted clamp-2">
            {st.required ? (st.perfect ? `Palier ${m.steps} sur ${m.summit}` : enc.body) : enc.body}
          </div>
        </div>
        {st.required > 0 && (
          <Ring
            value={ratio}
            size={66}
            stroke={6}
            label={`${Math.round(ratio * 100)}%`}
            track="color-mix(in srgb, currentColor 14%, transparent)"
            fontSize={15}
          />
        )}
      </button>

      <section class="section">
        <div class="section-head">
          <h2>Aujourd'hui</h2>
          <button type="button" class="link" onClick={() => navigate('/habitudes')}>
            Habitudes
          </button>
        </div>
        {habitsToday.length === 0 && !gymToday ? (
          <button type="button" class="add-row" onClick={() => openHabitEditor()}>
            <Plus size={18} /> Crée ta première habitude pour commencer à grimper
          </button>
        ) : (
          <div class="timeline">
            {gymToday && <GymRow />}
            {habitsToday.map((o) => (o.type === 'habit' ? <ObjectiveRow key={o.habit.id} h={o.habit} /> : null))}
          </div>
        )}
      </section>

      <section class="section">
        <div class="section-head">
          <h2>À faire</h2>
          <button type="button" class="link" onClick={() => navigate('/todo')}>
            Tout voir{todos.later.length + todos.upcoming.length ? ` · ${todos.later.length + todos.upcoming.length} à venir` : ''}
          </button>
        </div>
        <div class="todo-list">
          {openTodos.map((x) => (
            <TodoRow key={x.id} todo={x} />
          ))}
          {todos.doneToday.slice(0, 3).map((x) => (
            <TodoRow key={x.id} todo={x} />
          ))}
          <button type="button" class="add-row" onClick={() => openTodoEditor()}>
            <Plus size={18} /> Ajouter une to-do
          </button>
        </div>
      </section>

      <button
        type="button"
        class="card card--press mini-mtn"
        style={{ marginTop: 26, width: '100%', textAlign: 'left' }}
        onClick={() => navigate('/progres')}
      >
        <Mountain steps={m.steps} compact />
        <div class="mini-mtn__body">
          <div class="card-kicker muted">La montagne</div>
          <div class="card-title" style={{ fontSize: 20 }}>
            Palier {m.steps}
            <span class="muted" style={{ fontWeight: 650 }}>
              {' '}
              / {m.summit}
            </span>
          </div>
          <div class="muted small">
            {m.reached ? 'Sommet atteint' : `Prochain camp dans ${m.toNextCamp} palier${m.toNextCamp > 1 ? 's' : ''}`}
          </div>
        </div>
        <ChevronRight size={20} class="faint" style={{ marginRight: 16 }} />
      </button>
    </main>
  );
}
