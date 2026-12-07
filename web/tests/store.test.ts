import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readAllData } from '../src/data/db';
import * as store from '../src/data/store';
import { validateImport } from '../src/data/backup';

describe('persistance (IndexedDB)', () => {
  it('premier lancement : réglages + tes deux séances préchargées', async () => {
    await store.loadAll();
    expect(store.status.value).toBe('ready');
    expect(store.livePrograms.value.map((p) => p.name)).toEqual(['Séance n°1', 'Séance n°2']);
    const counts = store.livePrograms.value.map((p) => p.groups.reduce((n, g) => n + g.exercises.length, 0));
    expect(counts).toEqual([10, 10]);
    await store.flushWrites();
    const raw = await readAllData();
    expect(raw.settings).toHaveLength(1);
    expect(raw.programs).toHaveLength(2);
  });

  it('chaque action est enregistrée sans sauvegarde manuelle', async () => {
    const t = store.today.value;
    const h = store.createHabit({
      name: 'Jeûne',
      icon: 'hourglass',
      color: '#FFB020',
      category: 'Alimentation',
      kind: 'check',
      unit: '',
      choices: [],
      schedule: { type: 'daily' },
      target: null,
      from: t,
      to: null,
    });
    store.toggleHabitCheck(h.id, t);
    store.setGymDays([0, 1, 2, 3, 4, 5, 6]);
    const p1 = store.livePrograms.value[0];
    store.toggleExercise(t, p1.groups[0].exercises[0].id);
    const b = store.addBook({
      title: 'Livre',
      author: 'A',
      totalPages: 200,
      currentPage: 0,
      status: 'toread',
      notes: '',
      color: '#9DB2F7',
    });
    store.setBookPage(b.id, 40);
    store.addTodo({ title: 'Appeler', date: t, time: '18:00', note: '', color: null });
    await store.flushWrites();

    const raw = await readAllData();
    expect(raw.habits).toHaveLength(1);
    expect(raw.habitLogs).toHaveLength(1);
    expect(raw.sessions).toHaveLength(1);
    expect((raw.books[0] as { status: string }).status).toBe('reading');
    expect(raw.readingLogs).toHaveLength(1);
    expect(raw.todos).toHaveLength(1);

    // État du jour : habitude faite, séance commencée mais pas terminée
    expect(store.todayStatus.value.required).toBe(2);
    expect(store.todayStatus.value.done).toBe(1);
    expect(store.mountain.value.steps).toBe(0);

    // On termine la séance → journée parfaite → la montagne monte
    for (const g of p1.groups) for (const e of g.exercises) if (e.id !== p1.groups[0].exercises[0].id) store.toggleExercise(t, e.id);
    expect(store.todayStatus.value.perfect).toBe(true);
    expect(store.mountain.value.steps).toBe(1);
    // Décocher le même jour fait redescendre
    store.toggleHabitCheck(h.id, t);
    expect(store.mountain.value.steps).toBe(0);
    store.toggleHabitCheck(h.id, t);
  });

  it('les données survivent à un rechargement', async () => {
    await store.flushWrites();
    store.habits.value = [];
    store.todos.value = [];
    await store.loadAll();
    expect(store.liveHabits.value).toHaveLength(1);
    expect(store.liveTodos.value).toHaveLength(1);
    expect(store.mountain.value.steps).toBe(1);
  });

  it('modifier la planification ne réécrit pas le passé', () => {
    const h = store.liveHabits.value[0];
    store.updateHabit(h.id, { schedule: { type: 'weekdays', days: [5, 6] } });
    const v = store.liveHabits.value[0].versions;
    // créée aujourd'hui : la version du jour est remplacée, pas empilée
    expect(v).toHaveLength(1);
    expect(v[0].schedule).toEqual({ type: 'weekdays', days: [5, 6] });
  });

  it('export → import : aller-retour sans perte', async () => {
    const payload = store.exportPayload();
    const res = validateImport(payload);
    expect(res.ok).toBe(true);
    expect(res.summary?.habits).toBe(1);
    // On efface tout puis on réimporte
    await store.resetAll();
    expect(store.liveHabits.value).toHaveLength(0);
    const r = await store.importFile(payload);
    expect(r.ok).toBe(true);
    expect(store.liveHabits.value).toHaveLength(1);
    expect(store.liveBooks.value[0].currentPage).toBe(40);
    // une sauvegarde de sécurité a été créée avant chaque remplacement
    const backups = await store.listBackups();
    expect(backups.filter((b) => b.kind !== 'auto').length).toBeGreaterThanOrEqual(2);
  });

  it('un fichier invalide est refusé sans rien effacer', async () => {
    const r = await store.importFile('{"app":"autre"}');
    expect(r.ok).toBe(false);
    expect(store.liveHabits.value).toHaveLength(1);
    expect(validateImport('pas du json').ok).toBe(false);
  });

  it('suppression annulable et suppression logique', async () => {
    const t = store.liveTodos.value[0];
    store.deleteTodo(t.id);
    expect(store.liveTodos.value).toHaveLength(0);
    await store.flushWrites();
    const raw = (await readAllData()).todos as { deletedAt: string | null }[];
    expect(raw).toHaveLength(1);
    expect(raw[0].deletedAt).not.toBeNull();
  });
});
