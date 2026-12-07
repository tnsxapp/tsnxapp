import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  dateRange,
  diffDays,
  formatDuration,
  formatLong,
  isISODate,
  relativeDay,
  spanMinutes,
  startOfWeek,
  toISODate,
  weekday,
} from '../src/core/dates';

describe('dates locales', () => {
  it('ajoute des jours à travers les mois, années et années bissextiles', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it("n'est pas affecté par le passage à l'heure d'été / d'hiver", () => {
    // Europe : 29 mars 2026 (été) et 25 octobre 2026 (hiver)
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    expect(dateRange('2026-03-28', '2026-03-30')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
  });

  it('calcule le jour de la semaine (lundi = 0)', () => {
    expect(weekday('2026-12-07')).toBe(0); // lundi
    expect(weekday('2026-12-13')).toBe(6); // dimanche
    expect(weekday('1970-01-01')).toBe(3); // jeudi
    expect(startOfWeek('2026-12-10')).toBe('2026-12-07');
  });

  it('formate la date du jour à partir de l’heure locale', () => {
    expect(toISODate(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
    expect(toISODate(new Date(2026, 11, 8, 0, 0))).toBe('2026-12-08');
  });

  it('valide les dates', () => {
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2028-02-29')).toBe(true);
    expect(isISODate('2026-13-01')).toBe(false);
    expect(isISODate('hier')).toBe(false);
  });

  it('ajoute des mois en bornant au dernier jour', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('calcule une durée de sommeil qui passe minuit', () => {
    expect(spanMinutes('23:30', '07:00')).toBe(450);
    expect(spanMinutes('01:15', '08:45')).toBe(450);
    expect(formatDuration(450)).toBe('7 h 30');
    expect(formatDuration(45)).toBe('45 min');
  });

  it('formate en français', () => {
    expect(formatLong('2026-12-07')).toBe('lundi 7 décembre');
    expect(relativeDay('2026-12-06', '2026-12-07')).toBe('hier');
    expect(relativeDay('2026-12-08', '2026-12-07')).toBe('demain');
  });
});
