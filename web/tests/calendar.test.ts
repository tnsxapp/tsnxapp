import { describe, expect, it } from 'vitest';
import { calendarLayout } from '../src/core/calendar';
import { addDays } from '../src/core/dates';

const START = '2026-12-07'; // lundi
const END = addDays(START, 364);

describe('calendrier par blocs de 6 semaines', () => {
  it('jour 1 : en haut à gauche du premier bloc', () => {
    const l = calendarLayout(START, END, START);
    expect(l.first).toBe(START);
    expect(l.page).toBe(0);
    expect([l.todayRow, l.todayCol]).toEqual([0, 0]);
    expect(l.weeks % 6).toBe(0);
    expect(l.weeks).toBeGreaterThanOrEqual(53);
  });

  it('dernier jour de la semaine 6 : en bas à droite du premier bloc', () => {
    const l = calendarLayout(START, END, addDays(START, 41));
    expect(l.page).toBe(0);
    expect([l.todayRow! % 6, l.todayCol]).toEqual([5, 6]);
  });

  it('premier jour de la semaine 7 : en haut à gauche du deuxième bloc', () => {
    const l = calendarLayout(START, END, addDays(START, 42));
    expect(l.page).toBe(1);
    expect([l.todayRow! % 6, l.todayCol]).toEqual([0, 0]);
  });

  it('programme commencé un jeudi : lignes du lundi au dimanche', () => {
    const l = calendarLayout('2026-12-10', addDays('2026-12-10', 364), '2026-12-10');
    expect(l.first).toBe('2026-12-07');
    expect([l.todayRow, l.todayCol]).toEqual([0, 3]);
  });

  it('avant le début : premier bloc ; après la fin : dernier bloc', () => {
    expect(calendarLayout(START, END, '2026-12-01').page).toBe(0);
    const after = calendarLayout(START, END, addDays(END, 30));
    expect(after.page).toBe(after.weeks / 6 - 1);
    expect(after.todayRow).toBeNull();
  });
});

import { altitudeFor, campDates } from '../src/core/day';

describe('montagne détaillée', () => {
  it('date d’arrivée à chaque camp et altitude symbolique', () => {
    const days = Array.from({ length: 120 }, (_, i) => ({
      date: addDays(START, i),
      objectives: [],
      required: 1,
      done: i % 4 === 3 ? 0 : 1,
      perfect: i % 4 !== 3,
    }));
    const c = campDates(days);
    // 3 journées parfaites sur 4
    expect(c[0]).toBe(addDays(START, 65)); // 16 blocs = 48 parfaites, puis index 64 et 65
    expect(c[1]).toBeNull();
    expect(altitudeFor(150)).toBe(2404);
    expect(altitudeFor(300)).toBe(4808);
  });
});
