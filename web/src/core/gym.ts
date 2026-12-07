import { addDays, dateRange, startOfMonth, startOfWeek, weekday } from './dates';
import type { ExerciseGroup, ExerciseSpec, GymDaysVersion, ISODate, Program, Weekday, WorkoutSession } from './types';

export const sessionId = (date: ISODate) => `session:${date}`;

/** Jours de salle en vigueur à une date (versionnés : un changement ne réécrit pas le passé). */
export function gymDaysAt(versions: GymDaysVersion[], date: ISODate): Weekday[] {
  let days: Weekday[] = [];
  for (const v of versions) {
    if (v.from <= date) days = v.days;
    else break;
  }
  return days;
}

export const isGymDay = (versions: GymDaysVersion[], date: ISODate) => gymDaysAt(versions, date).includes(weekday(date));

export const allExercises = (groups: ExerciseGroup[]) => groups.flatMap((g) => g.exercises);
export const exerciseCount = (groups: ExerciseGroup[]) => groups.reduce((n, g) => n + g.exercises.length, 0);

/** Présence à la salle = au moins un exercice coché. */
export const isPresent = (s: WorkoutSession | undefined | null): boolean => !!s && !s.deletedAt && s.done.length > 0;

/** Séance terminée = tous les exercices cochés. */
export function isComplete(s: WorkoutSession | undefined | null): boolean {
  if (!s || s.deletedAt) return false;
  const ids = allExercises(s.groups).map((e) => e.id);
  return ids.length > 0 && ids.every((id) => s.done.includes(id));
}

export function sessionProgress(s: WorkoutSession): { done: number; total: number; ratio: number } {
  const ids = new Set(allExercises(s.groups).map((e) => e.id));
  const done = s.done.filter((id) => ids.has(id)).length;
  const total = ids.size;
  return { done, total, ratio: total ? done / total : 0 };
}

export const activePrograms = (programs: Program[]) => programs.filter((p) => !p.deletedAt).sort((a, b) => a.order - b.order);

/**
 * Alternance automatique : la séance proposée est celle qui suit la dernière séance effectuée
 * (présence ≥ 1 exercice) avant `date`. Sans historique : la première séance.
 */
export function nextProgram(programs: Program[], sessions: WorkoutSession[], date: ISODate): Program | null {
  const list = activePrograms(programs);
  if (!list.length) return null;
  const last = sessions.filter((s) => isPresent(s) && s.date < date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!last) return list[0];
  const i = list.findIndex((p) => p.id === last.programId);
  if (i === -1) {
    // Le programme a été supprimé : on reprend selon le nom, sinon au début.
    const j = list.findIndex((p) => p.name === last.programName);
    return j === -1 ? list[0] : list[(j + 1) % list.length];
  }
  return list[(i + 1) % list.length];
}

/** Date du prochain jour de salle prévu, à partir de `from` (inclus), dans les 14 jours. */
export function nextGymDay(versions: GymDaysVersion[], from: ISODate): ISODate | null {
  for (let i = 0; i < 14; i++) {
    const d = addDays(from, i);
    if (isGymDay(versions, d)) return d;
  }
  return null;
}

export interface GymStats {
  streak: number;
  best: number;
  total: number;
  thisMonth: number;
  thisWeek: number;
  plannedElapsed: number;
  plannedAttended: number;
  attendance: number | null;
}

/**
 * Série de salle : on remonte le temps ; un jour avec présence ajoute 1 (même hors jour prévu),
 * un jour prévu sans présence casse la série (sauf aujourd'hui, encore en cours),
 * un jour non prévu sans présence est neutre.
 */
export function gymStats(sessions: WorkoutSession[], versions: GymDaysVersion[], start: ISODate, today: ISODate): GymStats {
  const byDate = new Map(sessions.filter((s) => !s.deletedAt).map((s) => [s.date, s]));
  const days = today >= start ? dateRange(start, today) : [];
  let run = 0;
  let best = 0;
  let total = 0;
  let plannedElapsed = 0;
  let plannedAttended = 0;
  const monthStart = startOfMonth(today);
  const weekStart = startOfWeek(today);
  let thisMonth = 0;
  let thisWeek = 0;
  // Séances antérieures à la date de début : comptées dans le total, pas dans la série.
  for (const s of byDate.values()) if (s.date < start && isPresent(s)) total++;
  for (const d of days) {
    const present = isPresent(byDate.get(d));
    const planned = isGymDay(versions, d);
    if (present) {
      total++;
      if (d >= monthStart) thisMonth++;
      if (d >= weekStart) thisWeek++;
      best = Math.max(best, ++run);
    } else if (planned && d !== today) run = 0;
    if (planned && (d !== today || present)) {
      plannedElapsed++;
      if (present) plannedAttended++;
    }
  }
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    const present = isPresent(byDate.get(d));
    if (present) streak++;
    else if (isGymDay(versions, d) && d !== today) break;
  }
  return {
    streak,
    best,
    total,
    thisMonth,
    thisWeek,
    plannedElapsed,
    plannedAttended,
    attendance: plannedElapsed ? plannedAttended / plannedElapsed : null,
  };
}

/** « 20 à 25 min », « 500 sauts », « 4 × 12 », « 4 × échec » */
export function formatSpec(s: ExerciseSpec): string {
  switch (s.kind) {
    case 'duration':
      return s.max && s.max !== s.min ? `${s.min} à ${s.max} min` : `${s.min} min`;
    case 'count':
      return `${s.value} ${s.unit}`.trim();
    case 'sets':
      return `${s.sets} × ${s.reps === 'fail' ? 'échec' : s.reps}`;
    case 'free':
      return s.text;
  }
}

/** Nombre de séries suivies par pastilles (seulement pour les exercices en séries). */
export const setCount = (s: ExerciseSpec) => (s.kind === 'sets' ? s.sets : 0);

/** Copie profonde d'un programme pour figer la séance du jour. */
export const snapshotGroups = (groups: ExerciseGroup[]): ExerciseGroup[] => JSON.parse(JSON.stringify(groups));
