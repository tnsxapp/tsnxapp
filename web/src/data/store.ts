import { batch, computed, effect, signal } from '@preact/signals';
import { dayStatus, mountainState, programDays, programProgress, type DayContext } from '../core/day';
import { addDays, maxDate, msUntilNextMidnight, todayISO } from '../core/dates';
import { activePrograms, nextProgram, sessionId, snapshotGroups, allExercises, setCount } from '../core/gym';
import { buildLogIndex, habitLogId, habitStart } from '../core/habits';
import { nowStamp, uid } from '../core/ids';
import { applyPage, applyStatus, clampPage, readingLogId } from '../core/reading';
import type {
  Book,
  BookStatus,
  DataSet,
  Habit,
  HabitKind,
  HabitLog,
  HabitValue,
  HHMM,
  ISODate,
  Meta,
  Program,
  ReadingLog,
  Schedule,
  Settings,
  Target,
  Todo,
  Weekday,
  WorkoutSession,
} from '../core/types';
import { isNative, native } from '../platform/native';
import { toast, undoToast } from '../ui/toast';
import { buildExport, summarize, validateImport, type BackupRecord, type ExportFile } from './backup';
import { DATA_STORES, getAll, putMany, readAllData, removeMany, replaceAll, type DataStore, type StoreName } from './db';
import { defaultSettings, seedPrograms } from './seed';

// ——— État ———

export const status = signal<'loading' | 'ready' | 'error'>('loading');
export const fatalError = signal<string | null>(null);
export const today = signal<ISODate>(todayISO());
export const settings = signal<Settings>(defaultSettings(todayISO()));
export const habits = signal<Habit[]>([]);
export const habitLogs = signal<Map<string, HabitLog>>(new Map());
export const programs = signal<Program[]>([]);
export const sessions = signal<Map<string, WorkoutSession>>(new Map());
export const books = signal<Book[]>([]);
export const readingLogs = signal<Map<string, ReadingLog>>(new Map());
export const todos = signal<Todo[]>([]);
export const saveState = signal<'idle' | 'saving' | 'error'>('idle');
export const persistentStorage = signal<boolean | null>(null);
/** Sauvegarde native trouvée au premier lancement (Android, après réinstallation). */
export const nativeRestore = signal<{ file: ExportFile; summary: ReturnType<typeof summarize> } | null>(null);

const byOrder = <T extends { order: number; createdAt: string }>(a: T, b: T) => a.order - b.order || a.createdAt.localeCompare(b.createdAt);

// ——— Dérivés ———

export const liveHabits = computed(() => habits.value.filter((h) => !h.deletedAt).sort(byOrder));
export const logIndex = computed(() => buildLogIndex(habitLogs.value.values()));
export const sessionList = computed(() =>
  [...sessions.value.values()].filter((s) => !s.deletedAt).sort((a, b) => (a.date < b.date ? -1 : 1)),
);
export const sessionsByDate = computed(() => new Map(sessionList.value.map((s) => [s.date, s])));
export const livePrograms = computed(() => activePrograms(programs.value));
export const liveBooks = computed(() => books.value.filter((b) => !b.deletedAt).sort(byOrder));
export const liveTodos = computed(() => todos.value.filter((t) => !t.deletedAt));
export const liveReadingLogs = computed(() => [...readingLogs.value.values()].filter((l) => !l.deletedAt));

export const dayCtx = computed<DayContext>(() => ({
  habits: liveHabits.value,
  logs: logIndex.value,
  sessionsByDate: sessionsByDate.value,
  gymDays: settings.value.gymDays,
}));
export const progress = computed(() => programProgress(settings.value.startDate, today.value));
export const programDayList = computed(() => programDays(dayCtx.value, settings.value.startDate, today.value));
export const todayStatus = computed(() => dayStatus(dayCtx.value, today.value));
export const yesterdayStatus = computed(() => dayStatus(dayCtx.value, addDays(today.value, -1)));
export const mountain = computed(() => mountainState(programDayList.value, progress.value, today.value));
/** Séance proposée aujourd'hui (existante ou selon l'alternance). */
export const todayProgram = computed(() => {
  const s = sessionsByDate.value.get(today.value);
  if (s) return programs.value.find((p) => p.id === s.programId) ?? null;
  return nextProgram(programs.value, sessionList.value, today.value);
});

// ——— Persistance : écriture immédiate, réessais, signalement ———

let chain: Promise<void> = Promise.resolve();
const failed = new Map<string, { store: StoreName; value: unknown }>();
let pending = 0;

function persist(store: StoreName, values: unknown[]) {
  if (!values.length) return;
  pending++;
  saveState.value = 'saving';
  chain = chain
    .then(() => writeWithRetry(store, values))
    .finally(() => {
      pending--;
      if (pending === 0 && saveState.value !== 'error') saveState.value = 'idle';
    });
}

async function writeWithRetry(store: StoreName, values: unknown[]) {
  for (let attempt = 0; ; attempt++) {
    try {
      await putMany(store, values);
      for (const v of values) failed.delete(`${store}:${(v as Meta).id}`);
      if (failed.size === 0 && saveState.value === 'error') saveState.value = 'idle';
      return;
    } catch (e) {
      if (attempt >= 3) {
        for (const v of values) failed.set(`${store}:${(v as Meta).id}`, { store, value: v });
        saveState.value = 'error';
        toast("Impossible d'enregistrer pour l'instant. Nouvel essai automatique.", { tone: 'error', duration: 5000 });
        console.error('[tsnx] écriture échouée', store, e);
        return;
      }
      await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
    }
  }
}

/** Réessaie les écritures en échec (appelé au retour au premier plan et à chaque nouvelle action). */
export function retryFailedWrites() {
  if (!failed.size) return;
  const groups = new Map<StoreName, unknown[]>();
  for (const { store, value } of failed.values()) groups.set(store, [...(groups.get(store) ?? []), value]);
  for (const [store, values] of groups) persist(store, values);
}

/** Attend la fin des écritures en cours (tests, export). */
export const flushWrites = () => chain;

function stamp<T extends Meta>(r: T): T {
  return { ...r, updatedAt: nowStamp() };
}

function meta(): Meta {
  const now = nowStamp();
  return { id: uid(), createdAt: now, updatedAt: now, deletedAt: null };
}

// Mise à jour d'un tableau d'enregistrements dans un signal + persistance.
function upsertIn<T extends Meta>(sig: { value: T[] }, store: StoreName, record: T): T {
  const r = stamp(record);
  const i = sig.value.findIndex((x) => x.id === r.id);
  sig.value = i === -1 ? [...sig.value, r] : sig.value.map((x) => (x.id === r.id ? r : x));
  persist(store, [r]);
  return r;
}

function upsertMap<T extends Meta>(sig: { value: Map<string, T> }, store: StoreName, record: T): T {
  const r = stamp(record);
  const m = new Map(sig.value);
  m.set(r.id, r);
  sig.value = m;
  persist(store, [r]);
  return r;
}

// ——— Chargement ———

function hydrate(data: Record<DataStore, unknown[]>) {
  batch(() => {
    const s = (data.settings as Settings[]).find((x) => x.id === 'settings');
    if (s) settings.value = { ...defaultSettings(todayISO()), ...s };
    habits.value = data.habits as Habit[];
    habitLogs.value = new Map((data.habitLogs as HabitLog[]).map((l) => [l.id, l]));
    programs.value = data.programs as Program[];
    sessions.value = new Map((data.sessions as WorkoutSession[]).map((x) => [x.id, x]));
    books.value = data.books as Book[];
    readingLogs.value = new Map((data.readingLogs as ReadingLog[]).map((l) => [l.id, l]));
    todos.value = data.todos as Todo[];
  });
}

export async function loadAll(): Promise<void> {
  try {
    today.value = todayISO();
    const data = await readAllData();
    const firstRun = !(data.settings as Settings[]).some((x) => x.id === 'settings');
    hydrate(data);
    if (firstRun) {
      const s = defaultSettings(today.value);
      const p = seedPrograms();
      batch(() => {
        settings.value = s;
        programs.value = p;
      });
      persist('settings', [s]);
      persist('programs', p);
      if (isNative()) {
        const raw = await native.loadBackup().catch(() => null);
        if (raw) {
          const res = validateImport(raw);
          if (res.ok && res.file && res.summary && res.summary.habits + res.summary.sessions + res.summary.books + res.summary.todos > 0)
            nativeRestore.value = { file: res.file, summary: res.summary };
        }
      }
    }
    status.value = 'ready';
    void requestPersistence();
    await flushWrites();
    void autoBackup();
  } catch (e) {
    console.error('[tsnx] chargement impossible', e);
    fatalError.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
}

async function requestPersistence() {
  try {
    if (!navigator.storage?.persisted) return;
    let p = await navigator.storage.persisted();
    if (!p && navigator.storage.persist) p = await navigator.storage.persist();
    persistentStorage.value = p;
  } catch {
    persistentStorage.value = null;
  }
}

// ——— Horloge : changement de jour ———

let clockStarted = false;
export function startClock() {
  if (clockStarted) return;
  clockStarted = true;
  const check = () => {
    const t = todayISO();
    if (t !== today.value) {
      today.value = t;
      void autoBackup();
    }
  };
  const scheduleMidnight = () => setTimeout(() => (check(), scheduleMidnight()), msUntilNextMidnight());
  scheduleMidnight();
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      check();
      retryFailedWrites();
    }
  });
  window.addEventListener('focus', check);
  window.addEventListener('online', retryFailedWrites);
}

// ——— Réglages ———

export function updateSettings(patch: Partial<Settings>) {
  const s = stamp({ ...settings.value, ...patch, id: 'settings' });
  settings.value = s;
  persist('settings', [s]);
}

/** Jours de salle : nouvelle version à partir d'aujourd'hui (le passé n'est pas réécrit). */
export function setGymDays(days: Weekday[]) {
  const t = today.value;
  const sorted = [...new Set(days)].sort() as Weekday[];
  const versions = settings.value.gymDays.filter((v) => v.from < t);
  versions.push({ from: t, days: sorted });
  updateSettings({ gymDays: versions });
}

export const currentGymDays = computed(() => {
  const v = settings.value.gymDays;
  return v.length ? v[v.length - 1].days : [];
});

export function markCelebrated(key: string) {
  if (settings.value.celebrated.includes(key)) return;
  updateSettings({ celebrated: [...settings.value.celebrated, key] });
}

// ——— Habitudes ———

export interface HabitInput {
  name: string;
  icon: string;
  color: string;
  category: string;
  kind: HabitKind;
  unit: string;
  choices: string[];
  schedule: Schedule;
  target: Target | null;
  from: ISODate;
  to: ISODate | null;
}

export function createHabit(input: HabitInput): Habit {
  const order = habits.value.reduce((m, h) => Math.max(m, h.order), -1) + 1;
  const h: Habit = {
    ...meta(),
    name: input.name.trim(),
    icon: input.icon,
    color: input.color,
    category: input.category.trim() || 'Discipline',
    kind: input.kind,
    unit: input.unit.trim(),
    choices: input.choices.map((c) => c.trim()).filter(Boolean),
    versions: [{ from: input.from, schedule: input.schedule, target: input.target }],
    periods: [{ from: input.from, to: input.to }],
    order,
  };
  return upsertIn(habits, 'habits', h);
}

export function addHabits(list: Habit[]) {
  if (!list.length) return;
  const stamped = list.map(stamp);
  habits.value = [...habits.value, ...stamped];
  persist('habits', stamped);
}

/**
 * Modification d'une habitude.
 * Nom, icône, couleur, catégorie, unité, choix : immédiat.
 * Planification / cible : nouvelle version à partir d'aujourd'hui (le passé garde ses règles),
 * sauf si l'habitude n'a pas encore commencé.
 */
export function updateHabit(id: string, patch: Partial<HabitInput>) {
  const h = habits.value.find((x) => x.id === id);
  if (!h) return;
  const t = today.value;
  const next: Habit = { ...h };
  if (patch.name !== undefined) next.name = patch.name.trim() || h.name;
  if (patch.icon !== undefined) next.icon = patch.icon;
  if (patch.color !== undefined) next.color = patch.color;
  if (patch.category !== undefined) next.category = patch.category.trim() || h.category;
  if (patch.unit !== undefined) next.unit = patch.unit.trim();
  if (patch.choices !== undefined) next.choices = patch.choices.map((c) => c.trim()).filter(Boolean);

  if (patch.schedule !== undefined || patch.target !== undefined) {
    const last = h.versions[h.versions.length - 1];
    const v = {
      from: last.from,
      schedule: patch.schedule ?? last.schedule,
      target: patch.target !== undefined ? patch.target : last.target,
    };
    if (JSON.stringify(v.schedule) !== JSON.stringify(last.schedule) || JSON.stringify(v.target) !== JSON.stringify(last.target)) {
      if (habitStart(h) >= t || last.from >= t) {
        next.versions = [...h.versions.slice(0, -1), { ...v, from: last.from }];
      } else {
        next.versions = [...h.versions, { ...v, from: t }];
      }
    }
  }
  if (patch.from !== undefined && habitStart(h) > t && patch.from !== habitStart(h)) {
    // Habitude pas encore commencée : on peut déplacer son début.
    const from = maxDate(patch.from, t);
    next.periods = [{ ...h.periods[0], from }, ...h.periods.slice(1)];
    next.versions = [{ ...next.versions[0], from }, ...next.versions.slice(1)];
  }
  if (patch.to !== undefined) {
    const lastP = next.periods[next.periods.length - 1];
    const to = patch.to === null ? null : maxDate(patch.to, lastP.from);
    next.periods = [...next.periods.slice(0, -1), { ...lastP, to }];
  }
  upsertIn(habits, 'habits', next);
}

/** Archiver : le suivi s'arrête aujourd'hui (aujourd'hui exclu), l'historique est conservé. */
export function archiveHabit(id: string) {
  const h = habits.value.find((x) => x.id === id);
  if (!h) return;
  const y = addDays(today.value, -1);
  const periods = h.periods.map((p) => (p.to === null || p.to > y ? { ...p, to: y } : p)).filter((p) => p.from <= (p.to ?? p.from));
  if (!periods.length) {
    // Commencée aujourd'hui, sans historique : rien à garder.
    deleteHabit(id);
    return;
  }
  const before = h;
  upsertIn(habits, 'habits', { ...h, periods });
  undoToast(`« ${h.name} » archivée`, () => upsertIn(habits, 'habits', before));
}

/** Reprendre une habitude archivée à partir d'aujourd'hui. */
export function resumeHabit(id: string) {
  const h = habits.value.find((x) => x.id === id);
  if (!h) return;
  const t = today.value;
  const last = h.periods[h.periods.length - 1];
  const periods =
    last && (last.to === null || last.to >= addDays(t, -1))
      ? [...h.periods.slice(0, -1), { ...last, to: null }]
      : [...h.periods, { from: t, to: null }];
  upsertIn(habits, 'habits', { ...h, periods });
  toast(`« ${h.name} » reprend aujourd'hui`, { tone: 'success' });
}

/** Supprimer avec l'historique (suppression logique, annulable). */
export function deleteHabit(id: string) {
  const h = habits.value.find((x) => x.id === id);
  if (!h) return;
  const now = nowStamp();
  const logs = [...habitLogs.value.values()].filter((l) => l.habitId === id && !l.deletedAt);
  const delLogs = logs.map((l) => ({ ...l, deletedAt: now, updatedAt: now }));
  upsertIn(habits, 'habits', { ...h, deletedAt: now });
  const m = new Map(habitLogs.value);
  for (const l of delLogs) m.set(l.id, l);
  habitLogs.value = m;
  persist('habitLogs', delLogs);
  undoToast(`« ${h.name} » supprimée`, () => {
    upsertIn(habits, 'habits', { ...h, deletedAt: null });
    const m2 = new Map(habitLogs.value);
    const restored = logs.map(stamp);
    for (const l of restored) m2.set(l.id, l);
    habitLogs.value = m2;
    persist('habitLogs', restored);
  });
}

export function reorderHabits(ids: string[]) {
  const changed: Habit[] = [];
  habits.value = habits.value.map((h) => {
    const i = ids.indexOf(h.id);
    if (i === -1 || h.order === i) return h;
    const n = stamp({ ...h, order: i });
    changed.push(n);
    return n;
  });
  persist('habits', changed);
}

/** Saisie d'une habitude pour un jour (null = effacer). */
export function setHabitValue(habitId: string, date: ISODate, value: HabitValue | null) {
  const id = habitLogId(habitId, date);
  const existing = habitLogs.value.get(id);
  if (value === null || value === false || (typeof value === 'string' && !value.trim())) {
    if (existing && !existing.deletedAt) upsertMap(habitLogs, 'habitLogs', { ...existing, deletedAt: nowStamp() });
    return;
  }
  const base = existing ?? { ...meta(), id, habitId, date, value };
  upsertMap(habitLogs, 'habitLogs', { ...base, value, deletedAt: null });
}

export function getHabitValue(habitId: string, date: ISODate): HabitValue | undefined {
  const l = habitLogs.value.get(habitLogId(habitId, date));
  return l && !l.deletedAt ? l.value : undefined;
}

export function toggleHabitCheck(habitId: string, date: ISODate) {
  setHabitValue(habitId, date, getHabitValue(habitId, date) === true ? null : true);
}

// ——— Sport ———

function newSession(date: ISODate, p: Program): WorkoutSession {
  return {
    ...meta(),
    id: sessionId(date),
    date,
    programId: p.id,
    programName: p.name,
    color: p.color,
    groups: snapshotGroups(p.groups),
    done: [],
    sets: {},
    completedAt: null,
  };
}

/** Séance du jour : existante, sinon créée à partir du programme proposé (ou choisi). */
export function ensureSession(date: ISODate, programId?: string): WorkoutSession | null {
  const existing = sessions.value.get(sessionId(date));
  if (existing && !existing.deletedAt && (!programId || existing.programId === programId)) return existing;
  const p = programId ? programs.value.find((x) => x.id === programId) : nextProgram(programs.value, sessionList.value, date);
  if (!p) return null;
  const s = newSession(date, p);
  if (existing) s.createdAt = existing.createdAt;
  return upsertMap(sessions, 'sessions', s);
}

function saveSession(s: WorkoutSession) {
  const total = allExercises(s.groups).length;
  const complete = total > 0 && allExercises(s.groups).every((e) => s.done.includes(e.id));
  return upsertMap(sessions, 'sessions', { ...s, completedAt: complete ? (s.completedAt ?? nowStamp()) : null });
}

export function toggleExercise(date: ISODate, exerciseId: string) {
  const s = ensureSession(date);
  if (!s) return;
  const ex = allExercises(s.groups).find((e) => e.id === exerciseId);
  const isDone = s.done.includes(exerciseId);
  const done = isDone ? s.done.filter((x) => x !== exerciseId) : [...s.done, exerciseId];
  const sets = { ...s.sets };
  if (ex && setCount(ex.spec)) sets[exerciseId] = isDone ? 0 : setCount(ex.spec);
  return saveSession({ ...s, done, sets });
}

export function setSetsDone(date: ISODate, exerciseId: string, n: number) {
  const s = ensureSession(date);
  if (!s) return;
  const ex = allExercises(s.groups).find((e) => e.id === exerciseId);
  if (!ex) return;
  const total = setCount(ex.spec);
  const value = Math.max(0, Math.min(total, n));
  const sets = { ...s.sets, [exerciseId]: value };
  const done = value >= total ? [...new Set([...s.done, exerciseId])] : s.done.filter((x) => x !== exerciseId);
  saveSession({ ...s, sets, done });
}

/** Valider (ou annuler) d'un coup tous les exercices d'un groupe (appui long sur une coche). */
export function setGroupDone(date: ISODate, groupId: string, value: boolean) {
  const s = ensureSession(date);
  if (!s) return;
  const g = s.groups.find((x) => x.id === groupId);
  if (!g) return;
  const ids = g.exercises.map((e) => e.id);
  const done = value ? [...new Set([...s.done, ...ids])] : s.done.filter((id) => !ids.includes(id));
  const sets = { ...s.sets };
  for (const e of g.exercises) if (setCount(e.spec)) sets[e.id] = value ? setCount(e.spec) : 0;
  saveSession({ ...s, done, sets });
}

/** Changer la séance du jour (efface les coches de la séance en cours, après confirmation dans l'UI). */
export function switchSessionProgram(date: ISODate, programId: string) {
  const p = programs.value.find((x) => x.id === programId);
  if (!p) return;
  const existing = sessions.value.get(sessionId(date));
  const s = newSession(date, p);
  if (existing) s.createdAt = existing.createdAt;
  upsertMap(sessions, 'sessions', s);
}

export function clearSession(date: ISODate) {
  const s = sessions.value.get(sessionId(date));
  if (!s || s.deletedAt) return;
  upsertMap(sessions, 'sessions', { ...s, deletedAt: nowStamp() });
  undoToast('Séance effacée', () => upsertMap(sessions, 'sessions', { ...s, deletedAt: null }));
}

export function saveProgram(p: Program): Program {
  return upsertIn(programs, 'programs', p);
}

/** Nouveau programme non enregistré (brouillon de l'éditeur). */
export function newProgramDraft(name: string, color: string): Program {
  const order = programs.value.reduce((m, p) => Math.max(m, p.order), -1) + 1;
  return { ...meta(), name, color, order, groups: [] };
}

export function deleteProgram(id: string) {
  const p = programs.value.find((x) => x.id === id);
  if (!p) return;
  upsertIn(programs, 'programs', { ...p, deletedAt: nowStamp() });
  undoToast(`« ${p.name} » supprimée (l'historique des séances est conservé)`, () =>
    upsertIn(programs, 'programs', { ...p, deletedAt: null }),
  );
}

export function reorderPrograms(ids: string[]) {
  const changed: Program[] = [];
  programs.value = programs.value.map((p) => {
    const i = ids.indexOf(p.id);
    if (i === -1 || p.order === i) return p;
    const n = stamp({ ...p, order: i });
    changed.push(n);
    return n;
  });
  persist('programs', changed);
}

// ——— Lecture ———

export interface BookInput {
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  notes: string;
  color: string;
}

export function addBook(input: BookInput): Book {
  const t = today.value;
  const total = Math.max(1, Math.round(input.totalPages) || 1);
  const page = clampPage(input.currentPage, total);
  const status: BookStatus = page >= total ? 'done' : page > 0 && input.status === 'toread' ? 'reading' : input.status;
  const order = books.value.reduce((m, b) => Math.max(m, b.order), -1) + 1;
  return upsertIn(books, 'books', {
    ...meta(),
    title: input.title.trim(),
    author: input.author.trim(),
    totalPages: total,
    currentPage: status === 'done' ? total : page,
    basePage: status === 'done' ? total : page,
    status,
    startDate: status === 'toread' ? null : t,
    endDate: status === 'done' ? t : null,
    notes: input.notes,
    color: input.color,
    order,
  });
}

export function updateBook(id: string, patch: Partial<Book>) {
  const b = books.value.find((x) => x.id === id);
  if (!b) return;
  const next = { ...b, ...patch };
  next.totalPages = Math.max(1, Math.round(next.totalPages) || 1);
  next.currentPage = clampPage(next.currentPage, next.totalPages);
  upsertIn(books, 'books', next);
}

/** Nouvelle page actuelle : statut automatique + journal de lecture du jour. */
export function setBookPage(id: string, page: number) {
  const b = books.value.find((x) => x.id === id);
  if (!b) return;
  const t = today.value;
  const patch = applyPage(b, page, t);
  const next = upsertIn(books, 'books', { ...b, ...patch });
  logReading(next, t);
  if (b.status !== 'done' && next.status === 'done') toast(`« ${b.title} » terminé`, { tone: 'success' });
}

function logReading(b: Book, date: ISODate) {
  const id = readingLogId(b.id, date);
  const existing = readingLogs.value.get(id);
  upsertMap(readingLogs, 'readingLogs', { ...(existing ?? { ...meta(), id }), bookId: b.id, date, page: b.currentPage, deletedAt: null });
}

export function setBookStatus(id: string, status: BookStatus) {
  const b = books.value.find((x) => x.id === id);
  if (!b) return;
  const next = upsertIn(books, 'books', { ...b, ...applyStatus(b, status, today.value) });
  if (status === 'done') logReading(next, today.value);
}

export function deleteBook(id: string) {
  const b = books.value.find((x) => x.id === id);
  if (!b) return;
  upsertIn(books, 'books', { ...b, deletedAt: nowStamp() });
  undoToast(`« ${b.title} » supprimé`, () => upsertIn(books, 'books', { ...b, deletedAt: null }));
}

// ——— To-do ———

export interface TodoInput {
  title: string;
  date: ISODate | null;
  time: HHMM | null;
  note: string;
  color: string | null;
}

export function addTodo(input: TodoInput): Todo {
  const order = todos.value.reduce((m, t) => Math.max(m, t.order), -1) + 1;
  return upsertIn(todos, 'todos', {
    ...meta(),
    title: input.title.trim(),
    date: input.date,
    time: input.date ? input.time : null,
    note: input.note.trim(),
    color: input.color,
    done: false,
    doneAt: null,
    order,
  });
}

export function updateTodo(id: string, patch: Partial<TodoInput>) {
  const t = todos.value.find((x) => x.id === id);
  if (!t) return;
  const next = { ...t, ...patch };
  if (!next.date) next.time = null;
  next.title = next.title.trim() || t.title;
  upsertIn(todos, 'todos', next);
}

export function toggleTodo(id: string) {
  const t = todos.value.find((x) => x.id === id);
  if (!t) return;
  upsertIn(todos, 'todos', { ...t, done: !t.done, doneAt: t.done ? null : nowStamp() });
}

export function postponeTodo(id: string, date: ISODate | null) {
  const t = todos.value.find((x) => x.id === id);
  if (!t) return;
  upsertIn(todos, 'todos', { ...t, date, time: date ? t.time : null, done: false, doneAt: null });
}

export function deleteTodo(id: string) {
  const t = todos.value.find((x) => x.id === id);
  if (!t) return;
  upsertIn(todos, 'todos', { ...t, deletedAt: nowStamp() });
  undoToast('To-do supprimée', () => upsertIn(todos, 'todos', { ...t, deletedAt: null }));
}

// ——— Sauvegardes, export, import ———

export function currentData(): Record<DataStore, unknown[]> {
  return {
    settings: [settings.value],
    habits: habits.value,
    habitLogs: [...habitLogs.value.values()],
    programs: programs.value,
    sessions: [...sessions.value.values()],
    books: books.value,
    readingLogs: [...readingLogs.value.values()],
    todos: todos.value,
  };
}

export function currentDataSet(): DataSet {
  return {
    settings: settings.value,
    habits: habits.value,
    habitLogs: [...habitLogs.value.values()],
    programs: programs.value,
    sessions: [...sessions.value.values()],
    books: books.value,
    readingLogs: [...readingLogs.value.values()],
    todos: todos.value,
  };
}

const AUTO_KEEP = 7;

async function storeBackup(kind: BackupRecord['kind'], id: string) {
  const data = currentData();
  const rec: BackupRecord = { id, kind, createdAt: nowStamp(), summary: summarize(data), file: buildExport(data) };
  await putMany('backups', [rec]);
  return rec;
}

/** Sauvegarde automatique quotidienne (7 conservées) + copie native sur Android. */
export async function autoBackup(): Promise<void> {
  if (!settings.value.onboarded) return; // rien à protéger avant la fin de l'accueil
  try {
    await flushWrites();
    const id = `auto:${today.value}`;
    const list = await getAll<BackupRecord>('backups');
    const rec = list.some((b) => b.id === id) ? null : await storeBackup('auto', id);
    const autos = (await getAll<BackupRecord>('backups')).filter((b) => b.kind === 'auto').sort((a, b) => (a.id < b.id ? 1 : -1));
    await removeMany(
      'backups',
      autos.slice(AUTO_KEEP).map((b) => b.id),
    );
    const others = list.filter((b) => b.kind !== 'auto').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    await removeMany(
      'backups',
      others.slice(5).map((b) => b.id),
    );
    if (isNative()) await native.saveBackup(JSON.stringify(rec?.file ?? buildExport(currentData())));
  } catch (e) {
    console.warn('[tsnx] sauvegarde automatique impossible', e);
  }
}

export async function listBackups(): Promise<BackupRecord[]> {
  const list = await getAll<BackupRecord>('backups');
  return list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Remplace toutes les données par celles d'un fichier, après une sauvegarde de sécurité. */
async function replaceWith(file: ExportFile, kind: 'pre-import' | 'pre-restore') {
  await flushWrites();
  await storeBackup(kind, `${kind}:${nowStamp()}`);
  const data = {} as Record<DataStore, unknown[]>;
  for (const s of DATA_STORES) data[s] = file.data[s] ?? [];
  await replaceAll(data);
  hydrate(await readAllData());
  if (!(data.settings as Settings[]).length) updateSettings({});
  void autoBackup();
}

export async function restoreBackup(id: string) {
  const rec = (await getAll<BackupRecord>('backups')).find((b) => b.id === id);
  if (!rec) throw new Error('Sauvegarde introuvable');
  await replaceWith(rec.file, 'pre-restore');
}

export async function importFile(content: string): Promise<{ ok: boolean; errors: string[] }> {
  const res = validateImport(content);
  if (!res.ok || !res.file) return { ok: false, errors: res.errors };
  await replaceWith(res.file, 'pre-import');
  return { ok: true, errors: [] };
}

export async function applyNativeRestore() {
  const r = nativeRestore.value;
  if (!r) return;
  await replaceWith(r.file, 'pre-restore');
  nativeRestore.value = null;
}

export function exportPayload(): string {
  return JSON.stringify(buildExport(currentData()), null, 1);
}

export function markExported() {
  updateSettings({ lastExportAt: nowStamp() });
}

/** Efface toutes les données (après sauvegarde de sécurité) et relance l'accueil. */
export async function resetAll() {
  await flushWrites();
  await storeBackup('pre-restore', `pre-restore:${nowStamp()}`);
  const empty = Object.fromEntries(DATA_STORES.map((s) => [s, []])) as unknown as Record<DataStore, unknown[]>;
  const s = defaultSettings(today.value);
  empty.settings = [s];
  empty.programs = seedPrograms();
  await replaceAll(empty);
  hydrate(await readAllData());
}

// Effet : copie native mise à jour peu après chaque modification (Android), pour qu'une
// désinstallation accidentelle ne coûte au pire que quelques secondes de données.
let nativeTimer: ReturnType<typeof setTimeout> | undefined;
effect(() => {
  // dépendances : toutes les collections
  void [settings.value, habits.value, habitLogs.value, programs.value, sessions.value, books.value, readingLogs.value, todos.value];
  if (status.peek() !== 'ready' || !isNative()) return;
  clearTimeout(nativeTimer);
  nativeTimer = setTimeout(() => void native.saveBackup(JSON.stringify(buildExport(currentData()))).catch(() => {}), 4000);
});
