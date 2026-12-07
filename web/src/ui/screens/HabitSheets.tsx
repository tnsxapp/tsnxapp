import { useState } from 'preact/hooks';
import { Archive, ChartNoAxesColumn, Flame, Pencil, RotateCcw, Trash } from 'lucide-preact';
import {
  addDays,
  dateRange,
  formatDuration,
  formatShort,
  hhmmToMinutes,
  isHHMM,
  nowHHMM,
  relativeDay,
  spanMinutes,
  capitalize,
  formatLong,
  startOfWeek,
} from '../../core/dates';
import {
  averageTimeLabel,
  currentVersion,
  formatSchedule,
  formatTarget,
  formatValue,
  habitEnd,
  habitStart,
  habitStats,
  isDue,
  isDoneOn,
  isActiveOn,
  isFinished,
  isTimeRange,
  isWeekly,
  meetsTarget,
  numericValue,
  versionAt,
  weekCount,
} from '../../core/habits';
import type { Habit, HabitKind, HabitValue, ISODate, Schedule, Target, Weekday } from '../../core/types';
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  getHabitValue,
  habitLogs,
  habits,
  liveHabits,
  logIndex,
  progress,
  resumeHabit,
  setHabitValue,
  today,
  toggleHabitCheck,
  updateHabit,
  type HabitInput,
} from '../../data/store';
import { HABIT_TEMPLATES } from '../../data/seed';
import { PALETTE, suggestColor } from '../../core/colors';
import { closeSheet, openSheet } from '../router';
import { cv } from '../theme';
import { HabitIcon } from '../icons';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { DayChips, Field, Segmented, Stat, Switch, pct } from '../components/basics';
import { ColorPicker, IconPicker } from '../components/Pickers';
import { LineChart } from '../components/Charts';
import { Calendar, habitCell } from '../components/Heatmaps';
import { toast, undoToast } from '../toast';

// ——— Action principale : cocher ou saisir ———

export function logHabit(h: Habit, date: ISODate) {
  if (h.kind === 'check') {
    const was = getHabitValue(h.id, date) === true;
    toggleHabitCheck(h.id, date);
    if (!was && navigator.vibrate) navigator.vibrate(12);
    return;
  }
  openSheet(() => <HabitLogSheet habitId={h.id} date={date} />);
}

// ——— Appuis longs ———

/** Appui long sur une case du calendrier : corriger ce jour-là. */
export function correctDay(h: Habit, date: ISODate): void {
  const t = today.value;
  if (date > t) {
    toast("Ce jour n'est pas encore arrivé");
    return;
  }
  if (!isActiveOn(h, date)) {
    toast('Ce jour est hors de la période de suivi');
    return;
  }
  if (h.kind !== 'check') {
    openSheet(() => <HabitLogSheet habitId={h.id} date={date} />);
    return;
  }
  const was = getHabitValue(h.id, date) === true;
  toggleHabitCheck(h.id, date);
  const label = date === t ? "aujourd'hui" : formatLong(date);
  undoToast(`${h.name} : ${was ? 'annulé' : 'validé'} pour ${label}`, () => toggleHabitCheck(h.id, date));
}

/** Dernière valeur saisie avant `date`, sinon la valeur cible. */
function lastValue(h: Habit, date: ISODate): { value: HabitValue; from: 'last' | 'target' } | null {
  let best: { date: ISODate; value: HabitValue } | null = null;
  for (const l of habitLogs.value.values()) {
    if (l.habitId !== h.id || l.deletedAt || l.date >= date) continue;
    if (!best || l.date > best.date) best = { date: l.date, value: l.value };
  }
  if (best) return { value: best.value, from: 'last' };
  const target = versionAt(h, date)?.target;
  if (!target) return null;
  if (h.kind === 'number' && typeof target.value === 'number') return { value: target.value, from: 'target' };
  if (h.kind === 'time' && typeof target.value === 'string') return { value: target.value, from: 'target' };
  return null;
}

/** Appui long sur « Saisir » : reprend la dernière valeur (ou la cible), annulable. */
export function quickLog(h: Habit, date: ISODate): void {
  if (h.kind === 'check' || h.kind === 'text') {
    logHabit(h, date);
    return;
  }
  const v = lastValue(h, date);
  if (!v) {
    openSheet(() => <HabitLogSheet habitId={h.id} date={date} />);
    return;
  }
  const previous = getHabitValue(h.id, date);
  setHabitValue(h.id, date, v.value);
  undoToast(`${h.name} : ${formatValue(h, v.value)} (${v.from === 'last' ? 'comme la dernière fois' : 'objectif'})`, () =>
    setHabitValue(h.id, date, previous ?? null),
  );
}

/** Appui long sur une carte : options de l'habitude. */
export function openHabitActions(h: Habit) {
  const finished = isFinished(h, today.value);
  openSheet(() => (
    <Sheet title={h.name}>
      <div class="list" style={cv(h.color)}>
        <button
          type="button"
          class="list-item"
          onClick={() => {
            closeSheet();
            setTimeout(() => openHabitDetail(h.id), 260);
          }}
        >
          <span class="list-item__icon">
            <ChartNoAxesColumn size={19} />
          </span>
          <span class="list-item__title">Voir la fiche et les statistiques</span>
        </button>
        <button
          type="button"
          class="list-item"
          onClick={() => {
            closeSheet();
            setTimeout(() => openHabitEditor(h), 260);
          }}
        >
          <span class="list-item__icon">
            <Pencil size={19} />
          </span>
          <span class="list-item__title">Modifier</span>
        </button>
        <button
          type="button"
          class="list-item"
          onClick={() => {
            closeSheet();
            if (finished) resumeHabit(h.id);
            else archiveHabit(h.id);
          }}
        >
          <span class="list-item__icon">{finished ? <RotateCcw size={19} /> : <Archive size={19} />}</span>
          <span class="list-item__title">{finished ? 'Reprendre le suivi' : "Archiver (garder l'historique)"}</span>
        </button>
        <button
          type="button"
          class="list-item"
          style={{ color: 'var(--danger)' }}
          onClick={() => {
            closeSheet();
            setTimeout(
              () =>
                openSheet(() => (
                  <ConfirmSheet
                    title="Supprimer avec l'historique ?"
                    danger
                    confirm="Supprimer"
                    text={
                      <>
                        « {h.name} » et toutes ses saisies seront retirées. Pour arrêter le suivi en gardant le passé, choisis plutôt
                        Archiver.
                      </>
                    }
                    onConfirm={() => deleteHabit(h.id)}
                  />
                )),
              260,
            );
          }}
        >
          <span class="list-item__icon" style={{ color: 'var(--danger)' }}>
            <Trash size={19} />
          </span>
          <span class="list-item__title">Supprimer</span>
        </button>
      </div>
    </Sheet>
  ));
}

// ——— Saisie d'une valeur ———

function HabitLogSheet({ habitId, date }: { habitId: string; date: ISODate }) {
  const h = habits.value.find((x) => x.id === habitId);
  const existing = h ? getHabitValue(habitId, date) : undefined;
  const target = h ? (versionAt(h, date)?.target ?? null) : null;
  const [num, setNum] = useState<string>(typeof existing === 'number' ? String(existing) : '');
  const [time, setTime] = useState<string>(typeof existing === 'string' && isHHMM(existing) ? existing : nowHHMM());
  const [start, setStart] = useState<string>(isTimeRange(existing) ? existing.start : '23:00');
  const [end, setEnd] = useState<string>(isTimeRange(existing) ? existing.end : '07:00');
  const [text, setText] = useState<string>(typeof existing === 'string' ? existing : '');
  if (!h) return <Sheet title="Habitude introuvable">{null}</Sheet>;

  const save = (value: Parameters<typeof setHabitValue>[2]) => {
    setHabitValue(h.id, date, value);
    closeSheet();
  };
  const when = date === today.value ? '' : ` · ${relativeDay(date, today.value)}`;
  const step = h.unit === 'L' ? 0.25 : 1;
  const numValue = num.trim() === '' ? null : Number(num.replace(',', '.'));
  const numOk = numValue !== null && Number.isFinite(numValue);

  let body;
  let onSave: (() => void) | null = null;
  switch (h.kind) {
    case 'number':
      body = (
        <div class="form">
          <div class="stepper">
            <button
              type="button"
              class="icon-btn icon-btn--plain"
              aria-label="Moins"
              onClick={() => setNum(String(Math.max(0, +((numValue ?? 0) - step).toFixed(2))))}
            >
              −
            </button>
            <input
              class="input input--big grow"
              inputMode="decimal"
              value={num}
              placeholder="0"
              aria-label={h.name}
              onInput={(e) => setNum((e.target as HTMLInputElement).value)}
              autoFocus
            />
            <button
              type="button"
              class="icon-btn icon-btn--plain"
              aria-label="Plus"
              onClick={() => setNum(String(+((numValue ?? 0) + step).toFixed(2)))}
            >
              +
            </button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            {h.unit && <span class="muted">{h.unit}</span>}
            {target && typeof target.value === 'number' && (
              <button type="button" class="chip" onClick={() => setNum(String(target.value))}>
                Objectif {formatTarget(h, target)}
              </button>
            )}
          </div>
        </div>
      );
      onSave = numOk ? () => save(numValue!) : null;
      break;
    case 'time':
      body = (
        <div class="form">
          <input
            class="input input--big"
            type="time"
            value={time}
            onInput={(e) => setTime((e.target as HTMLInputElement).value)}
            aria-label="Heure"
          />
          <div class="row" style={{ justifyContent: 'center' }}>
            <button type="button" class="chip" onClick={() => setTime(nowHHMM())}>
              Maintenant
            </button>
            {target && <span class="muted small">Objectif : {formatTarget(h, target)}</span>}
          </div>
        </div>
      );
      onSave = isHHMM(time) ? () => save(time) : null;
      break;
    case 'timeRange': {
      const ok = isHHMM(start) && isHHMM(end);
      const dur = ok ? spanMinutes(start, end) : 0;
      const hit = ok && meetsTarget(h, { start, end }, target);
      body = (
        <div class="form">
          <div class="grid-2">
            <Field label="Coucher (la veille)">
              <input class="input" type="time" value={start} onInput={(e) => setStart((e.target as HTMLInputElement).value)} />
            </Field>
            <Field label="Réveil">
              <input class="input" type="time" value={end} onInput={(e) => setEnd((e.target as HTMLInputElement).value)} />
            </Field>
          </div>
          <div class="card" style={{ ...cv(h.color), textAlign: 'center', background: 'var(--c-tint)' }}>
            <div class="stat__value">{ok ? formatDuration(dur) : '—'}</div>
            <div class="muted small">
              {target
                ? hit
                  ? `Objectif ${formatTarget(h, target)} atteint`
                  : `Objectif : ${formatTarget(h, target)}`
                : 'Durée calculée automatiquement'}
            </div>
          </div>
        </div>
      );
      onSave = ok ? () => save({ start, end }) : null;
      break;
    }
    case 'text':
      body = (
        <textarea
          class="textarea"
          value={text}
          placeholder="Écris ici…"
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          aria-label={h.name}
          autoFocus
        />
      );
      onSave = text.trim() ? () => save(text.trim()) : null;
      break;
    case 'choice':
      body = (
        <div class="chips">
          {h.choices.map((c) => (
            <button
              type="button"
              key={c}
              class="chip"
              aria-pressed={existing === c}
              onClick={() => save(c)}
              style={{ height: 46, fontSize: 15 }}
            >
              {c}
            </button>
          ))}
        </div>
      );
      break;
    default:
      body = null;
  }

  return (
    <Sheet
      title={
        <span class="row" style={cv(h.color)}>
          <span style={{ color: 'var(--c-accent)' }}>
            <HabitIcon name={h.icon} size={22} />
          </span>
          <span class="ellipsis">
            {h.name}
            <span class="muted" style={{ fontWeight: 600, fontSize: 15 }}>
              {when}
            </span>
          </span>
        </span>
      }
      foot={
        h.kind === 'choice' ? (
          existing !== undefined ? (
            <button type="button" class="btn btn--block" onClick={() => save(null)}>
              Effacer la saisie
            </button>
          ) : undefined
        ) : (
          <>
            {existing !== undefined && (
              <button type="button" class="btn" onClick={() => save(null)}>
                Effacer
              </button>
            )}
            <button type="button" class="btn btn--primary grow" disabled={!onSave} onClick={() => onSave?.()}>
              Enregistrer
            </button>
          </>
        )
      }
    >
      {body}
    </Sheet>
  );
}

// ——— Création / modification ———

const KINDS: { value: HabitKind; label: string; hint: string }[] = [
  { value: 'check', label: 'Case à cocher', hint: 'Fait / pas fait' },
  { value: 'number', label: 'Nombre', hint: 'Litres, pages, minutes…' },
  { value: 'time', label: 'Heure', hint: 'Heure du coucher, du réveil…' },
  { value: 'timeRange', label: 'Plage horaire', hint: 'Début et fin, durée calculée (sommeil)' },
  { value: 'text', label: 'Texte libre', hint: 'Une note, un ressenti' },
  { value: 'choice', label: 'Choix', hint: 'Options prédéfinies' },
];

const CATEGORY_SUGGESTIONS = ['Sommeil', 'Alimentation', 'Discipline', 'Santé', 'Sport', 'Lecture'];

type ScheduleType = Schedule['type'];

export function openHabitEditor(habit?: Habit) {
  openSheet(() => <HabitEditor habit={habit} />);
}

function HabitEditor({ habit }: { habit?: Habit }) {
  const t = today.value;
  const v = habit ? currentVersion(habit) : null;
  const usedColors = liveHabits.value.map((h) => h.color);
  const [name, setName] = useState(habit?.name ?? '');
  const [icon, setIcon] = useState(habit?.icon ?? 'check');
  const [color, setColor] = useState(habit?.color ?? suggestColor(usedColors));
  const [category, setCategory] = useState(habit?.category ?? 'Discipline');
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'check');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [choices, setChoices] = useState<string[]>(habit?.choices ?? []);
  const [choiceDraft, setChoiceDraft] = useState('');
  const [sType, setSType] = useState<ScheduleType>(v?.schedule.type ?? 'daily');
  const [days, setDays] = useState<Weekday[]>(v?.schedule.type === 'weekdays' ? v.schedule.days : [0, 1, 2, 3, 4]);
  const [every, setEvery] = useState(v?.schedule.type === 'interval' ? v.schedule.every : 2);
  const [times, setTimes] = useState(v?.schedule.type === 'weekly' ? v.schedule.times : 3);
  const [hasTarget, setHasTarget] = useState(!!v?.target);
  const [op, setOp] = useState<Target['op']>(v?.target?.op ?? 'gte');
  const [numTarget, setNumTarget] = useState(
    v?.target && typeof v.target.value === 'number' ? String(kind === 'timeRange' ? v.target.value / 60 : v.target.value) : '',
  );
  const [timeTarget, setTimeTarget] = useState(v?.target && typeof v.target.value === 'string' ? v.target.value : '23:00');
  const [from, setFrom] = useState(habit ? habitStart(habit) : t);
  const [hasEnd, setHasEnd] = useState(habit ? habitEnd(habit) !== null && !isFinished(habit, t) : false);
  const [to, setTo] = useState(habit && habitEnd(habit) ? habitEnd(habit)! : addDays(t, 29));
  const [error, setError] = useState('');
  const categories = [...new Set([...CATEGORY_SUGGESTIONS, ...liveHabits.value.map((h) => h.category)])];
  const started = habit ? habitStart(habit) <= t : false;

  const applyTemplate = (key: string) => {
    const tp = HABIT_TEMPLATES.find((x) => x.key === key)!;
    setName(tp.name);
    setIcon(tp.icon);
    setColor(usedColors.includes(tp.color) ? suggestColor(usedColors) : tp.color);
    setCategory(tp.category);
    setKind(tp.kind);
    setUnit(tp.unit ?? '');
    setSType(tp.schedule.type);
    setHasTarget(!!tp.target);
    if (tp.target) {
      setOp(tp.target.op);
      if (typeof tp.target.value === 'number') setNumTarget(String(tp.kind === 'timeRange' ? tp.target.value / 60 : tp.target.value));
      else setTimeTarget(tp.target.value);
    }
  };

  const onKind = (k: HabitKind) => {
    setKind(k);
    setHasTarget(k === 'timeRange');
    setOp(k === 'time' ? 'before' : 'gte');
    if (k === 'timeRange') setNumTarget('7');
  };

  const buildSchedule = (): Schedule | null => {
    if (sType === 'daily') return { type: 'daily' };
    if (sType === 'weekdays') return days.length ? { type: 'weekdays', days } : null;
    if (sType === 'interval') return every >= 2 && every <= 60 ? { type: 'interval', every } : null;
    return times >= 1 && times <= 7 ? { type: 'weekly', times } : null;
  };

  const buildTarget = (): Target | null | 'invalid' => {
    if (!hasTarget || kind === 'check' || kind === 'text' || kind === 'choice') return null;
    if (kind === 'time') return isHHMM(timeTarget) ? { op: op === 'after' ? 'after' : 'before', value: timeTarget } : 'invalid';
    const n = Number(numTarget.replace(',', '.'));
    if (!numTarget.trim() || !Number.isFinite(n) || n < 0) return 'invalid';
    const o = op === 'lte' || op === 'eq' ? op : 'gte';
    return { op: o, value: kind === 'timeRange' ? Math.round(n * 60) : n };
  };

  const submit = () => {
    if (!name.trim()) return setError('Donne un nom à ton habitude.');
    if (kind === 'choice' && choices.length < 2) return setError('Ajoute au moins deux choix.');
    const schedule = buildSchedule();
    if (!schedule) return setError(sType === 'weekdays' ? 'Choisis au moins un jour.' : 'Fréquence invalide.');
    const target = buildTarget();
    if (target === 'invalid') return setError('Valeur cible invalide.');
    if (hasEnd && to < from) return setError('La date de fin doit suivre la date de début.');
    const input: HabitInput = {
      name,
      icon,
      color,
      category,
      kind,
      unit,
      choices,
      schedule,
      target,
      from,
      to: hasEnd ? to : null,
    };
    if (habit) {
      updateHabit(habit.id, { ...input, from: started ? undefined : from });
      toast('Habitude mise à jour', { tone: 'success' });
    } else {
      createHabit(input);
      toast(`« ${name.trim()} » ajoutée`, { tone: 'success' });
    }
    closeSheet();
  };

  return (
    <Sheet
      title={habit ? "Modifier l'habitude" : 'Nouvelle habitude'}
      foot={
        <button type="button" class="btn btn--primary btn--block btn--lg" onClick={submit}>
          {habit ? 'Enregistrer' : "Créer l'habitude"}
        </button>
      }
    >
      <div class="form" style={cv(color)}>
        {!habit && (
          <div class="field">
            <span class="field-label">Modèles</span>
            <div class="chips chips--scroll">
              {HABIT_TEMPLATES.map((tp) => (
                <button type="button" key={tp.key} class="chip" onClick={() => applyTemplate(tp.key)} style={cv(tp.color)}>
                  <span class="dot" />
                  {tp.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Nom" htmlFor="h-name">
          <input
            id="h-name"
            class="input"
            value={name}
            maxLength={40}
            placeholder="Ex. Méditation"
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
          />
        </Field>

        <div class="field">
          <span class="field-label">Type de saisie</span>
          {habit ? (
            <div class="notice">
              <span>
                <b>{KINDS.find((k) => k.value === kind)?.label}</b> — le type ne change pas après la création pour garder l'historique
                cohérent.
              </span>
            </div>
          ) : (
            <>
              <div class="chips">
                {KINDS.map((k) => (
                  <button type="button" key={k.value} class="chip" aria-pressed={kind === k.value} onClick={() => onKind(k.value)}>
                    {k.label}
                  </button>
                ))}
              </div>
              <div class="hint">{KINDS.find((k) => k.value === kind)?.hint}</div>
            </>
          )}
        </div>

        {kind === 'number' && (
          <Field label="Unité (optionnelle)" htmlFor="h-unit">
            <input
              id="h-unit"
              class="input"
              value={unit}
              maxLength={12}
              placeholder="L, pages, km, min…"
              onInput={(e) => setUnit((e.target as HTMLInputElement).value)}
            />
          </Field>
        )}

        {kind === 'choice' && (
          <div class="field">
            <span class="field-label">Choix proposés</span>
            <div class="chips">
              {choices.map((c) => (
                <button
                  type="button"
                  key={c}
                  class="chip is-on"
                  onClick={() => setChoices(choices.filter((x) => x !== c))}
                  aria-label={`Retirer ${c}`}
                >
                  {c} ×
                </button>
              ))}
            </div>
            <div class="row">
              <input
                class="input grow"
                value={choiceDraft}
                placeholder="Ajouter un choix"
                maxLength={24}
                onInput={(e) => setChoiceDraft((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && choiceDraft.trim()) {
                    setChoices([...new Set([...choices, choiceDraft.trim()])]);
                    setChoiceDraft('');
                  }
                }}
              />
              <button
                type="button"
                class="btn"
                disabled={!choiceDraft.trim()}
                onClick={() => {
                  setChoices([...new Set([...choices, choiceDraft.trim()])]);
                  setChoiceDraft('');
                }}
              >
                Ajouter
              </button>
            </div>
          </div>
        )}

        {(kind === 'number' || kind === 'time' || kind === 'timeRange') && (
          <div class="field">
            <div class="row">
              <span class="field-label grow">{kind === 'timeRange' ? 'Durée cible' : 'Valeur cible'}</span>
              <Switch checked={hasTarget} onChange={setHasTarget} label="Valeur cible" />
            </div>
            {hasTarget && kind === 'time' && (
              <div class="row">
                <div style={{ width: 170 }}>
                  <Segmented
                    label="Comparaison"
                    value={op === 'after' ? 'after' : 'before'}
                    options={[
                      { value: 'before', label: 'Avant' },
                      { value: 'after', label: 'Après' },
                    ]}
                    onChange={(x) => setOp(x)}
                  />
                </div>
                <input
                  class="input grow"
                  type="time"
                  value={timeTarget}
                  onInput={(e) => setTimeTarget((e.target as HTMLInputElement).value)}
                />
              </div>
            )}
            {hasTarget && kind !== 'time' && (
              <div class="row">
                <div style={{ width: 150 }}>
                  <Segmented
                    label="Comparaison"
                    value={op === 'lte' || op === 'eq' ? op : 'gte'}
                    options={[
                      { value: 'gte', label: '≥' },
                      { value: 'lte', label: '≤' },
                      { value: 'eq', label: '=' },
                    ]}
                    onChange={(x) => setOp(x)}
                  />
                </div>
                <input
                  class="input grow"
                  inputMode="decimal"
                  value={numTarget}
                  placeholder="0"
                  onInput={(e) => setNumTarget((e.target as HTMLInputElement).value)}
                  aria-label="Valeur cible"
                />
                <span class="muted">{kind === 'timeRange' ? 'h' : unit}</span>
              </div>
            )}
            <div class="hint">
              {kind === 'timeRange'
                ? 'Ex. 7 pour au moins 7 h de sommeil. La journée compte si la durée calculée atteint la cible.'
                : 'Sans cible, toute saisie compte comme réalisée.'}
            </div>
          </div>
        )}

        <div class="field">
          <span class="field-label">Fréquence</span>
          <div class="chips">
            {(
              [
                ['daily', 'Tous les jours'],
                ['weekdays', 'Certains jours'],
                ['interval', 'Tous les N jours'],
                ['weekly', 'X fois par semaine'],
              ] as [ScheduleType, string][]
            ).map(([k, l]) => (
              <button type="button" key={k} class="chip" aria-pressed={sType === k} onClick={() => setSType(k)}>
                {l}
              </button>
            ))}
          </div>
          {sType === 'weekdays' && <DayChips value={days} onChange={setDays} />}
          {sType === 'interval' && (
            <div class="row">
              <span class="muted">Tous les</span>
              <input
                class="input"
                style={{ width: 90 }}
                inputMode="numeric"
                value={every}
                onInput={(e) => setEvery(parseInt((e.target as HTMLInputElement).value) || 0)}
              />
              <span class="muted">jours</span>
            </div>
          )}
          {sType === 'weekly' && (
            <>
              <div class="row">
                <input
                  class="input"
                  style={{ width: 90 }}
                  inputMode="numeric"
                  value={times}
                  onInput={(e) => setTimes(parseInt((e.target as HTMLInputElement).value) || 0)}
                />
                <span class="muted">fois par semaine</span>
              </div>
              <div class="hint">
                Mesurée à la semaine : elle ne compte pas pour la montagne, qui ne monte qu'avec les objectifs du jour.
              </div>
            </>
          )}
          {habit && started && (
            <div class="hint">
              Un changement de fréquence ou de cible s'applique à partir d'aujourd'hui ; les jours passés gardent leurs règles.
            </div>
          )}
        </div>

        <div class="field">
          <span class="field-label">Période de suivi</span>
          <div class="grid-2">
            <Field label="Début">
              <input
                class="input"
                type="date"
                value={from}
                disabled={started}
                onInput={(e) => setFrom((e.target as HTMLInputElement).value || t)}
              />
            </Field>
            <Field label="Fin">
              {hasEnd ? (
                <input class="input" type="date" value={to} min={from} onInput={(e) => setTo((e.target as HTMLInputElement).value || to)} />
              ) : (
                <button type="button" class="input" style={{ textAlign: 'left', color: 'var(--text-2)' }} onClick={() => setHasEnd(true)}>
                  Sans fin
                </button>
              )}
            </Field>
          </div>
          {hasEnd && (
            <button type="button" class="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setHasEnd(false)}>
              Retirer la date de fin
            </button>
          )}
          {!started && from < t && (
            <div class="hint">
              Les jours passés depuis cette date compteront comme à faire : tu pourras les corriger depuis le calendrier.
            </div>
          )}
        </div>

        <div class="field">
          <span class="field-label">Catégorie</span>
          <div class="chips">
            {categories.map((c) => (
              <button type="button" key={c} class="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
          <input
            class="input"
            value={category}
            maxLength={20}
            placeholder="Autre catégorie"
            onInput={(e) => setCategory((e.target as HTMLInputElement).value)}
            aria-label="Catégorie"
          />
        </div>

        <div class="field">
          <span class="field-label">Couleur</span>
          <ColorPicker value={color} onChange={(c) => setColor(c ?? PALETTE[0].hex)} />
        </div>

        <div class="field">
          <span class="field-label">Icône</span>
          <IconPicker value={icon} color={color} onChange={setIcon} />
        </div>

        {error && (
          <div class="notice" role="alert" style={{ color: 'var(--danger)' }}>
            {error}
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ——— Fiche détaillée ———

export function openHabitDetail(id: string) {
  openSheet(() => <HabitDetail id={id} />);
}

function HabitDetail({ id }: { id: string }) {
  const h = habits.value.find((x) => x.id === id);
  if (!h || h.deletedAt) return <Sheet title="Habitude supprimée">{null}</Sheet>;
  const t = today.value;
  const idx = logIndex.value;
  const st = habitStats(h, idx, t);
  const v = currentVersion(h);
  const weekly = isWeekly(h, t);
  const finished = isFinished(h, t);
  const unit = st.streak.unit === 'semaine' ? (st.streak.current > 1 ? 'sem.' : 'sem.') : st.streak.current > 1 ? 'jours' : 'jour';
  const numeric = h.kind === 'number' || h.kind === 'timeRange' || h.kind === 'time';
  const fmtNum = (n: number) =>
    h.kind === 'timeRange'
      ? formatDuration(n)
      : h.kind === 'time'
        ? averageTimeLabel(n)
        : `${Math.round(n * 10) / 10}${h.unit ? ` ${h.unit}` : ''}`;

  // 30 derniers jours pour la courbe
  const last30 = dateRange(addDays(t, -29), t).map((d) => {
    const val = numericValue(h, idx.get(h.id)?.get(d)?.value);
    return { key: d, label: formatShort(d), value: val, title: capitalize(relativeDay(d, t)) };
  });
  const tgt =
    v.target && typeof v.target.value === 'number'
      ? v.target.value
      : v.target && typeof v.target.value === 'string'
        ? hhmmToMinutes(v.target.value)
        : null;

  // Historique : 14 derniers jours prévus
  const history: ISODate[] = [];
  for (let d = t; history.length < 14 && d >= habitStart(h); d = addDays(d, -1)) if (isDue(h, d)) history.push(d);

  return (
    <Sheet
      style={cv(h.color)}
      title={
        <span class="row">
          <span class="list-item__icon" style={{ background: 'var(--c-tint-strong)' }}>
            <HabitIcon name={h.icon} size={20} />
          </span>
          <span class="ellipsis">{h.name}</span>
        </span>
      }
      headExtra={
        <button type="button" class="icon-btn icon-btn--plain" aria-label="Modifier" onClick={() => openHabitEditor(h)}>
          <Pencil size={18} strokeWidth={2.4} />
        </button>
      }
    >
      <div class="stack">
        <div class="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span class="badge">{h.category}</span>
          <span class="badge">{formatSchedule(v.schedule)}</span>
          {v.target && <span class="badge">Objectif {formatTarget(h, v.target)}</span>}
          {finished && <span class="badge badge--danger">Suivi terminé</span>}
          {!finished && habitEnd(h) && <span class="badge">Jusqu'au {formatShort(habitEnd(h)!)}</span>}
        </div>

        <div class="stat-grid">
          <Stat
            label="Série actuelle"
            icon={<Flame size={14} strokeWidth={2.6} style={{ color: 'var(--c-accent)' }} />}
            value={st.streak.current}
            unit={unit}
          />
          <Stat label="Meilleure série" value={st.streak.best} unit={st.streak.unit === 'semaine' ? 'sem.' : 'j'} />
          <Stat label="Total réalisé" value={st.total} unit="fois" sub={`${st.thisWeek} cette semaine · ${st.thisMonth} ce mois-ci`} />
          {weekly ? (
            <Stat
              label="Cette semaine"
              value={`${weekCount(h, idx, t)}/${v.schedule.type === 'weekly' ? v.schedule.times : 7}`}
              sub={`Semaine du ${formatShort(startOfWeek(t))}`}
            />
          ) : (
            <Stat
              label="Taux de réussite"
              value={pct(st.rate)}
              sub={st.due ? `${st.total} sur ${st.due} jours prévus` : 'Pas encore de jour écoulé'}
            />
          )}
        </div>

        {numeric && (
          <div class="card">
            <div class="row" style={{ marginBottom: 6 }}>
              <div class="card-title grow">30 derniers jours</div>
              {st.average !== null && <span class="badge">Moyenne {fmtNum(st.average)}</span>}
            </div>
            <LineChart data={last30} color="var(--c-accent)" format={fmtNum} target={tgt} />
          </div>
        )}

        <div class="card">
          <div class="row" style={{ marginBottom: 12 }}>
            <div class="card-title grow">Calendrier</div>
            <span class="faint small">Touche un jour pour le corriger</span>
          </div>
          <Calendar
            start={progress.value.start}
            end={progress.value.end}
            today={t}
            cell={habitCell(h, idx, t, progress.value.start, progress.value.end)}
            numbers
            label={`Calendrier de ${h.name}`}
            onTap={(d) => correctDay(h, d)}
          />
        </div>

        <div class="card" style={{ padding: '8px 16px' }}>
          <div class="card-title" style={{ padding: '10px 0 4px' }}>
            Historique
          </div>
          {history.length === 0 && (
            <p class="muted small" style={{ padding: '8px 0 12px' }}>
              Aucun jour prévu pour l'instant.
            </p>
          )}
          {history.map((d) => {
            const val = getHabitValue(h.id, d);
            const ok = isDoneOn(h, idx, d);
            return (
              <div class="kv" key={d} style={{ alignItems: 'center' }}>
                <span>{capitalize(relativeDay(d, t))}</span>
                <span class="row" style={{ gap: 8 }}>
                  <span style={{ color: ok ? 'var(--text)' : 'var(--text-3)' }}>
                    {val !== undefined ? formatValue(h, val) || 'Fait' : d === t ? 'À faire' : 'Manqué'}
                  </span>
                  <button type="button" class="chip" style={{ height: 32 }} onClick={() => logHabit(h, d)}>
                    {h.kind === 'check' ? (val === true ? 'Annuler' : 'Valider') : val !== undefined ? 'Modifier' : 'Saisir'}
                  </button>
                </span>
              </div>
            );
          })}
        </div>

        <div class="stack" style={{ marginTop: 6 }}>
          {finished ? (
            <button type="button" class="btn btn--block" onClick={() => resumeHabit(h.id)}>
              <RotateCcw size={18} /> Reprendre le suivi
            </button>
          ) : (
            <button
              type="button"
              class="btn btn--block"
              onClick={() => {
                closeSheet();
                archiveHabit(h.id);
              }}
            >
              <Archive size={18} /> Archiver (garder l'historique)
            </button>
          )}
          <button
            type="button"
            class="btn btn--danger btn--block"
            onClick={() =>
              openSheet(() => (
                <ConfirmSheet
                  title="Supprimer avec l'historique ?"
                  danger
                  confirm="Supprimer"
                  text={
                    <>
                      « {h.name} » et toutes ses saisies seront retirées : les journées passées seront recalculées sans elle, ce qui peut
                      faire bouger la montagne. Pour simplement arrêter le suivi, choisis plutôt <b>Archiver</b>.
                    </>
                  }
                  onConfirm={() => {
                    closeSheet();
                    deleteHabit(h.id);
                  }}
                />
              ))
            }
          >
            <Trash size={18} /> Supprimer
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function habitButtonLabel(h: Habit, date: ISODate): { label: string; done: boolean; due: boolean } {
  const idx = logIndex.value;
  const due = isDue(h, date);
  const done = isDoneOn(h, idx, date);
  const val = getHabitValue(h.id, date);
  if (done) return { label: h.kind === 'check' ? 'Fait' : formatValue(h, val), done, due };
  if (val !== undefined) return { label: formatValue(h, val), done, due };
  return { label: h.kind === 'check' ? 'Valider' : 'Saisir', done, due };
}
