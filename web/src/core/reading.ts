import { addDays, dateRange, diffDays, startOfWeek } from './dates';
import type { Book, BookStatus, ISODate, ReadingLog } from './types';

export const readingLogId = (bookId: string, date: ISODate) => `${bookId}:${date}`;

export function bookProgress(b: Pick<Book, 'currentPage' | 'totalPages'>): number {
  if (!b.totalPages || b.totalPages <= 0) return 0;
  return Math.max(0, Math.min(1, b.currentPage / b.totalPages));
}

export const clampPage = (page: number, total: number) => Math.max(0, Math.min(Math.round(page) || 0, Math.max(0, total)));

/**
 * Applique une nouvelle page actuelle et fait évoluer le statut automatiquement :
 * - première page lue d'un livre « À lire » → « En cours » (+ date de début)
 * - dernière page → « Terminé » (+ date de fin)
 * - retour en arrière depuis « Terminé » → « En cours » (date de fin effacée)
 */
export function applyPage(b: Book, page: number, today: ISODate): Partial<Book> {
  const currentPage = clampPage(page, b.totalPages);
  const patch: Partial<Book> = { currentPage };
  if (currentPage >= b.totalPages && b.totalPages > 0) {
    patch.status = 'done';
    patch.endDate = b.endDate ?? today;
    patch.startDate = b.startDate ?? today;
  } else if (currentPage > 0) {
    if (b.status !== 'reading') {
      patch.status = 'reading';
      patch.endDate = null;
    }
    patch.startDate = b.startDate ?? today;
  }
  return patch;
}

/** Changement manuel de statut, avec les dates cohérentes. */
export function applyStatus(b: Book, status: BookStatus, today: ISODate): Partial<Book> {
  if (status === 'toread') return { status, endDate: null };
  if (status === 'reading') return { status, startDate: b.startDate ?? today, endDate: null };
  return { status, startDate: b.startDate ?? today, endDate: b.endDate ?? today, currentPage: b.totalPages };
}

/** Pages lues par jour (toutes lectures confondues) à partir des journaux de page atteinte. */
export function pagesByDay(books: Book[], logs: ReadingLog[]): Map<ISODate, number> {
  const byBook = new Map<string, ReadingLog[]>();
  for (const l of logs) {
    if (l.deletedAt) continue;
    const arr = byBook.get(l.bookId) ?? [];
    arr.push(l);
    byBook.set(l.bookId, arr);
  }
  const out = new Map<ISODate, number>();
  for (const b of books) {
    if (b.deletedAt) continue;
    const arr = (byBook.get(b.id) ?? []).sort((x, y) => (x.date < y.date ? -1 : 1));
    let prev = b.basePage;
    for (const l of arr) {
      const delta = Math.max(0, l.page - prev);
      prev = Math.max(prev, l.page);
      if (delta) out.set(l.date, (out.get(l.date) ?? 0) + delta);
    }
  }
  return out;
}

export function sumPages(map: Map<ISODate, number>, from: ISODate, to: ISODate): number {
  let n = 0;
  for (const d of dateRange(from, to)) n += map.get(d) ?? 0;
  return n;
}

export interface ReadingStats {
  reading: number;
  toRead: number;
  done: number;
  doneThisYear: number;
  pagesThisWeek: number;
  pagesLast30: number;
  avgPerDay30: number;
}

export function readingStats(books: Book[], logs: ReadingLog[], today: ISODate): ReadingStats {
  const live = books.filter((b) => !b.deletedAt);
  const map = pagesByDay(live, logs);
  const last30 = sumPages(map, addDays(today, -29), today);
  const year = today.slice(0, 4);
  // Rythme moyen : sur 30 jours, ou depuis la première page notée (au moins 7 jours pour ne pas s'emballer).
  const first = logs.filter((l) => !l.deletedAt).reduce<ISODate | null>((m, l) => (m === null || l.date < m ? l.date : m), null);
  const window = first ? Math.max(7, Math.min(30, diffDays(first, today) + 1)) : 30;
  return {
    reading: live.filter((b) => b.status === 'reading').length,
    toRead: live.filter((b) => b.status === 'toread').length,
    done: live.filter((b) => b.status === 'done').length,
    doneThisYear: live.filter((b) => b.status === 'done' && b.endDate?.startsWith(year)).length,
    pagesThisWeek: sumPages(map, startOfWeek(today), today),
    pagesLast30: last30,
    avgPerDay30: sumPages(map, addDays(today, -(window - 1)), today) / window,
  };
}

/** Estimation de la date de fin d'un livre en cours au rythme des 30 derniers jours. */
export function estimateFinish(b: Book, avgPerDay: number, today: ISODate): ISODate | null {
  if (b.status !== 'reading' || avgPerDay <= 0) return null;
  const left = b.totalPages - b.currentPage;
  if (left <= 0) return null;
  return addDays(today, Math.ceil(left / avgPerDay));
}
