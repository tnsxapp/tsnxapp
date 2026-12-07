import { describe, expect, it } from 'vitest';
import { dayStatus, mountainState, programDays, programProgress, type DayContext } from '../src/core/day';
import { addDays, dateRange } from '../src/core/dates';
import { encouragement, paceMessage } from '../src/core/encouragement';
import { formatSpec, gymStats, isComplete, nextProgram } from '../src/core/gym';
import { buildLogIndex } from '../src/core/habits';
import { applyPage, pagesByDay } from '../src/core/reading';
import { bucketTodos } from '../src/core/todos';
import type { Book, GymDaysVersion, HabitLog, Todo, WorkoutSession } from '../src/core/types';
import { habit, log, program, session } from './helpers';

const START = '2026-12-07'; // lundi
const gymDays: GymDaysVersion[] = [{ from: START, days: [0, 3] }]; // lundi, jeudi

function ctx(logs: HabitLog[], sessions: WorkoutSession[] = [], habits = [habit({ from: START })]): DayContext {
  return {
    habits,
    logs: buildLogIndex(logs),
    sessionsByDate: new Map(sessions.map((s) => [s.date, s])),
    gymDays,
  };
}

describe('programme de 365 jours', () => {
  it('jour 1, jours restants, fin', () => {
    expect(programProgress(START, START)).toMatchObject({ day: 1, remaining: 364, state: 'running', end: '2027-12-06' });
    expect(programProgress(START, '2027-12-06')).toMatchObject({ day: 365, remaining: 0 });
    expect(programProgress(START, '2027-12-07').state).toBe('finished');
    expect(programProgress(START, '2026-12-06').state).toBe('before');
  });
});

describe('journée parfaite', () => {
  const p1 = program('p1', 'Séance n°1');

  it('habitudes + séance un jour de salle', () => {
    const c = ctx([log('h1', START, true)], [session(START, p1, 1)]);
    const d = dayStatus(c, START);
    expect(d.required).toBe(2);
    expect(d.done).toBe(1); // séance commencée mais pas terminée
    expect(d.perfect).toBe(false);
    const c2 = ctx([log('h1', START, true)], [session(START, p1, 2)]);
    expect(dayStatus(c2, START).perfect).toBe(true);
  });

  it('jour sans salle : seules les habitudes comptent', () => {
    const d = dayStatus(ctx([log('h1', '2026-12-08', true)]), '2026-12-08');
    expect(d.required).toBe(1);
    expect(d.perfect).toBe(true);
  });

  it('journée neutre sans objectif', () => {
    const c: DayContext = { ...ctx([]), habits: [], gymDays: [] };
    expect(dayStatus(c, START).perfect).toBeNull();
  });

  it('les habitudes hebdomadaires ne bloquent pas la journée parfaite', () => {
    const weekly = habit({ id: 'w', from: START, schedule: { type: 'weekly', times: 2 } });
    const c = ctx([log('h1', '2026-12-08', true)], [], [habit({ from: START }), weekly]);
    expect(dayStatus(c, '2026-12-08').perfect).toBe(true);
  });
});

describe('montagne', () => {
  const p1 = program('p1', 'Séance n°1');

  it('un palier par journée parfaite, sommet à 300, rythme', () => {
    const days = dateRange(START, addDays(START, 9));
    const logs = days.filter((_, i) => i !== 3).map((d) => log('h1', d, true));
    // séances complètes tous les jours de salle (lundis et jeudis)
    const sessions = ['2026-12-07', '2026-12-10', '2026-12-14'].map((d) => session(d, p1, 2));
    const today = addDays(START, 9);
    const c = ctx(logs, sessions);
    const list = programDays(c, START, today);
    const m = mountainState(list, programProgress(START, today), today);
    // 10 jours, le 4e (2026-12-10, jeudi) sans habitude → 9 journées parfaites
    expect(m.steps).toBe(9);
    expect(m.perfectStreak).toBe(6);
    expect(m.bestPerfectStreak).toBe(6);
    expect(m.camp).toBe(0);
    expect(m.nextCamp).toBe(50);
    expect(m.daysLeft).toBe(355); // aujourd'hui est déjà parfait → 365 − 10
    expect(m.feasible).toBe(true);
    expect(paceMessage(m)).toContain('291 paliers');
  });

  it('le sommet est plafonné à 300', () => {
    const fake = Array.from({ length: 320 }, (_, i) => ({ date: addDays(START, i), objectives: [], required: 1, done: 1, perfect: true }));
    const m = mountainState(fake, programProgress(START, addDays(START, 319)), addDays(START, 319));
    expect(m.steps).toBe(300);
    expect(m.reached).toBe(true);
  });

  it('encouragements basés sur les données réelles', () => {
    const c = ctx([], [], [habit({ from: START }), habit({ id: 'h2', from: START })]);
    const today = '2026-12-08';
    const st = dayStatus(c, today);
    const m = mountainState(programDays(c, START, today), programProgress(START, today), today);
    const e = encouragement(st, dayStatus(c, START), m, today);
    expect(e.tone).toBe('start');
    expect(e.title).toBe("2 objectifs aujourd'hui");
    expect(e.body).toContain('Encore 2 objectifs');
  });
});

describe('sport', () => {
  const p1 = program('p1', 'Séance n°1');
  const p2 = program('p2', 'Séance n°2');

  it('alternance automatique selon la dernière séance effectuée', () => {
    expect(nextProgram([p1, p2], [], START)?.id).toBe('p1');
    expect(nextProgram([p1, p2], [session(START, p1, 1)], '2026-12-10')?.id).toBe('p2');
    // séance manquée : on ne saute pas, la même séance est reproposée
    expect(nextProgram([p1, p2], [session(START, p1, 2)], '2026-12-14')?.id).toBe('p2');
    expect(nextProgram([p1, p2], [session(START, p1, 2), session('2026-12-10', p2, 2)], '2026-12-14')?.id).toBe('p1');
    // séance ouverte sans exercice coché = pas de présence
    expect(nextProgram([p1, p2], [session(START, p1, 0)], '2026-12-10')?.id).toBe('p1');
  });

  it('séance terminée seulement quand tout est coché', () => {
    expect(isComplete(session(START, p1, 1))).toBe(false);
    expect(isComplete(session(START, p1, 2))).toBe(true);
  });

  it('série de salle : jours prévus, jours bonus et aujourd’hui en cours', () => {
    const s = [session('2026-12-07', p1, 2), session('2026-12-10', p2, 1), session('2026-12-12', p1, 1)];
    const st = gymStats(s, gymDays, START, '2026-12-14'); // lundi 14 : pas encore allé
    expect(st.streak).toBe(3);
    expect(st.total).toBe(3);
    expect(st.plannedElapsed).toBe(2);
    expect(st.attendance).toBe(1);
    const st2 = gymStats(s, gymDays, START, '2026-12-15'); // lundi 14 manqué
    expect(st2.streak).toBe(0);
    expect(st2.best).toBe(3);
  });

  it('libellés des consignes', () => {
    expect(formatSpec({ kind: 'duration', min: 20, max: 25 })).toBe('20 à 25 min');
    expect(formatSpec({ kind: 'count', value: 500, unit: 'sauts' })).toBe('500 sauts');
    expect(formatSpec({ kind: 'sets', sets: 4, reps: 12 })).toBe('4 × 12');
    expect(formatSpec({ kind: 'sets', sets: 4, reps: 'fail' })).toBe('4 × échec');
  });
});

describe('lecture', () => {
  const book: Book = {
    id: 'b',
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
    title: 'Livre',
    author: 'Auteur',
    totalPages: 300,
    currentPage: 0,
    basePage: 0,
    status: 'toread',
    startDate: null,
    endDate: null,
    notes: '',
    color: '#9DB2F7',
    order: 0,
  };

  it('transitions automatiques de statut', () => {
    expect(applyPage(book, 12, START)).toMatchObject({ currentPage: 12, status: 'reading', startDate: START });
    expect(applyPage({ ...book, status: 'reading', startDate: '2026-12-01' }, 400, START)).toMatchObject({
      currentPage: 300,
      status: 'done',
      endDate: START,
      startDate: '2026-12-01',
    });
  });

  it('pages lues par jour à partir de la page atteinte', () => {
    const b = { ...book, basePage: 20 };
    const logs = [
      { id: '1', createdAt: '', updatedAt: '', deletedAt: null, bookId: 'b', date: '2026-12-07', page: 50 },
      { id: '2', createdAt: '', updatedAt: '', deletedAt: null, bookId: 'b', date: '2026-12-08', page: 80 },
    ];
    const m = pagesByDay([b], logs);
    expect(m.get('2026-12-07')).toBe(30);
    expect(m.get('2026-12-08')).toBe(30);
  });
});

describe('to-do', () => {
  const t = (id: string, date: string | null, done = false): Todo => ({
    id,
    createdAt: id,
    updatedAt: '',
    deletedAt: null,
    title: id,
    date,
    time: null,
    note: '',
    color: null,
    done,
    doneAt: done ? '2026-12-07T10:00:00Z' : null,
    order: 0,
  });

  it('les to-do non faites passent en retard et ne disparaissent pas', () => {
    const b = bucketTodos([t('a', '2026-12-05'), t('b', START), t('c', '2026-12-09'), t('d', null), t('e', START, true)], START);
    expect(b.overdue.map((x) => x.id)).toEqual(['a']);
    expect(b.today.map((x) => x.id)).toEqual(['b']);
    expect(b.upcoming.map((x) => x.id)).toEqual(['c']);
    expect(b.later.map((x) => x.id)).toEqual(['d']);
    expect(b.doneToday.map((x) => x.id)).toEqual(['e']);
  });
});
