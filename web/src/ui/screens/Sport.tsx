import { useState } from 'preact/hooks';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronLeft, ChevronRight, Dumbbell, Flame, Play, Plus, Repeat, Trash } from 'lucide-preact';
import {
  addMonths,
  capitalize,
  dateRange,
  daysInMonth,
  formatLong,
  formatMonth,
  formatShort,
  relativeDay,
  startOfMonth,
  weekday,
  WEEKDAY_LETTERS,
} from '../../core/dates';
import {
  exerciseCount,
  formatSpec,
  gymStats,
  isComplete,
  isGymDay,
  isPresent,
  nextGymDay,
  nextProgram,
  sessionProgress,
  setCount,
} from '../../core/gym';
import { weeklySessions } from '../../core/stats';
import type { Exercise, ExerciseGroup, ExerciseSpec, ISODate, Program, WorkoutSession } from '../../core/types';
import { uid } from '../../core/ids';
import {
  clearSession,
  currentGymDays,
  deleteProgram,
  ensureSession,
  livePrograms,
  newProgramDraft,
  programs,
  saveProgram,
  sessionList,
  sessions,
  sessionsByDate,
  setGymDays,
  setGroupDone,
  setSetsDone,
  settings,
  switchSessionProgram,
  today,
  todayProgram,
  toggleExercise,
} from '../../data/store';
import { sessionId } from '../../core/gym';
import { closeSheet, goBack, navigate, openSheet } from '../router';
import { cv } from '../theme';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { DayChips, Empty, Field, PageHead, Ring, Stat, pct } from '../components/basics';
import { ColorPicker } from '../components/Pickers';
import { BarChart } from '../components/Charts';
import { toast, undoToast } from '../toast';
import { useLongPress } from '../gestures';

// ——— Écran Sport ———

export function SportScreen() {
  const t = today.value;
  const s = settings.value;
  const gym = gymStats(sessionList.value, s.gymDays, s.startDate, t);
  const isDay = isGymDay(s.gymDays, t);
  const session = sessionsByDate.value.get(t);
  const program = todayProgram.value;
  const prog = session ? sessionProgress(session) : null;
  const next = nextGymDay(s.gymDays, isDay ? t : t);
  const weeks = weeklySessions(sessionList.value, t, 12).map((w) => ({
    key: w.week,
    label: formatShort(w.week).replace('.', ''),
    value: w.value,
    title: `Semaine du ${formatShort(w.week)}`,
  }));
  const history = [...sessionList.value].filter(isPresent).reverse().slice(0, 12);

  return (
    <main class="page">
      <PageHead title="Sport" />

      <div class="session-hero" style={program ? cv(program.color) : undefined}>
        <div class="grow">
          <div class="card-kicker">
            {isDay ? "Aujourd'hui · jour de salle" : session ? "Aujourd'hui · séance bonus" : "Aujourd'hui · repos"}
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 2 }}>
            {program ? program.name : 'Aucune séance'}
          </div>
          <div style={{ opacity: 0.85, fontWeight: 600, fontSize: 14, marginTop: 2 }}>
            {prog
              ? isComplete(session)
                ? 'Séance terminée'
                : `${prog.done} sur ${prog.total} exercices`
              : program
                ? `${exerciseCount(program.groups)} exercices · ${program.groups.map((g) => g.name).join(', ')}`
                : 'Crée une séance pour commencer'}
          </div>
          {program && (
            <button type="button" class="start-btn" style={{ marginTop: 16 }} onClick={() => navigate('/sport/seance')}>
              {session ? (isComplete(session) ? 'Revoir la séance' : 'Continuer') : isDay ? 'Commencer' : 'Faire une séance quand même'}
              <span class="start-btn__go">
                <Play size={18} fill="currentColor" />
              </span>
            </button>
          )}
          {!isDay && !session && next && (
            <div style={{ marginTop: 10, fontSize: 13, fontWeight: 650, opacity: 0.85 }}>
              Prochain jour de salle : {relativeDay(next, t)}
            </div>
          )}
        </div>
        {prog && <Ring value={prog.ratio} size={84} stroke={8} label={`${Math.round(prog.ratio * 100)}%`} />}
      </div>

      <div class="stat-grid" style={{ marginTop: 12 }}>
        <Stat
          label="Série"
          icon={<Flame size={14} strokeWidth={2.6} style={{ color: 'var(--sport)' }} />}
          value={gym.streak}
          unit={gym.streak > 1 ? 'séances' : 'séance'}
          sub={`Record : ${gym.best}`}
        />
        <Stat
          label="Assiduité"
          value={pct(gym.attendance)}
          sub={gym.plannedElapsed ? `${gym.plannedAttended} sur ${gym.plannedElapsed} jours prévus` : 'Aucun jour prévu écoulé'}
        />
        <Stat
          label="Ce mois-ci"
          value={gym.thisMonth}
          unit={gym.thisMonth > 1 ? 'séances' : 'séance'}
          sub={`${gym.thisWeek} cette semaine`}
        />
        <Stat label="Total" value={gym.total} unit={gym.total > 1 ? 'séances' : 'séance'} />
      </div>

      <section class="section">
        <div class="section-head">
          <h2>Calendrier</h2>
        </div>
        <MonthCalendar />
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Jours de salle</h2>
        </div>
        <div class="card">
          <DayChips value={currentGymDays.value} onChange={(d) => setGymDays(d)} style={{ '--c': 'var(--sport)', '--c-ink': '#fff' }} />
          <p class="hint" style={{ marginTop: 12 }}>
            Les séances alternent automatiquement ({livePrograms.value.map((p) => p.name).join(' → ') || 'aucune séance'}). Un changement de
            jours s'applique à partir d'aujourd'hui.
          </p>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Programmes</h2>
          <button type="button" class="link" onClick={() => openProgramEditor(null)}>
            + Nouvelle séance
          </button>
        </div>
        <div class="stack">
          {livePrograms.value.length === 0 && (
            <div class="card">
              <Empty icon={<Dumbbell size={28} />} title="Aucun programme" text="Crée une séance et ses exercices." />
            </div>
          )}
          {livePrograms.value.map((p) => (
            <button
              type="button"
              key={p.id}
              class="card card--press"
              style={{ ...cv(p.color), textAlign: 'left' }}
              onClick={() => openProgramEditor(p.id)}
            >
              <div class="row">
                <span class="list-item__icon" style={{ background: 'var(--c)', color: 'var(--c-ink)' }}>
                  <Dumbbell size={19} strokeWidth={2.4} />
                </span>
                <div class="grow">
                  <div class="card-title">{p.name}</div>
                  <div class="muted small ellipsis">
                    {exerciseCount(p.groups)} exercices · {p.groups.map((g) => g.name).join(', ') || 'vide'}
                  </div>
                </div>
                {nextProgram(programs.value, sessionList.value, t)?.id === p.id && !sessionsByDate.value.get(t) && (
                  <span class="badge badge--brand">Prochaine</span>
                )}
                <ChevronRight size={18} class="faint" />
              </div>
            </button>
          ))}
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Séances par semaine</h2>
          <span class="faint small">12 semaines</span>
        </div>
        <div class="card">
          <BarChart data={weeks} color="var(--sport)" format={(v) => String(Math.round(v))} unit=" séance(s)" />
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Historique</h2>
        </div>
        {history.length === 0 ? (
          <p class="muted small" style={{ margin: '0 4px' }}>
            Tes séances apparaîtront ici. Elles sont conservées même si tu modifies tes programmes.
          </p>
        ) : (
          <div class="list">
            {history.map((s) => {
              const pg = sessionProgress(s);
              return (
                <button type="button" class="list-item" key={s.id} style={cv(s.color)} onClick={() => openSessionDetail(s.date)}>
                  <span
                    class="list-item__icon"
                    style={{
                      background: isComplete(s) ? 'var(--c)' : 'var(--surface-2)',
                      color: isComplete(s) ? 'var(--c-ink)' : 'var(--c-accent)',
                    }}
                  >
                    {isComplete(s) ? <Check size={18} strokeWidth={3} /> : <Dumbbell size={18} />}
                  </span>
                  <span class="grow">
                    <span class="list-item__title" style={{ display: 'block' }}>
                      {s.programName}
                    </span>
                    <span class="list-item__sub">{capitalize(relativeDay(s.date, t))}</span>
                  </span>
                  <span class="badge">
                    {pg.done}/{pg.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function MonthCalendar() {
  const t = today.value;
  const [month, setMonth] = useState(startOfMonth(t));
  const s = settings.value;
  const first = startOfMonth(month);
  const n = daysInMonth(month);
  const lead = weekday(first);
  const days = dateRange(first, `${month.slice(0, 7)}-${String(n).padStart(2, '0')}`);
  const byDate = sessionsByDate.value;
  return (
    <div class="card">
      <div class="row" style={{ marginBottom: 12 }}>
        <button type="button" class="icon-btn icon-btn--plain" aria-label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={20} />
        </button>
        <div class="grow" style={{ textAlign: 'center', fontWeight: 750 }}>
          {capitalize(formatMonth(month))}
        </div>
        <button type="button" class="icon-btn icon-btn--plain" aria-label="Mois suivant" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div class="month">
        {WEEKDAY_LETTERS.map((l, i) => (
          <div key={i} class="month__wd">
            {l}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`e${i}`} />
        ))}
        {days.map((d) => {
          const ses = byDate.get(d);
          const planned = isGymDay(s.gymDays, d);
          const present = isPresent(ses);
          const complete = isComplete(ses);
          const missed = planned && !present && d < t && d >= s.startDate;
          const cls = [
            'month__day',
            planned && 'is-planned',
            present && 'is-present',
            complete && 'is-complete',
            missed && 'is-missed',
            d === t && 'is-today',
          ]
            .filter(Boolean)
            .join(' ');
          const label = `${formatLong(d)}${complete ? ', séance terminée' : present ? ', séance commencée' : planned ? ', jour de salle' : ''}`;
          return present ? (
            <button type="button" key={d} class={cls} aria-label={label} onClick={() => openSessionDetail(d)}>
              {+d.slice(8)}
            </button>
          ) : (
            <div key={d} class={cls} aria-label={label}>
              {+d.slice(8)}
            </div>
          );
        })}
      </div>
      <div class="legend" style={{ justifyContent: 'center', marginTop: 14 }}>
        <span class="month__day is-complete" style={{ width: 14, height: 14 }} /> terminée
        <span class="month__day is-present" style={{ width: 14, height: 14, marginLeft: 8 }} /> commencée
        <span class="month__day is-planned" style={{ width: 14, height: 14, marginLeft: 8 }} /> prévue
      </div>
    </div>
  );
}

// ——— Séance en cours ———

function ExerciseRow({ ex, s, date, group }: { ex: Exercise; s: WorkoutSession | null; date: ISODate; group: ExerciseGroup }) {
  const done = !!s?.done.includes(ex.id);
  const total = setCount(ex.spec);
  const setsDone = s?.sets[ex.id] ?? 0;
  // Appui long sur la coche : tout le groupe d'un coup (ex. tout le cardio), annulable.
  const groupPress = useLongPress(() => {
    const before = s ? [...s.done] : [];
    const allDone = group.exercises.every((e) => s?.done.includes(e.id));
    setGroupDone(date, group.id, !allDone);
    undoToast(
      `${group.name} : ${group.exercises.length} exercice${group.exercises.length > 1 ? 's' : ''} ${allDone ? 'annulés' : 'validés'}`,
      () => {
        setGroupDone(date, group.id, false);
        for (const e of group.exercises) if (before.includes(e.id)) toggleExercise(date, e.id);
      },
    );
  });
  return (
    <div class={`ex${done ? ' is-done' : ''}`}>
      <button
        type="button"
        {...groupPress}
        class="ex__check long-pressable"
        aria-pressed={done}
        aria-label={`${ex.name} : ${done ? 'annuler' : 'valider'}`}
        onClick={() => {
          toggleExercise(date, ex.id);
          if (!done && navigator.vibrate) navigator.vibrate(12);
        }}
      >
        {done && <Check size={18} strokeWidth={3.2} class="check-burst" />}
      </button>
      <div class="grow">
        <div class="ex__name">{ex.name}</div>
        <div class="ex__spec">{formatSpec(ex.spec)}</div>
        {total > 1 && (
          <div class="sets" role="group" aria-label="Séries réalisées">
            {Array.from({ length: total }, (_, i) => (
              <button
                type="button"
                key={i}
                class={i < setsDone ? 'is-on' : ''}
                aria-label={`Série ${i + 1}`}
                aria-pressed={i < setsDone}
                onClick={() => setSetsDone(date, ex.id, i < setsDone ? i : i + 1)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SessionView({ date, embedded = false }: { date: ISODate; embedded?: boolean }) {
  const s = sessions.value.get(sessionId(date));
  const live = s && !s.deletedAt ? s : null;
  const program = live ? null : date === today.value ? todayProgram.value : nextProgram(programs.value, sessionList.value, date);
  const groups: ExerciseGroup[] = live ? live.groups : (program?.groups ?? []);
  const color = live ? live.color : (program?.color ?? '#FF5A1F');
  const prog = live ? sessionProgress(live) : { done: 0, total: exerciseCount(groups), ratio: 0 };

  return (
    <div style={cv(color)}>
      {!embedded && (
        <div class="session-hero">
          <Ring value={prog.ratio} size={92} stroke={9} label={`${Math.round(prog.ratio * 100)}%`} />
          <div class="grow">
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>
              {prog.done} sur {prog.total}
            </div>
            <div style={{ opacity: 0.85, fontWeight: 600 }}>
              {prog.done === prog.total && prog.total > 0
                ? 'Séance terminée, bravo'
                : `${prog.total - prog.done} exercice${prog.total - prog.done > 1 ? 's' : ''} restant${prog.total - prog.done > 1 ? 's' : ''}`}
            </div>
          </div>
        </div>
      )}
      {groups.length === 0 && <Empty icon={<Dumbbell size={28} />} title="Séance vide" text="Ajoute des exercices dans le programme." />}
      {groups.map((g) => {
        const done = g.exercises.filter((e) => live?.done.includes(e.id));
        const todo = g.exercises.filter((e) => !live?.done.includes(e.id));
        return (
          <div class="ex-group" key={g.id}>
            <div class="ex-group__title">
              {g.name}
              <span>
                {done.length}/{g.exercises.length}
              </span>
            </div>
            {[...todo, ...done].map((e) => (
              <ExerciseRow key={e.id} ex={e} s={live} date={date} group={g} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function SessionScreen() {
  const t = today.value;
  const s = sessionsByDate.value.get(t);
  const program = todayProgram.value;
  const choose = () =>
    openSheet(() => (
      <Sheet title="Choisir la séance">
        <div class="stack">
          {livePrograms.value.map((p) => (
            <button
              type="button"
              key={p.id}
              class="tpl"
              style={cv(p.color)}
              aria-pressed={program?.id === p.id}
              onClick={() => {
                const go = () => {
                  if (s) switchSessionProgram(t, p.id);
                  else ensureSession(t, p.id);
                  closeSheet();
                };
                if (s && s.done.length && s.programId !== p.id) {
                  openSheet(() => (
                    <ConfirmSheet
                      title="Changer de séance ?"
                      text={`Les ${s.done.length} exercice(s) déjà cochés de « ${s.programName} » seront effacés.`}
                      confirm="Changer"
                      onConfirm={() => {
                        switchSessionProgram(t, p.id);
                        closeSheet();
                      }}
                    />
                  ));
                } else go();
              }}
            >
              <span class="tpl__icon">
                <Dumbbell size={20} />
              </span>
              <span class="grow">
                <span class="list-item__title" style={{ display: 'block' }}>
                  {p.name}
                </span>
                <span class="list-item__sub">{p.groups.map((g) => g.name).join(', ')}</span>
              </span>
              <span class="tpl__check">{program?.id === p.id && <Check size={15} strokeWidth={3} />}</span>
            </button>
          ))}
        </div>
      </Sheet>
    ));

  return (
    <main class="page page--sub">
      <header class="page-head">
        <button type="button" class="icon-btn" aria-label="Retour" onClick={() => goBack('/sport')}>
          <ArrowLeft size={20} strokeWidth={2.4} />
        </button>
        <h1 class="sub-title">{program?.name ?? 'Séance'}</h1>
        {livePrograms.value.length > 1 && (
          <button type="button" class="pill-btn" onClick={choose}>
            Changer
            <span class="pill-btn__icon">
              <Repeat size={16} strokeWidth={2.6} />
            </span>
          </button>
        )}
      </header>
      {program || s ? (
        <SessionView date={t} />
      ) : (
        <Empty icon={<Dumbbell size={28} />} title="Aucun programme" text="Crée une séance dans l'onglet Sport." />
      )}
      {s && (
        <button type="button" class="btn btn--ghost btn--block" style={{ marginTop: 22 }} onClick={() => clearSession(t)}>
          Effacer la séance du jour
        </button>
      )}
    </main>
  );
}

/** Détail / correction d'une séance passée. */
export function openSessionDetail(date: ISODate) {
  openSheet(() => <SessionDetail date={date} />);
}

function SessionDetail({ date }: { date: ISODate }) {
  const s = sessions.value.get(sessionId(date));
  return (
    <Sheet
      title={
        <>
          {s?.programName ?? 'Séance'}
          <div class="muted" style={{ fontSize: 14, fontWeight: 600 }}>
            {capitalize(formatLong(date))}
          </div>
        </>
      }
      foot={
        s && !s.deletedAt ? (
          <button
            type="button"
            class="btn btn--danger btn--block"
            onClick={() => {
              closeSheet();
              clearSession(date);
            }}
          >
            Effacer cette séance
          </button>
        ) : undefined
      }
    >
      <p class="hint" style={{ marginBottom: 6 }}>
        Tu peux corriger une séance passée : la série et la montagne se mettent à jour.
      </p>
      <SessionView date={date} embedded />
    </Sheet>
  );
}

// ——— Éditeur de programme ———

/** `id = null` : nouvelle séance (enregistrée seulement à la validation). */
export function openProgramEditor(id: string | null) {
  openSheet(() => <ProgramEditor id={id} />);
}

type SpecKind = ExerciseSpec['kind'];

function specFrom(kind: SpecKind, prev: ExerciseSpec): ExerciseSpec {
  if (kind === prev.kind) return prev;
  switch (kind) {
    case 'sets':
      return { kind, sets: 4, reps: 12 };
    case 'duration':
      return { kind, min: 10 };
    case 'count':
      return { kind, value: 100, unit: 'répétitions' };
    case 'free':
      return { kind, text: formatSpec(prev) };
  }
}

function ExerciseEditor({
  ex,
  onChange,
  onRemove,
  onMove,
  first,
  last,
}: {
  ex: Exercise;
  onChange: (e: Exercise) => void;
  onRemove: () => void;
  onMove: (d: -1 | 1) => void;
  first: boolean;
  last: boolean;
}) {
  const s = ex.spec;
  const num = (v: string) => Math.max(0, parseInt(v) || 0);
  return (
    <div class="card" style={{ padding: 14, background: 'var(--surface-2)', boxShadow: 'none' }}>
      <div class="row">
        <input
          class="input grow"
          style={{ background: 'var(--surface)' }}
          value={ex.name}
          placeholder="Nom de l'exercice"
          aria-label="Nom de l'exercice"
          onInput={(e) => onChange({ ...ex, name: (e.target as HTMLInputElement).value })}
        />
        <button
          type="button"
          class="icon-btn icon-btn--plain"
          style={{ background: 'var(--surface)' }}
          aria-label="Monter"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp size={17} />
        </button>
        <button
          type="button"
          class="icon-btn icon-btn--plain"
          style={{ background: 'var(--surface)' }}
          aria-label="Descendre"
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowDown size={17} />
        </button>
      </div>
      <div class="chips" style={{ margin: '10px 0' }}>
        {(
          [
            ['sets', 'Séries'],
            ['duration', 'Durée'],
            ['count', 'Nombre'],
            ['free', 'Libre'],
          ] as [SpecKind, string][]
        ).map(([k, l]) => (
          <button
            type="button"
            key={k}
            class="chip"
            style={{ height: 32 }}
            aria-pressed={s.kind === k}
            onClick={() => onChange({ ...ex, spec: specFrom(k, s) })}
          >
            {l}
          </button>
        ))}
      </div>
      <div class="row" style={{ flexWrap: 'wrap' }}>
        {s.kind === 'sets' && (
          <>
            <input
              class="input"
              style={{ width: 74, background: 'var(--surface)' }}
              inputMode="numeric"
              value={s.sets}
              aria-label="Séries"
              onInput={(e) => onChange({ ...ex, spec: { ...s, sets: Math.min(12, num((e.target as HTMLInputElement).value)) } })}
            />
            <span class="muted">×</span>
            {s.reps === 'fail' ? (
              <span class="badge" style={{ height: 36 }}>
                échec
              </span>
            ) : (
              <input
                class="input"
                style={{ width: 74, background: 'var(--surface)' }}
                inputMode="numeric"
                value={s.reps}
                aria-label="Répétitions"
                onInput={(e) => onChange({ ...ex, spec: { ...s, reps: num((e.target as HTMLInputElement).value) } })}
              />
            )}
            <button
              type="button"
              class="chip"
              style={{ height: 34 }}
              aria-pressed={s.reps === 'fail'}
              onClick={() => onChange({ ...ex, spec: { ...s, reps: s.reps === 'fail' ? 12 : 'fail' } })}
            >
              Jusqu'à l'échec
            </button>
          </>
        )}
        {s.kind === 'duration' && (
          <>
            <input
              class="input"
              style={{ width: 74, background: 'var(--surface)' }}
              inputMode="numeric"
              value={s.min}
              aria-label="Minutes"
              onInput={(e) => onChange({ ...ex, spec: { ...s, min: num((e.target as HTMLInputElement).value) } })}
            />
            <span class="muted">à</span>
            <input
              class="input"
              style={{ width: 74, background: 'var(--surface)' }}
              inputMode="numeric"
              value={s.max ?? ''}
              placeholder="—"
              aria-label="Minutes max"
              onInput={(e) => onChange({ ...ex, spec: { ...s, max: num((e.target as HTMLInputElement).value) || undefined } })}
            />
            <span class="muted">min</span>
          </>
        )}
        {s.kind === 'count' && (
          <>
            <input
              class="input"
              style={{ width: 90, background: 'var(--surface)' }}
              inputMode="numeric"
              value={s.value}
              aria-label="Nombre"
              onInput={(e) => onChange({ ...ex, spec: { ...s, value: num((e.target as HTMLInputElement).value) } })}
            />
            <input
              class="input grow"
              style={{ background: 'var(--surface)' }}
              value={s.unit}
              placeholder="sauts, répétitions…"
              aria-label="Unité"
              onInput={(e) => onChange({ ...ex, spec: { ...s, unit: (e.target as HTMLInputElement).value } })}
            />
          </>
        )}
        {s.kind === 'free' && (
          <input
            class="input grow"
            style={{ background: 'var(--surface)' }}
            value={s.text}
            placeholder="Ex. 3 tours de circuit"
            aria-label="Consigne"
            onInput={(e) => onChange({ ...ex, spec: { ...s, text: (e.target as HTMLInputElement).value } })}
          />
        )}
        <button
          type="button"
          class="icon-btn icon-btn--plain"
          style={{ marginLeft: 'auto', background: 'var(--surface)', color: 'var(--danger)' }}
          aria-label="Supprimer l'exercice"
          onClick={onRemove}
        >
          <Trash size={17} />
        </button>
      </div>
    </div>
  );
}

function ProgramEditor({ id }: { id: string | null }) {
  const p0 = id ? programs.value.find((x) => x.id === id) : newProgramDraft(`Séance n°${livePrograms.value.length + 1}`, '#FF5A1F');
  const isNew = id === null;
  const [draft, setDraft] = useState<Program | null>(p0 ? JSON.parse(JSON.stringify(p0)) : null);
  if (!draft) return <Sheet title="Programme introuvable">{null}</Sheet>;
  const setGroups = (groups: ExerciseGroup[]) => setDraft({ ...draft, groups });
  const updGroup = (gi: number, g: ExerciseGroup) => setGroups(draft.groups.map((x, i) => (i === gi ? g : x)));
  const move = <T,>(arr: T[], i: number, d: number) => {
    const a = [...arr];
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  };
  const valid = draft.name.trim() && draft.groups.every((g) => g.name.trim() && g.exercises.every((e) => e.name.trim()));

  const save = () => {
    if (!valid) return;
    saveProgram({ ...draft, name: draft.name.trim() });
    toast('Programme enregistré', { tone: 'success' });
    closeSheet();
  };

  return (
    <Sheet
      title={isNew ? 'Nouvelle séance' : 'Modifier la séance'}
      foot={
        <>
          {!isNew && (
            <button
              type="button"
              class="btn btn--danger"
              onClick={() =>
                openSheet(() => (
                  <ConfirmSheet
                    title="Supprimer ce programme ?"
                    danger
                    confirm="Supprimer"
                    text="Les séances déjà faites restent dans ton historique et tes statistiques."
                    onConfirm={() => {
                      closeSheet();
                      deleteProgram(draft.id);
                    }}
                  />
                ))
              }
            >
              Supprimer
            </button>
          )}
          <button type="button" class="btn btn--primary grow" disabled={!valid} onClick={save}>
            Enregistrer
          </button>
        </>
      }
    >
      <div class="form">
        <Field label="Nom de la séance">
          <input
            class="input"
            value={draft.name}
            maxLength={40}
            onInput={(e) => setDraft({ ...draft, name: (e.target as HTMLInputElement).value })}
          />
        </Field>
        <div class="field">
          <span class="field-label">Couleur</span>
          <ColorPicker value={draft.color} onChange={(c) => setDraft({ ...draft, color: c ?? '#FF5A1F' })} />
        </div>
        <div class="notice">Les modifications s'appliquent aux prochaines séances. Les séances passées gardent les exercices du jour.</div>
        {draft.groups.map((g, gi) => (
          <div class="card" key={g.id} style={{ padding: 14 }}>
            <div class="row" style={{ marginBottom: 10 }}>
              <input
                class="input grow"
                value={g.name}
                placeholder="Groupe (ex. Pecs)"
                aria-label="Nom du groupe"
                onInput={(e) => updGroup(gi, { ...g, name: (e.target as HTMLInputElement).value })}
                style={{ fontWeight: 750 }}
              />
              <button
                type="button"
                class="icon-btn icon-btn--plain"
                aria-label="Monter le groupe"
                disabled={gi === 0}
                onClick={() => setGroups(move(draft.groups, gi, -1))}
              >
                <ArrowUp size={17} />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn--plain"
                aria-label="Descendre le groupe"
                disabled={gi === draft.groups.length - 1}
                onClick={() => setGroups(move(draft.groups, gi, 1))}
              >
                <ArrowDown size={17} />
              </button>
            </div>
            <div class="stack" style={{ gap: 8 }}>
              {g.exercises.map((e, ei) => (
                <ExerciseEditor
                  key={e.id}
                  ex={e}
                  first={ei === 0}
                  last={ei === g.exercises.length - 1}
                  onChange={(ne) => updGroup(gi, { ...g, exercises: g.exercises.map((x) => (x.id === e.id ? ne : x)) })}
                  onRemove={() => updGroup(gi, { ...g, exercises: g.exercises.filter((x) => x.id !== e.id) })}
                  onMove={(d) => updGroup(gi, { ...g, exercises: move(g.exercises, ei, d) })}
                />
              ))}
            </div>
            <div class="row" style={{ marginTop: 10 }}>
              <button
                type="button"
                class="btn btn--sm grow"
                onClick={() =>
                  updGroup(gi, { ...g, exercises: [...g.exercises, { id: uid(), name: '', spec: { kind: 'sets', sets: 4, reps: 12 } }] })
                }
              >
                <Plus size={16} /> Exercice
              </button>
              <button type="button" class="btn btn--sm btn--danger" onClick={() => setGroups(draft.groups.filter((_, i) => i !== gi))}>
                Retirer le groupe
              </button>
            </div>
          </div>
        ))}
        <button type="button" class="add-row" onClick={() => setGroups([...draft.groups, { id: uid(), name: '', exercises: [] }])}>
          <Plus size={18} /> Ajouter un groupe
        </button>
        {!valid && <div class="hint">Chaque groupe et chaque exercice doivent avoir un nom.</div>}
      </div>
    </Sheet>
  );
}
