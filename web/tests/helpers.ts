import type { Habit, HabitLog, HabitValue, ISODate, Program, Schedule, Target, WorkoutSession } from '../src/core/types';
import { habitLogId } from '../src/core/habits';

const stamp = '2026-01-01T00:00:00.000Z';

export function habit(p: Partial<Habit> & { schedule?: Schedule; target?: Target | null; from?: ISODate } = {}): Habit {
  const from = p.from ?? '2026-01-01';
  return {
    id: p.id ?? 'h1',
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    name: p.name ?? 'Habitude',
    icon: 'check',
    color: '#FF0F57',
    category: 'Discipline',
    kind: p.kind ?? 'check',
    unit: p.unit ?? '',
    choices: p.choices ?? [],
    versions: p.versions ?? [{ from, schedule: p.schedule ?? { type: 'daily' }, target: p.target ?? null }],
    periods: p.periods ?? [{ from, to: null }],
    order: 0,
  };
}

export function log(habitId: string, date: ISODate, value: HabitValue): HabitLog {
  return { id: habitLogId(habitId, date), createdAt: stamp, updatedAt: stamp, deletedAt: null, habitId, date, value };
}

export function program(id: string, name: string, n = 2): Program {
  return {
    id,
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    name,
    color: '#FF5A1F',
    order: id === 'p1' ? 0 : 1,
    groups: [
      {
        id: `${id}-g`,
        name: 'Groupe',
        exercises: Array.from({ length: n }, (_, i) => ({
          id: `${id}-e${i}`,
          name: `Ex ${i}`,
          spec: { kind: 'sets' as const, sets: 4, reps: 12 },
        })),
      },
    ],
  };
}

export function session(date: ISODate, p: Program, doneCount: number): WorkoutSession {
  const ids = p.groups.flatMap((g) => g.exercises.map((e) => e.id));
  return {
    id: `session:${date}`,
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    date,
    programId: p.id,
    programName: p.name,
    color: p.color,
    groups: p.groups,
    done: ids.slice(0, doneCount),
    sets: {},
    completedAt: doneCount >= ids.length ? stamp : null,
  };
}
