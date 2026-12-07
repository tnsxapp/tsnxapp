/**
 * Modèle de données de tsnx.
 *
 * Toutes les dates « calendrier » sont des chaînes locales `AAAA-MM-JJ` (ISODate) :
 * jamais d'objet Date ni d'UTC pour représenter un jour, ce qui évite toute dérive
 * de fuseau ou d'heure d'été.
 *
 * Chaque enregistrement persistant porte `id`, `createdAt`, `updatedAt` et `deletedAt`
 * (suppression logique) : de quoi brancher plus tard une synchronisation
 * « dernier écrit gagne » par enregistrement.
 */

export type ISODate = string; // 'AAAA-MM-JJ' (jour local)
export type HHMM = string; // 'HH:MM' (24 h)

export interface Meta {
  id: string;
  createdAt: string; // horodatage ISO complet
  updatedAt: string;
  deletedAt: string | null;
}

/** 0 = lundi … 6 = dimanche */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Schedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: Weekday[] }
  | { type: 'interval'; every: number }
  | { type: 'weekly'; times: number };

export type HabitKind = 'check' | 'number' | 'time' | 'timeRange' | 'text' | 'choice';

export type NumericTarget = { op: 'gte' | 'lte' | 'eq'; value: number };
export type TimeTarget = { op: 'before' | 'after'; value: HHMM };
export type Target = NumericTarget | TimeTarget;

/** Une version de la planification : s'applique à partir de `from` (inclus). */
export interface HabitVersion {
  from: ISODate;
  schedule: Schedule;
  target: Target | null;
}

export interface Habit extends Meta {
  name: string;
  icon: string;
  color: string;
  category: string;
  kind: HabitKind;
  unit: string;
  choices: string[];
  /** Triées par `from` croissant ; versions[0].from === periods[0].from. */
  versions: HabitVersion[];
  /**
   * Périodes de suivi, triées et disjointes. `to: null` = en cours.
   * Archiver ferme la dernière période (l'historique reste compté jusque-là) ;
   * reprendre en ouvre une nouvelle : les jours d'arrêt restent neutres.
   */
  periods: HabitPeriod[];
  order: number;
}

export interface HabitPeriod {
  from: ISODate;
  to: ISODate | null;
}

export type TimeRangeValue = { start: HHMM; end: HHMM };
export type HabitValue = boolean | number | string | TimeRangeValue;

export interface HabitLog extends Meta {
  habitId: string;
  date: ISODate;
  value: HabitValue;
}

export type ExerciseSpec =
  | { kind: 'duration'; min: number; max?: number }
  | { kind: 'count'; value: number; unit: string }
  | { kind: 'sets'; sets: number; reps: number | 'fail' }
  | { kind: 'free'; text: string };

export interface Exercise {
  id: string;
  name: string;
  spec: ExerciseSpec;
}

export interface ExerciseGroup {
  id: string;
  name: string;
  exercises: Exercise[];
}

export interface Program extends Meta {
  name: string;
  color: string;
  order: number;
  groups: ExerciseGroup[];
}

/** Une séance réalisée : copie figée du programme du jour, indépendante des modifications futures. */
export interface WorkoutSession extends Meta {
  date: ISODate;
  programId: string;
  programName: string;
  color: string;
  groups: ExerciseGroup[];
  done: string[];
  sets: Record<string, number>;
  completedAt: string | null;
}

export type BookStatus = 'toread' | 'reading' | 'done';

export interface Book extends Meta {
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  /** Page de départ à l'ajout (pour ne pas compter comme « lues aujourd'hui » des pages lues avant). */
  basePage: number;
  status: BookStatus;
  startDate: ISODate | null;
  endDate: ISODate | null;
  notes: string;
  color: string;
  order: number;
}

/** Page atteinte à la fin d'une journée pour un livre. */
export interface ReadingLog extends Meta {
  bookId: string;
  date: ISODate;
  page: number;
}

export interface Todo extends Meta {
  title: string;
  /** null = « Plus tard » (sans date) */
  date: ISODate | null;
  time: HHMM | null;
  note: string;
  color: string | null;
  done: boolean;
  doneAt: string | null;
  order: number;
}

export interface GymDaysVersion {
  from: ISODate;
  days: Weekday[];
}

export type ThemePref = 'auto' | 'light' | 'dark';

/** Avatar du grimpeur : 4 réglages génériques, rien de plus. */
export type AvatarGender = 'f' | 'm';
export type AvatarHair = 'short' | 'buzz' | 'curly' | 'long' | 'ponytail' | 'bun';
export interface AvatarConfig {
  gender: AvatarGender;
  skin: number; // index dans SKIN_TONES
  hair: AvatarHair;
  outfit: string; // couleur de la tenue
  /** Couleur des cheveux (absente dans les réglages enregistrés avant la 1.2 : brun foncé) */
  hairColor?: string;
}

export interface Settings extends Meta {
  name: string;
  startDate: ISODate;
  theme: ThemePref;
  gymDays: GymDaysVersion[];
  onboarded: boolean;
  /** Paliers déjà célébrés (pour n'afficher chaque célébration qu'une fois). */
  celebrated: string[];
  reminders: { dailyEnabled: boolean; dailyTime: HHMM };
  lastExportAt: string | null;
  /** null = grimpeur neutre (casque) tant que l'avatar n'est pas personnalisé */
  avatar: AvatarConfig | null;
  /** Astuces déjà fermées (ex. rappel des appuis longs) */
  tips: string[];
}

export interface DataSet {
  settings: Settings | null;
  habits: Habit[];
  habitLogs: HabitLog[];
  programs: Program[];
  sessions: WorkoutSession[];
  books: Book[];
  readingLogs: ReadingLog[];
  todos: Todo[];
}

export const PROGRAM_LENGTH = 365;
export const SUMMIT_STEPS = 300;
export const CAMP_EVERY = 50;
