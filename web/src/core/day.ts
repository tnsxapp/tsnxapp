import { addDays, dateRange, diffDays, minDate } from './dates';
import { isComplete, isGymDay } from './gym';
import { isDoneOn, isDue, isRequired, type LogIndex } from './habits';
import type { GymDaysVersion, Habit, ISODate, WorkoutSession } from './types';
import { CAMP_EVERY, PROGRAM_LENGTH, SUMMIT_STEPS } from './types';

export interface DayContext {
  habits: Habit[];
  logs: LogIndex;
  sessionsByDate: Map<ISODate, WorkoutSession>;
  gymDays: GymDaysVersion[];
}

export type Objective = { type: 'habit'; habit: Habit; required: boolean; done: boolean } | { type: 'gym'; required: true; done: boolean };

export interface DayStatus {
  date: ISODate;
  objectives: Objective[];
  required: number;
  done: number;
  /** null = journée neutre (aucun objectif prévu) */
  perfect: boolean | null;
}

export function dayStatus(ctx: DayContext, date: ISODate): DayStatus {
  const objectives: Objective[] = [];
  for (const h of ctx.habits) {
    if (!isDue(h, date)) continue;
    objectives.push({ type: 'habit', habit: h, required: isRequired(h, date), done: isDoneOn(h, ctx.logs, date) });
  }
  if (isGymDay(ctx.gymDays, date)) {
    objectives.push({ type: 'gym', required: true, done: isComplete(ctx.sessionsByDate.get(date)) });
  }
  const req = objectives.filter((o) => o.required);
  const done = req.filter((o) => o.done).length;
  return { date, objectives, required: req.length, done, perfect: req.length ? done === req.length : null };
}

// ——— Programme de 365 jours ———

export interface ProgramProgress {
  start: ISODate;
  end: ISODate;
  /** 1…365 ; 0 avant le début ; 366 après la fin */
  day: number;
  elapsed: number;
  remaining: number;
  ratio: number;
  state: 'before' | 'running' | 'finished';
}

export function programProgress(start: ISODate, today: ISODate): ProgramProgress {
  const end = addDays(start, PROGRAM_LENGTH - 1);
  const d = diffDays(start, today) + 1;
  if (d < 1) return { start, end, day: 0, elapsed: 0, remaining: PROGRAM_LENGTH, ratio: 0, state: 'before' };
  if (d > PROGRAM_LENGTH)
    return { start, end, day: PROGRAM_LENGTH + 1, elapsed: PROGRAM_LENGTH, remaining: 0, ratio: 1, state: 'finished' };
  return { start, end, day: d, elapsed: d, remaining: PROGRAM_LENGTH - d, ratio: d / PROGRAM_LENGTH, state: 'running' };
}

/** Statut de chaque jour du programme jusqu'à aujourd'hui (inclus). */
export function programDays(ctx: DayContext, start: ISODate, today: ISODate): DayStatus[] {
  const end = minDate(addDays(start, PROGRAM_LENGTH - 1), today);
  if (end < start) return [];
  return dateRange(start, end).map((d) => dayStatus(ctx, d));
}

// ——— Montagne ———

export interface MountainState {
  steps: number;
  summit: number;
  ratio: number;
  camp: number; // index du dernier camp atteint (0 = camp de base)
  nextCamp: number | null; // palier du prochain camp
  toNextCamp: number;
  reached: boolean;
  /** Jours encore disponibles pour grimper (aujourd'hui inclus s'il n'est pas encore parfait). */
  daysLeft: number;
  needed: number;
  feasible: boolean;
  perfectStreak: number;
  bestPerfectStreak: number;
  evaluated: number;
  perfectCount: number;
}

export function mountainState(days: DayStatus[], progress: ProgramProgress, today: ISODate): MountainState {
  const perfectCount = days.filter((d) => d.perfect === true).length;
  const steps = Math.min(SUMMIT_STEPS, perfectCount);
  const camp = Math.floor(steps / CAMP_EVERY);
  const reached = steps >= SUMMIT_STEPS;
  const nextCamp = reached ? null : (camp + 1) * CAMP_EVERY;
  const todayStatus = days.find((d) => d.date === today);
  const todayOpen = progress.state === 'running' && todayStatus?.perfect !== true ? 1 : 0;
  const daysLeft = progress.state === 'finished' ? 0 : progress.state === 'before' ? PROGRAM_LENGTH : progress.remaining + todayOpen;
  const needed = Math.max(0, SUMMIT_STEPS - steps);

  // Série de journées parfaites (les journées neutres sont ignorées ; aujourd'hui en cours ne casse pas).
  let perfectStreak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    if (d.perfect === true) perfectStreak++;
    else if (d.perfect === null || d.date === today) continue;
    else break;
  }
  let best = 0;
  let run = 0;
  for (const d of days) {
    if (d.perfect === true) best = Math.max(best, ++run);
    else if (d.perfect === false && d.date !== today) run = 0;
  }
  const evaluated = days.filter((d) => d.perfect !== null && (d.date !== today || d.perfect)).length;

  return {
    steps,
    summit: SUMMIT_STEPS,
    ratio: steps / SUMMIT_STEPS,
    camp,
    nextCamp,
    toNextCamp: nextCamp ? nextCamp - steps : 0,
    reached,
    daysLeft,
    needed,
    feasible: needed <= daysLeft,
    perfectStreak,
    bestPerfectStreak: best,
    evaluated,
    perfectCount,
  };
}

export const CAMP_NAMES = ['Camp de base', 'Camp 1', 'Camp 2', 'Camp 3', 'Camp 4', 'Camp 5', 'Sommet'] as const;

/** Date d'arrivée à chaque camp (palier 50, 100, … 300) ; null si pas encore atteint. */
export function campDates(days: DayStatus[]): (ISODate | null)[] {
  const out: (ISODate | null)[] = Array.from({ length: SUMMIT_STEPS / CAMP_EVERY }, () => null);
  let n = 0;
  for (const d of days) {
    if (d.perfect !== true) continue;
    n++;
    if (n % CAMP_EVERY === 0 && n <= SUMMIT_STEPS) out[n / CAMP_EVERY - 1] = d.date;
  }
  return out;
}

/** Altitude symbolique : le sommet (palier 300) culmine à 4 808 m, comme le mont Blanc. */
export const SUMMIT_ALTITUDE = 4808;
export const altitudeFor = (steps: number) => Math.round((Math.min(steps, SUMMIT_STEPS) / SUMMIT_STEPS) * SUMMIT_ALTITUDE);
