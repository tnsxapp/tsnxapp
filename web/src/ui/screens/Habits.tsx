import { useState } from 'preact/hooks';
import { Check, Flame, LayoutGrid, Plus } from 'lucide-preact';
import { addDays, formatWeekdayShort, relativeDay } from '../../core/dates';
import { currentVersion, habitStreak, isDue, isFinished, isWeekly, weekCount } from '../../core/habits';
import type { Habit } from '../../core/types';
import { liveHabits, logIndex, today } from '../../data/store';
import { HabitIcon } from '../icons';
import { cv } from '../theme';
import { Empty, PageHead } from '../components/basics';
import { HabitGrid } from '../components/Heatmaps';
import { habitButtonLabel, logHabit, openHabitDetail, openHabitEditor } from './HabitSheets';

function nextDue(h: Habit, from: string): string | null {
  for (let i = 1; i <= 60; i++) {
    const d = addDays(from, i);
    if (isDue(h, d)) return d;
  }
  return null;
}

export function HabitCard({ h }: { h: Habit }) {
  const t = today.value;
  const idx = logIndex.value;
  const { label, done, due } = habitButtonLabel(h, t);
  const streak = habitStreak(h, idx, t);
  const weekly = isWeekly(h, t);
  const [burst, setBurst] = useState(0);

  let button;
  if (!due) {
    const n = nextDue(h, t);
    button = (
      <button type="button" class="habit-card__btn habit-card__btn--off" disabled>
        {n ? `Prochaine : ${relativeDay(n, t) === 'demain' ? 'demain' : formatWeekdayShort(n)}` : 'Pas prévue'}
      </button>
    );
  } else if (done) {
    const v = currentVersion(h);
    button = (
      <button
        type="button"
        class="habit-card__btn habit-card__btn--done"
        onClick={() => logHabit(h, t)}
        aria-label={h.kind === 'check' ? `${h.name} : annuler la validation` : `${h.name} : modifier (${label})`}
      >
        <Check key={burst} class="check check-burst" size={20} strokeWidth={3} />
        {weekly && v.schedule.type === 'weekly' ? (
          <span>
            {weekCount(h, idx, t)}/{v.schedule.times}
          </span>
        ) : h.kind !== 'check' ? (
          <span class="ellipsis">{label}</span>
        ) : streak.current > 1 ? (
          <span class="habit-card__streak">
            <Flame size={15} strokeWidth={2.6} /> {streak.current}
          </span>
        ) : null}
      </button>
    );
  } else {
    button = (
      <button
        type="button"
        class="habit-card__btn habit-card__btn--todo"
        onClick={() => {
          logHabit(h, t);
          setBurst((b) => b + 1);
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div class="habit-card" style={cv(h.color)}>
      <button
        type="button"
        class="habit-card__body"
        onClick={() => openHabitDetail(h.id)}
        aria-label={`${h.name} : voir la fiche et les statistiques`}
      >
        <div class="habit-card__head">
          <span class="habit-card__icon">
            <HabitIcon name={h.icon} size={19} strokeWidth={2.4} />
          </span>
          <span class="habit-card__name">{h.name}</span>
        </div>
        <HabitGrid habit={h} idx={idx} today={t} />
      </button>
      {button}
    </div>
  );
}

export function HabitsScreen() {
  const t = today.value;
  const all = liveHabits.value;
  const active = all.filter((h) => !isFinished(h, t) && h.periods[0].from <= addDays(t, 365));
  const finished = all.filter((h) => isFinished(h, t));
  const categories = [...new Set(active.map((h) => h.category))];
  const [cat, setCat] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const shown = active.filter((h) => !cat || h.category === cat);

  return (
    <main class="page">
      <PageHead title="Habitudes">
        <button type="button" class="pill-btn" onClick={() => openHabitEditor()}>
          Ajouter
          <span class="pill-btn__icon">
            <Plus size={18} strokeWidth={2.8} />
          </span>
        </button>
      </PageHead>

      {categories.length > 1 && (
        <div class="chips chips--scroll" style={{ marginBottom: 14 }}>
          <button type="button" class="chip" aria-pressed={!cat} onClick={() => setCat(null)}>
            Toutes
          </button>
          {categories.map((c) => (
            <button type="button" key={c} class="chip" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {active.length === 0 ? (
        <div class="card">
          <Empty
            icon={<LayoutGrid size={28} />}
            title="Aucune habitude pour l'instant"
            text="Crée tes habitudes : sommeil, jeûne, OMAD ou tout ce que tu veux suivre, avec le type de saisie qui convient."
          >
            <button type="button" class="btn btn--primary" onClick={() => openHabitEditor()}>
              <Plus size={18} /> Créer une habitude
            </button>
          </Empty>
        </div>
      ) : (
        <div class="habit-grid">
          {shown.map((h) => (
            <HabitCard key={h.id} h={h} />
          ))}
        </div>
      )}

      {finished.length > 0 && (
        <section class="section">
          <div class="section-head">
            <h2>Archivées</h2>
            <button type="button" class="link" onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? 'Masquer' : `Afficher (${finished.length})`}
            </button>
          </div>
          {showArchived && (
            <div class="list">
              {finished.map((h) => (
                <button type="button" class="list-item" key={h.id} style={cv(h.color)} onClick={() => openHabitDetail(h.id)}>
                  <span class="list-item__icon">
                    <HabitIcon name={h.icon} size={19} />
                  </span>
                  <span class="grow">
                    <span class="list-item__title">{h.name}</span>
                    <span class="list-item__sub" style={{ display: 'block' }}>
                      {h.category} · historique conservé
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
