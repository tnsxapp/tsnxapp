import { useState } from 'preact/hooks';
import { Check, Flame, Hand, LayoutGrid, Plus, X } from 'lucide-preact';
import { addDays, formatWeekdayShort, relativeDay } from '../../core/dates';
import { currentVersion, habitStreak, isDue, isFinished, isWeekly, weekCount } from '../../core/habits';
import type { Habit } from '../../core/types';
import { liveHabits, logIndex, progress, settings, today, updateSettings } from '../../data/store';
import { HabitIcon } from '../icons';
import { cv } from '../theme';
import { Empty, PageHead } from '../components/basics';
import { Calendar, habitCell } from '../components/Heatmaps';
import { useLongPress } from '../gestures';
import { correctDay, habitButtonLabel, logHabit, openHabitActions, openHabitDetail, openHabitEditor, quickLog } from './HabitSheets';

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
  const p = progress.value;
  const cardPress = useLongPress(() => openHabitActions(h));
  // Appui long sur « Saisir » : reprendre la dernière valeur (habitudes à valeur uniquement).
  const valuePress = useLongPress(() => quickLog(h, t));
  const quick = h.kind !== 'check' && h.kind !== 'text';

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
        class={`habit-card__btn habit-card__btn--done${quick ? ' long-pressable' : ''}`}
        {...(quick ? valuePress : {})}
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
        class={`habit-card__btn habit-card__btn--todo${quick ? ' long-pressable' : ''}`}
        {...(quick ? valuePress : {})}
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
      <div
        class="habit-card__body long-pressable"
        role="button"
        tabIndex={0}
        {...cardPress}
        onClick={() => openHabitDetail(h.id)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openHabitDetail(h.id))}
        aria-label={`${h.name} : voir la fiche et les statistiques. Appui long : options.`}
      >
        <div class="habit-card__head">
          <span class="habit-card__icon">
            <HabitIcon name={h.icon} size={19} strokeWidth={2.4} />
          </span>
          <span class="habit-card__name">{h.name}</span>
        </div>
        <Calendar
          start={p.start}
          end={p.end}
          today={t}
          cell={habitCell(h, idx, t, p.start, p.end)}
          label={`Calendrier de ${h.name}`}
          onLong={(d) => correctDay(h, d)}
        />
      </div>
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

      {active.length > 0 && !settings.value.tips.includes('gestures') && (
        <div class="gesture-tip" role="note">
          <Hand size={18} style={{ flexShrink: 0, marginTop: 1, color: 'var(--brand)' }} />
          <div class="grow">
            <b>Appuis longs</b> : maintiens une <b>case</b> pour corriger ce jour, une <b>carte</b> pour ses options, et <b>« Saisir »</b>{' '}
            pour reprendre ta dernière valeur.
          </div>
          <button
            type="button"
            class="icon-btn icon-btn--plain"
            style={{ width: 32, height: 32 }}
            aria-label="Fermer l'astuce"
            onClick={() => updateSettings({ tips: [...settings.value.tips, 'gestures'] })}
          >
            <X size={16} />
          </button>
        </div>
      )}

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
