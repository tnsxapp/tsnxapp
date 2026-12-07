import { PALETTE } from '../core/colors';
import type { ExerciseGroup, Habit, HabitKind, ISODate, Program, Schedule, Settings, Target } from '../core/types';
import { nowStamp, uid } from '../core/ids';

/**
 * Données initiales.
 * Seuls les programmes sportifs de l'utilisateur sont préchargés (fournis par lui).
 * Les habitudes suggérées ne sont créées que si l'utilisateur les choisit à l'accueil.
 */

const sets = (sets: number, reps: number | 'fail') => ({ kind: 'sets' as const, sets, reps });

function group(prefix: string, name: string, exercises: [string, ExerciseGroup['exercises'][number]['spec']][]): ExerciseGroup {
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  return {
    id: `${prefix}-${slug(name)}`,
    name,
    exercises: exercises.map(([n, spec]) => ({ id: `${prefix}-${slug(name)}-${slug(n)}`, name: n, spec })),
  };
}

const cardio = (p: string) =>
  group(p, 'Cardio', [
    ['Elliptique', { kind: 'duration', min: 20, max: 25 }],
    ['Corde à sauter', { kind: 'count', value: 500, unit: 'sauts' }],
    ['Escalier', { kind: 'duration', min: 10 }],
  ]);

const pecs = (p: string) =>
  group(p, 'Pecs', [
    ['Chest flies', sets(4, 12)],
    ['Chest press machine', sets(4, 12)],
  ]);

export function seedPrograms(): Program[] {
  const now = nowStamp();
  const base = { createdAt: now, updatedAt: now, deletedAt: null };
  return [
    {
      ...base,
      id: 'program-seance-1',
      name: 'Séance n°1',
      color: '#FF5A1F',
      order: 0,
      groups: [
        cardio('s1'),
        pecs('s1'),
        group('s1', 'Bras', [
          ['Biceps / triceps superset', sets(4, 'fail')],
          ['Biceps poulie', sets(4, 'fail')],
          ['Triceps poulie', sets(4, 'fail')],
        ]),
        group('s1', 'Dos', [
          ['Lateral pulldown', sets(4, 12)],
          ['Seated row', sets(4, 12)],
        ]),
      ],
    },
    {
      ...base,
      id: 'program-seance-2',
      name: 'Séance n°2',
      color: '#FFB020',
      order: 1,
      groups: [
        cardio('s2'),
        pecs('s2'),
        group('s2', 'Bras', [
          ['Arm superset', sets(4, 'fail')],
          ['Biceps / triceps poulie', sets(4, 'fail')],
        ]),
        group('s2', 'Épaules', [
          ['Lat. raises / front raise', sets(4, 10)],
          ['Shoulder press', sets(4, 10)],
          ['Face pull', sets(4, 10)],
        ]),
      ],
    },
  ];
}

export function defaultSettings(today: ISODate): Settings {
  const now = nowStamp();
  return {
    id: 'settings',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: '',
    startDate: today,
    theme: 'auto',
    gymDays: [],
    onboarded: false,
    celebrated: [],
    reminders: { dailyEnabled: false, dailyTime: '21:00' },
    lastExportAt: null,
    avatar: null,
    tips: [],
  };
}

export interface HabitTemplate {
  key: string;
  name: string;
  icon: string;
  color: string;
  category: string;
  kind: HabitKind;
  unit?: string;
  schedule: Schedule;
  target: Target | null;
  hint: string;
  suggested: boolean;
}

const color = (name: string) => PALETTE.find((p) => p.name === name)!.hex;

/** Modèles proposés à l'accueil et dans « Ajouter » — rien n'est créé sans le choix de l'utilisateur. */
export const HABIT_TEMPLATES: HabitTemplate[] = [
  {
    key: 'sleep',
    name: 'Sommeil',
    icon: 'moon',
    color: color('Violet'),
    category: 'Sommeil',
    kind: 'timeRange',
    schedule: { type: 'daily' },
    target: { op: 'gte', value: 420 },
    hint: 'Coucher et réveil, durée calculée · objectif 7 h',
    suggested: true,
  },
  {
    key: 'fast',
    name: 'Jeûne',
    icon: 'hourglass',
    color: color('Ambre'),
    category: 'Alimentation',
    kind: 'check',
    schedule: { type: 'daily' },
    target: null,
    hint: 'Case à cocher, tous les jours',
    suggested: true,
  },
  {
    key: 'omad',
    name: 'OMAD',
    icon: 'utensils',
    color: color('Menthe'),
    category: 'Alimentation',
    kind: 'check',
    schedule: { type: 'daily' },
    target: null,
    hint: 'Un seul repas dans la journée',
    suggested: true,
  },
  {
    key: 'water',
    name: 'Eau',
    icon: 'droplet',
    color: color('Cyan'),
    category: 'Santé',
    kind: 'number',
    unit: 'L',
    schedule: { type: 'daily' },
    target: { op: 'gte', value: 2 },
    hint: 'Valeur numérique · objectif 2 L',
    suggested: false,
  },
  {
    key: 'read',
    name: 'Lire',
    icon: 'book-open',
    color: color('Pervenche'),
    category: 'Lecture',
    kind: 'number',
    unit: 'pages',
    schedule: { type: 'daily' },
    target: { op: 'gte', value: 20 },
    hint: 'Valeur numérique · objectif 20 pages',
    suggested: false,
  },
  {
    key: 'no-social',
    name: 'Pas de réseaux sociaux',
    icon: 'smartphone',
    color: color('Rose tsnx'),
    category: 'Discipline',
    kind: 'check',
    schedule: { type: 'daily' },
    target: null,
    hint: 'Case à cocher, tous les jours',
    suggested: false,
  },
];

export function habitFromTemplate(t: HabitTemplate, from: ISODate, order: number): Habit {
  const now = nowStamp();
  return {
    id: uid(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: t.name,
    icon: t.icon,
    color: t.color,
    category: t.category,
    kind: t.kind,
    unit: t.unit ?? '',
    choices: [],
    versions: [{ from, schedule: t.schedule, target: t.target }],
    periods: [{ from, to: null }],
    order,
  };
}
