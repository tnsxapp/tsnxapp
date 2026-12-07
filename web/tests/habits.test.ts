import { describe, expect, it } from 'vitest';
import { buildLogIndex, habitStats, habitStreak, isDoneOn, isDue, isRequired, meetsTarget } from '../src/core/habits';
import { habit, log } from './helpers';

describe('planification', () => {
  it('certains jours de la semaine', () => {
    const h = habit({ schedule: { type: 'weekdays', days: [0, 2, 4] } }); // lun, mer, ven
    expect(isDue(h, '2026-12-07')).toBe(true); // lundi
    expect(isDue(h, '2026-12-08')).toBe(false); // mardi
    expect(isDue(h, '2026-12-11')).toBe(true); // vendredi
  });

  it('tous les N jours à partir du début de version', () => {
    const h = habit({ from: '2026-12-01', schedule: { type: 'interval', every: 3 } });
    expect(isDue(h, '2026-12-01')).toBe(true);
    expect(isDue(h, '2026-12-02')).toBe(false);
    expect(isDue(h, '2026-12-04')).toBe(true);
    expect(isDue(h, '2026-11-28')).toBe(false); // avant le début
  });

  it('X fois par semaine : affichée chaque jour mais jamais obligatoire', () => {
    const h = habit({ schedule: { type: 'weekly', times: 3 } });
    expect(isDue(h, '2026-12-07')).toBe(true);
    expect(isRequired(h, '2026-12-07')).toBe(false);
  });

  it('versions : un changement de planification ne réécrit pas le passé', () => {
    const h = habit({
      versions: [
        { from: '2026-01-01', schedule: { type: 'daily' }, target: null },
        { from: '2026-12-07', schedule: { type: 'weekdays', days: [5, 6] }, target: null },
      ],
    });
    expect(isDue(h, '2026-12-01')).toBe(true); // mardi, ancienne version quotidienne
    expect(isDue(h, '2026-12-08')).toBe(false); // mardi, nouvelle version week-end
    expect(isDue(h, '2026-12-12')).toBe(true); // samedi
  });

  it('périodes : archivage puis reprise, les jours d’arrêt sont neutres', () => {
    const h = habit({
      periods: [
        { from: '2026-01-01', to: '2026-06-30' },
        { from: '2026-09-01', to: null },
      ],
    });
    expect(isDue(h, '2026-06-30')).toBe(true);
    expect(isDue(h, '2026-07-15')).toBe(false);
    expect(isDue(h, '2026-09-01')).toBe(true);
  });

  it('une habitude supprimée n’est plus due', () => {
    const h = { ...habit(), deletedAt: '2026-12-01T00:00:00Z' };
    expect(isDue(h, '2026-12-07')).toBe(false);
  });
});

describe('réussite selon le type de saisie', () => {
  it('nombre avec cible', () => {
    const h = habit({ kind: 'number', unit: 'L' });
    expect(meetsTarget(h, 2, { op: 'gte', value: 2 })).toBe(true);
    expect(meetsTarget(h, 1.5, { op: 'gte', value: 2 })).toBe(false);
    expect(meetsTarget(h, 1, { op: 'lte', value: 2 })).toBe(true);
    expect(meetsTarget(h, 0, null)).toBe(true); // saisi sans cible = fait
  });

  it('heure avec cible du soir : 00:30 est après 23:00', () => {
    const h = habit({ kind: 'time' });
    expect(meetsTarget(h, '22:45', { op: 'before', value: '23:00' })).toBe(true);
    expect(meetsTarget(h, '00:30', { op: 'before', value: '23:00' })).toBe(false);
    expect(meetsTarget(h, '06:30', { op: 'before', value: '07:00' })).toBe(true);
    expect(meetsTarget(h, '07:30', { op: 'before', value: '07:00' })).toBe(false);
  });

  it('plage horaire (sommeil) : durée calculée ≥ cible', () => {
    const h = habit({ kind: 'timeRange' });
    expect(meetsTarget(h, { start: '23:30', end: '07:00' }, { op: 'gte', value: 420 })).toBe(true); // 7 h 30
    expect(meetsTarget(h, { start: '01:00', end: '07:00' }, { op: 'gte', value: 420 })).toBe(false); // 6 h
  });

  it('texte et choix', () => {
    expect(meetsTarget(habit({ kind: 'text' }), '  ', null)).toBe(false);
    expect(meetsTarget(habit({ kind: 'text' }), 'Bien', null)).toBe(true);
    expect(meetsTarget(habit({ kind: 'choice', choices: ['A'] }), 'A', null)).toBe(true);
  });

  it('la cible appliquée est celle de la version du jour', () => {
    const h = habit({
      kind: 'number',
      versions: [
        { from: '2026-01-01', schedule: { type: 'daily' }, target: { op: 'gte', value: 10 } },
        { from: '2026-12-01', schedule: { type: 'daily' }, target: { op: 'gte', value: 20 } },
      ],
    });
    const idx = buildLogIndex([log('h1', '2026-11-30', 15), log('h1', '2026-12-02', 15)]);
    expect(isDoneOn(h, idx, '2026-11-30')).toBe(true);
    expect(isDoneOn(h, idx, '2026-12-02')).toBe(false);
  });
});

describe('séries et statistiques', () => {
  it('série quotidienne : aujourd’hui non fait ne casse pas la série', () => {
    const h = habit({ from: '2026-12-01' });
    const idx = buildLogIndex(['2026-12-04', '2026-12-05', '2026-12-06'].map((d) => log('h1', d, true)));
    const s = habitStreak(h, idx, '2026-12-07');
    expect(s.current).toBe(3);
    expect(s.best).toBe(3);
  });

  it('série : un jour prévu manqué la casse, un jour non prévu non', () => {
    const h = habit({ from: '2026-11-30', schedule: { type: 'weekdays', days: [0, 2, 4] } }); // L M V
    // lun 30/11, mer 2/12, ven 4/12 faits ; lun 7/12 fait → série 4 malgré mar/jeu/sam/dim
    const idx = buildLogIndex(['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07'].map((d) => log('h1', d, true)));
    expect(habitStreak(h, idx, '2026-12-07').current).toBe(4);
    // mer 9/12 manqué → série 0 le jeudi
    expect(habitStreak(h, idx, '2026-12-10').current).toBe(0);
    expect(habitStreak(h, idx, '2026-12-10').best).toBe(4);
  });

  it('série hebdomadaire en semaines', () => {
    const h = habit({ from: '2026-11-23', schedule: { type: 'weekly', times: 2 } });
    const idx = buildLogIndex(['2026-11-23', '2026-11-25', '2026-11-30', '2026-12-03', '2026-12-07'].map((d) => log('h1', d, true)));
    const s = habitStreak(h, idx, '2026-12-08');
    expect(s.unit).toBe('semaine');
    expect(s.current).toBe(2); // semaine en cours (1/2) ne casse pas
  });

  it('statistiques : total, taux, moyenne', () => {
    const h = habit({ from: '2026-12-01', kind: 'number', target: { op: 'gte', value: 2 } });
    const idx = buildLogIndex([log('h1', '2026-12-01', 2), log('h1', '2026-12-02', 1), log('h1', '2026-12-03', 3)]);
    const st = habitStats(h, idx, '2026-12-04');
    expect(st.total).toBe(2);
    expect(st.due).toBe(3); // 1er, 2, 3 (aujourd'hui pas encore fait ne compte pas)
    expect(st.rate).toBeCloseTo(2 / 3);
    expect(st.average).toBe(2);
  });

  it('moyenne des heures de coucher autour de minuit', () => {
    const h = habit({ from: '2026-12-01', kind: 'time', target: { op: 'before', value: '23:30' } });
    const idx = buildLogIndex([log('h1', '2026-12-01', '23:30'), log('h1', '2026-12-02', '00:30')]);
    expect(habitStats(h, idx, '2026-12-03').average).toBe(0); // minuit
  });
});
