import { addDays, diffDays, startOfWeek } from './dates';
import type { ISODate } from './types';

/**
 * Mise en page « calendrier » : 7 colonnes (lundi → dimanche), une ligne par semaine,
 * en partant de la semaine qui contient le début du programme.
 * L'encart affiche des blocs de `weeksPerPage` semaines (semaines 1–6, 7–12, …) ;
 * le bloc visible est celui qui contient aujourd'hui.
 */
export interface CalendarLayout {
  /** Lundi de la première ligne */
  first: ISODate;
  /** Toutes les dates affichées (lignes complètes, complétées jusqu'à un multiple du bloc) */
  days: ISODate[];
  /** Nombre de lignes (semaines), multiple de weeksPerPage */
  weeks: number;
  /** Bloc contenant aujourd'hui (0 = semaines 1 à weeksPerPage) */
  page: number;
  /** Ligne et colonne d'aujourd'hui dans le calendrier (null si hors calendrier) */
  todayRow: number | null;
  todayCol: number | null;
}

export function calendarLayout(start: ISODate, end: ISODate, today: ISODate, weeksPerPage = 6): CalendarLayout {
  const first = startOfWeek(start);
  const realWeeks = Math.floor(diffDays(first, startOfWeek(end)) / 7) + 1;
  const weeks = Math.max(1, Math.ceil(realWeeks / weeksPerPage)) * weeksPerPage;
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i));
  const idx = diffDays(first, today);
  const inside = idx >= 0 && idx < realWeeks * 7;
  const row = Math.floor(idx / 7);
  // Avant le début : premier bloc ; après la fin : dernier bloc.
  const clampedRow = Math.max(0, Math.min(realWeeks - 1, row));
  return {
    first,
    days,
    weeks,
    page: Math.floor(clampedRow / weeksPerPage),
    todayRow: inside ? row : null,
    todayCol: inside ? idx % 7 : null,
  };
}
