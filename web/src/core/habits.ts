import {
  addDays,
  dateRange,
  diffDays,
  formatDuration,
  hhmmToMinutes,
  isHHMM,
  maxDate,
  minDate,
  spanMinutes,
  startOfMonth,
  startOfWeek,
  weekday,
} from './dates';
import type { Habit, HabitLog, HabitValue, HabitVersion, ISODate, Schedule, Target, TimeRangeValue } from './types';

/** Index des saisies : habitId → (date → log) */
export type LogIndex = Map<string, Map<ISODate, HabitLog>>;

export function buildLogIndex(logs: Iterable<HabitLog>): LogIndex {
  const idx: LogIndex = new Map();
  for (const l of logs) {
    if (l.deletedAt) continue;
    let m = idx.get(l.habitId);
    if (!m) idx.set(l.habitId, (m = new Map()));
    m.set(l.date, l);
  }
  return idx;
}

export const habitLogId = (habitId: string, date: ISODate) => `${habitId}:${date}`;

/** Version de planification en vigueur à une date (null avant le début). */
export function versionAt(h: Habit, date: ISODate): HabitVersion | null {
  let v: HabitVersion | null = null;
  for (const cand of h.versions) {
    if (cand.from <= date) v = cand;
    else break;
  }
  return v;
}

export const currentVersion = (h: Habit): HabitVersion => h.versions[h.versions.length - 1];

export const habitStart = (h: Habit): ISODate => h.periods[0]?.from ?? '9999-12-31';
/** Fin prévue du suivi (null = sans fin). */
export const habitEnd = (h: Habit): ISODate | null => (h.periods.length ? h.periods[h.periods.length - 1].to : null);
/** Suivi terminé (archivé ou période écoulée) à la date donnée. */
export function isFinished(h: Habit, today: ISODate): boolean {
  const end = habitEnd(h);
  return end !== null && end < today;
}

export function isActiveOn(h: Habit, date: ISODate): boolean {
  if (h.deletedAt) return false;
  return h.periods.some((p) => p.from <= date && (p.to === null || date <= p.to));
}

/** Dernier jour à considérer pour les statistiques (aujourd'hui ou la fin du suivi). */
const lastDay = (h: Habit, today: ISODate): ISODate => {
  const end = habitEnd(h);
  return end ? minDate(end, today) : today;
};

export function scheduleMatches(s: Schedule, anchor: ISODate, date: ISODate): boolean {
  switch (s.type) {
    case 'daily':
    case 'weekly':
      return true;
    case 'weekdays':
      return s.days.includes(weekday(date));
    case 'interval': {
      const d = diffDays(anchor, date);
      return d >= 0 && d % Math.max(1, s.every) === 0;
    }
  }
}

/** L'habitude apparaît-elle dans la liste de ce jour ? */
export function isDue(h: Habit, date: ISODate): boolean {
  if (!isActiveOn(h, date)) return false;
  const v = versionAt(h, date);
  return !!v && scheduleMatches(v.schedule, v.from, date);
}

/** Compte-t-elle comme objectif obligatoire du jour (journée parfaite / montagne) ? */
export function isRequired(h: Habit, date: ISODate): boolean {
  if (!isDue(h, date)) return false;
  return versionAt(h, date)!.schedule.type !== 'weekly';
}

export const isWeekly = (h: Habit, date: ISODate) => versionAt(h, date)?.schedule.type === 'weekly';

// ——— Réussite ———

/** Compare deux heures en tenant compte de la nuit : avec une cible du soir (≥ 12:00),
 * une heure entre 00:00 et 11:59 est comprise comme « après minuit », donc plus tard. */
function timeCompareValue(value: string, target: string): [number, number] {
  let v = hhmmToMinutes(value);
  const t = hhmmToMinutes(target);
  if (t >= 720 && v < 720) v += 1440;
  return [v, t];
}

export function isTimeRange(v: unknown): v is TimeRangeValue {
  return !!v && typeof v === 'object' && isHHMM((v as TimeRangeValue).start) && isHHMM((v as TimeRangeValue).end);
}

/** Valeur numérique exploitable d'une saisie (minutes pour une plage horaire). */
export function numericValue(h: Habit, value: HabitValue | undefined): number | null {
  if (value === undefined) return null;
  switch (h.kind) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    case 'timeRange':
      return isTimeRange(value) ? spanMinutes(value.start, value.end) : null;
    case 'time':
      return typeof value === 'string' && isHHMM(value) ? hhmmToMinutes(value) : null;
    default:
      return null;
  }
}

export function meetsTarget(h: Habit, value: HabitValue | undefined, target: Target | null): boolean {
  if (value === undefined || value === null) return false;
  switch (h.kind) {
    case 'check':
      return value === true;
    case 'text':
      return typeof value === 'string' && value.trim().length > 0;
    case 'choice':
      return typeof value === 'string' && value.length > 0;
    case 'time': {
      if (typeof value !== 'string' || !isHHMM(value)) return false;
      if (!target || (target.op !== 'before' && target.op !== 'after')) return true;
      const [v, t] = timeCompareValue(value, target.value as string);
      return target.op === 'before' ? v <= t : v >= t;
    }
    case 'number':
    case 'timeRange': {
      const n = numericValue(h, value);
      if (n === null) return false;
      if (!target || typeof target.value !== 'number') return true;
      if (target.op === 'gte') return n >= target.value;
      if (target.op === 'lte') return n <= target.value;
      if (target.op === 'eq') return Math.abs(n - target.value) < 1e-9;
      return true;
    }
  }
}

export function isDoneOn(h: Habit, idx: LogIndex, date: ISODate): boolean {
  const log = idx.get(h.id)?.get(date);
  if (!log) return false;
  return meetsTarget(h, log.value, versionAt(h, date)?.target ?? null);
}

/** Nombre de réussites dans la semaine (lun.→dim.) contenant `date`, jusqu'à `date` incluse. */
export function weekCount(h: Habit, idx: LogIndex, date: ISODate): number {
  let n = 0;
  for (const d of dateRange(startOfWeek(date), date)) if (isActiveOn(h, d) && isDoneOn(h, idx, d)) n++;
  return n;
}

// ——— Libellés ———

export function formatValue(h: Habit, value: HabitValue | undefined): string {
  if (value === undefined) return '';
  switch (h.kind) {
    case 'check':
      return value === true ? 'Fait' : '';
    case 'number':
      return typeof value === 'number' ? `${formatNumber(value)}${h.unit ? ` ${h.unit}` : ''}` : '';
    case 'time':
      return typeof value === 'string' ? value.replace(':', ' h ') : '';
    case 'timeRange':
      return isTimeRange(value) ? formatDuration(spanMinutes(value.start, value.end)) : '';
    case 'text':
    case 'choice':
      return typeof value === 'string' ? value : '';
  }
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n);
}

export function formatTarget(h: Habit, t: Target | null): string {
  if (!t) return '';
  if (h.kind === 'time') return `${t.op === 'before' ? 'avant' : 'après'} ${String(t.value).replace(':', ' h ')}`;
  const v = typeof t.value === 'number' ? t.value : 0;
  const label = h.kind === 'timeRange' ? formatDuration(v) : `${formatNumber(v)}${h.unit ? ` ${h.unit}` : ''}`;
  return t.op === 'gte' ? `≥ ${label}` : t.op === 'lte' ? `≤ ${label}` : `= ${label}`;
}

export function formatSchedule(s: Schedule): string {
  switch (s.type) {
    case 'daily':
      return 'Tous les jours';
    case 'weekly':
      return `${s.times} fois par semaine`;
    case 'interval':
      return s.every === 1 ? 'Tous les jours' : `Tous les ${s.every} jours`;
    case 'weekdays': {
      const names = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
      const days = [...s.days].sort();
      if (days.length === 7) return 'Tous les jours';
      if (days.join() === '0,1,2,3,4') return 'En semaine';
      if (days.join() === '5,6') return 'Le week-end';
      return days.map((d) => names[d]).join(' · ');
    }
  }
}

// ——— Séries et statistiques ———

export interface Streak {
  current: number;
  best: number;
  unit: 'jour' | 'semaine';
}

/**
 * Série en cours et meilleure série.
 * - Habitude quotidienne / certains jours / intervalle : jours prévus consécutifs réussis.
 *   Un jour non prévu ne casse pas la série ; aujourd'hui pas encore fait non plus.
 * - Habitude « X fois par semaine » : semaines consécutives où le quota est atteint
 *   (la semaine en cours ne casse pas la série tant qu'elle n'est pas finie).
 */
export function habitStreak(h: Habit, idx: LogIndex, today: ISODate): Streak {
  const end = lastDay(h, today);
  const start = habitStart(h);
  if (end < start) return { current: 0, best: 0, unit: 'jour' };

  if (isWeekly(h, end)) {
    const weeks: ISODate[] = [];
    for (let w = startOfWeek(start); w <= end; w = addDays(w, 7)) weeks.push(w);
    let best = 0;
    let run = 0;
    const results = weeks.map((w) => {
      const last = minDate(addDays(w, 6), end);
      const v = versionAt(h, last);
      const quota = v?.schedule.type === 'weekly' ? v.schedule.times : 7;
      let n = 0;
      let active = false;
      for (const d of dateRange(maxDate(w, start), last)) {
        if (!isActiveOn(h, d)) continue;
        active = true;
        if (isDoneOn(h, idx, d)) n++;
      }
      return { ok: n >= quota, inProgress: (last === today && addDays(w, 6) > today) || !active };
    });
    for (const r of results) {
      if (r.ok) best = Math.max(best, ++run);
      else if (!r.inProgress) run = 0;
    }
    let current = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      if (results[i].ok) current++;
      else if (results[i].inProgress) continue;
      else break;
    }
    return { current, best, unit: 'semaine' };
  }

  let best = 0;
  let run = 0;
  for (const d of dateRange(start, end)) {
    if (!isDue(h, d)) continue;
    if (isDoneOn(h, idx, d)) best = Math.max(best, ++run);
    else if (d !== today) run = 0;
  }
  let current = 0;
  for (let d = end; d >= start; d = addDays(d, -1)) {
    if (!isDue(h, d)) continue;
    if (isDoneOn(h, idx, d)) current++;
    else if (d === today) continue;
    else break;
  }
  return { current, best, unit: 'jour' };
}

export interface HabitStats {
  total: number;
  due: number;
  rate: number | null;
  thisWeek: number;
  thisMonth: number;
  average: number | null;
  streak: Streak;
}

export function habitStats(h: Habit, idx: LogIndex, today: ISODate): HabitStats {
  const end = lastDay(h, today);
  const start = habitStart(h);
  let total = 0;
  let due = 0;
  const weekStart = startOfWeek(today);
  const monthStart = startOfMonth(today);
  let thisWeek = 0;
  let thisMonth = 0;
  const logs = idx.get(h.id);
  const weekly = isWeekly(h, end);
  const values: number[] = [];
  for (const d of end >= start ? dateRange(start, end) : []) {
    if (!isActiveOn(h, d)) continue;
    const done = isDoneOn(h, idx, d);
    const isDueDay = isDue(h, d);
    if (done) {
      total++;
      if (d >= weekStart) thisWeek++;
      if (d >= monthStart) thisMonth++;
    }
    // Aujourd'hui ne compte comme « prévu » que s'il est déjà réussi (la journée n'est pas finie).
    if (isDueDay && !weekly && (d !== today || done)) due++;
    const n = numericValue(h, logs?.get(d)?.value);
    if (n !== null) values.push(n);
  }
  return {
    total,
    due: weekly ? 0 : due,
    rate: !weekly && due > 0 ? total / due : null,
    thisWeek,
    thisMonth,
    average: h.kind === 'time' ? averageClock(values, versionAt(h, end)?.target ?? null) : mean(values),
    streak: habitStreak(h, idx, today),
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Moyenne d'heures : pour une habitude « du soir » (cible ≥ 12:00 ou majorité de saisies l'après-midi/soir),
 * les heures entre minuit et midi sont comptées après minuit pour que 23:30 et 00:30 donnent 00:00. */
function averageClock(values: number[], target: Target | null): number | null {
  if (!values.length) return null;
  const evening =
    target && typeof target.value === 'string'
      ? hhmmToMinutes(target.value) >= 720
      : values.filter((v) => v >= 720).length >= values.length / 2;
  const adj = evening ? values.map((v) => (v < 720 ? v + 1440 : v)) : values;
  return (mean(adj)! + 1440) % 1440;
}

/** Libellé d'une heure moyenne exprimée en minutes depuis minuit. */
export function averageTimeLabel(avgMinutes: number): string {
  const m = Math.round(avgMinutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')} h ${String(m % 60).padStart(2, '0')}`;
}

/** Intensité 0–4 d'une case de heatmap pour une habitude un jour donné. */
export function heatLevel(h: Habit, idx: LogIndex, date: ISODate): 0 | 1 | 2 | 3 | 4 {
  const log = idx.get(h.id)?.get(date);
  if (!log) return 0;
  const target = versionAt(h, date)?.target ?? null;
  const ok = meetsTarget(h, log.value, target);
  if ((h.kind === 'number' || h.kind === 'timeRange') && target && typeof target.value === 'number' && target.value > 0) {
    const n = numericValue(h, log.value) ?? 0;
    const ratio = target.op === 'lte' ? (ok ? 1 : 0.5) : n / target.value;
    if (ok) return 4;
    return ratio >= 0.75 ? 3 : ratio >= 0.4 ? 2 : 1;
  }
  return ok ? 4 : 1;
}
