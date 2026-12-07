import type { HHMM, ISODate, Weekday } from './types';

/**
 * Arithmétique de dates calendaires locales.
 * Un jour est représenté par 'AAAA-MM-JJ'. Les calculs passent par un numéro de jour
 * entier (jours depuis 1970-01-01 dans le calendrier grégorien), ce qui rend
 * l'heure d'été et les fuseaux sans effet.
 */

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Date locale (fuseau de l'appareil) → 'AAAA-MM-JJ'. */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function dayNumber(s: ISODate): number {
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7);
  const d = +s.slice(8, 10);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): ISODate {
  const dt = new Date(n * DAY_MS);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export const addDays = (s: ISODate, n: number): ISODate => fromDayNumber(dayNumber(s) + n);

/** Nombre de jours de a vers b (b − a). */
export const diffDays = (a: ISODate, b: ISODate): number => dayNumber(b) - dayNumber(a);

/** 0 = lundi … 6 = dimanche */
export function weekday(s: ISODate): Weekday {
  // 1970-01-01 était un jeudi (3 dans notre convention lundi = 0)
  return ((((dayNumber(s) + 3) % 7) + 7) % 7) as Weekday;
}

export const startOfWeek = (s: ISODate): ISODate => addDays(s, -weekday(s));
export const startOfMonth = (s: ISODate): ISODate => `${s.slice(0, 7)}-01`;

export function daysInMonth(s: ISODate): number {
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addMonths(s: ISODate, n: number): ISODate {
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7) - 1 + n;
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const d = Math.min(+s.slice(8, 10), last);
  return `${ny}-${pad(nm + 1)}-${pad(d)}`;
}

/** Tous les jours de a à b inclus (vide si b < a). */
export function dateRange(a: ISODate, b: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const end = dayNumber(b);
  for (let n = dayNumber(a); n <= end; n++) out.push(fromDayNumber(n));
  return out;
}

export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** Millisecondes jusqu'au prochain minuit local (pour détecter le changement de jour). */
export function msUntilNextMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return Math.max(1000, next.getTime() - now.getTime());
}

// ——— Heures ———

export function isHHMM(s: unknown): s is HHMM {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function hhmmToMinutes(s: HHMM): number {
  return +s.slice(0, 2) * 60 + +s.slice(3, 5);
}

export function minutesToHHMM(min: number): HHMM {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function nowHHMM(now: Date = new Date()): HHMM {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** Durée entre deux heures, en minutes, en passant minuit si besoin (23:30 → 07:00 = 450). */
export function spanMinutes(start: HHMM, end: HHMM): number {
  return (hhmmToMinutes(end) - hhmmToMinutes(start) + 1440) % 1440;
}

/** 450 → « 7 h 30 », 45 → « 45 min » */
export function formatDuration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${pad(r)}` : `${h} h`;
}

// ——— Formats français ———

const utcFrom = (s: ISODate) => new Date(dayNumber(s) * DAY_MS);
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: 'UTC' });
    fmtCache.set(key, f);
  }
  return f;
}

/** « lundi 7 décembre » */
export const formatLong = (s: ISODate) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(utcFrom(s));
/** « lundi 7 décembre 2026 » */
export const formatFull = (s: ISODate) => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(utcFrom(s));
/** « 7 déc. » */
export const formatShort = (s: ISODate) => fmt({ day: 'numeric', month: 'short' }).format(utcFrom(s));
/** « 7 déc. 2026 » */
export const formatShortYear = (s: ISODate) => fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(utcFrom(s));
/** « décembre 2026 » */
export const formatMonth = (s: ISODate) => fmt({ month: 'long', year: 'numeric' }).format(utcFrom(s));
/** « lun. » */
export const formatWeekdayShort = (s: ISODate) => fmt({ weekday: 'short' }).format(utcFrom(s));

export const WEEKDAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;
export const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** « aujourd'hui », « hier », « demain » ou « lun. 7 déc. » */
export function relativeDay(s: ISODate, today: ISODate): string {
  const d = diffDays(today, s);
  if (d === 0) return "aujourd'hui";
  if (d === -1) return 'hier';
  if (d === 1) return 'demain';
  if (d === -2) return 'avant-hier';
  if (d === 2) return 'après-demain';
  return `${formatWeekdayShort(s)} ${formatShort(s)}`;
}
