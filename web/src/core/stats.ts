import type { DayStatus } from './day';
import { addDays, dateRange, startOfWeek } from './dates';
import { isPresent } from './gym';
import type { ISODate, WorkoutSession } from './types';

export interface WeekPoint {
  week: ISODate; // lundi
  value: number;
  /** nombre de jours pris en compte (pour le libellé du tooltip) */
  n: number;
}

/** Taux de journées parfaites par semaine (journées neutres exclues). */
export function weeklyPerfectRate(days: DayStatus[]): WeekPoint[] {
  const map = new Map<ISODate, { p: number; n: number }>();
  for (const d of days) {
    if (d.perfect === null) continue;
    const w = startOfWeek(d.date);
    const e = map.get(w) ?? { p: 0, n: 0 };
    e.n++;
    if (d.perfect) e.p++;
    map.set(w, e);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([week, e]) => ({ week, value: e.n ? e.p / e.n : 0, n: e.n }));
}

/** Nombre de séances (présences) par semaine sur les `weeks` dernières semaines. */
export function weeklySessions(sessions: WorkoutSession[], today: ISODate, weeks: number): WeekPoint[] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const out: WeekPoint[] = [];
  for (let i = 0; i < weeks; i++) {
    const w = addDays(first, 7 * i);
    const end = addDays(w, 6);
    const n = sessions.filter((s) => s.date >= w && s.date <= end && isPresent(s)).length;
    out.push({ week: w, value: n, n });
  }
  return out;
}

/** Somme par semaine d'une série journalière, sur les `weeks` dernières semaines. */
export function weeklySum(map: Map<ISODate, number>, today: ISODate, weeks: number): WeekPoint[] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, i) => {
    const w = addDays(first, 7 * i);
    const value = dateRange(w, addDays(w, 6)).reduce((s, d) => s + (map.get(d) ?? 0), 0);
    return { week: w, value, n: 7 };
  });
}

/** Ratio d'accomplissement d'un jour (0–1) ou null si neutre. */
export const dayRatio = (d: DayStatus | undefined) => (!d || d.required === 0 ? null : d.done / d.required);
