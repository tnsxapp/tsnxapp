import { useEffect, useRef } from 'preact/hooks';
import type { DayStatus } from '../../core/day';
import { addDays, dateRange, formatLong, startOfWeek } from '../../core/dates';
import { heatLevel, isActiveOn, isDue, isDoneOn, type LogIndex } from '../../core/habits';
import type { Habit, ISODate } from '../../core/types';

/** Grille de la carte d'habitude : 10 semaines (colonnes) × 7 jours (lignes), la semaine en cours à droite. */
export function HabitGrid({ habit, idx, today, weeks = 10 }: { habit: Habit; idx: LogIndex; today: ISODate; weeks?: number }) {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const days = dateRange(first, addDays(startOfWeek(today), 6));
  return (
    <div class="habit-card__grid" aria-hidden="true">
      {days.map((d) => {
        if (d > today) return <span key={d} class="heat__cell" data-future />;
        const active = isActiveOn(habit, d);
        const due = active && isDue(habit, d);
        const level = active ? heatLevel(habit, idx, d) : 0;
        const done = active && isDoneOn(habit, idx, d);
        return (
          <span
            key={d}
            class="heat__cell"
            data-l={done || level ? level : undefined}
            data-off={!due && !done ? '' : undefined}
            data-today={d === today ? '' : undefined}
          />
        );
      })}
    </div>
  );
}

/** Niveau 0–4 d'un jour du programme (journée parfaite = 4). */
export function dayLevel(d: DayStatus | undefined): number | null {
  if (!d || d.required === 0) return null;
  if (d.perfect) return 4;
  const r = d.done / d.required;
  if (r === 0) return 0;
  return r < 0.34 ? 1 : r < 0.67 ? 2 : 3;
}

/** Calendrier de l'année du programme (53 semaines), défilable, centré sur la semaine en cours. */
export function YearHeatmap({
  start,
  end,
  today,
  days,
  onSelect,
}: {
  start: ISODate;
  end: ISODate;
  today: ISODate;
  days: Map<ISODate, DayStatus>;
  onSelect: (d: ISODate) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const first = startOfWeek(start);
  const last = addDays(startOfWeek(end), 6);
  const all = dateRange(first, last);
  useEffect(() => {
    const el = scroller.current?.querySelector('[data-today]') as HTMLElement | null;
    if (el && scroller.current) scroller.current.scrollLeft = Math.max(0, el.offsetLeft - scroller.current.clientWidth * 0.7);
  }, []);
  return (
    <div class="year" ref={scroller}>
      <div class="heat" style={{ gridTemplateRows: 'repeat(7, var(--heat-size))' }} role="grid" aria-label="Calendrier de l'année">
        {all.map((d) => {
          if (d < start || d > end) return <span key={d} class="heat__cell" data-future />;
          if (d > today) return <span key={d} class="heat__cell" data-off style={{ opacity: 0.5 }} />;
          const st = days.get(d);
          const lvl = dayLevel(st);
          const label = `${formatLong(d)} : ${
            !st || st.required === 0 ? 'aucun objectif' : st.perfect ? 'journée parfaite' : `${st.done} sur ${st.required}`
          }`;
          return (
            <button
              type="button"
              key={d}
              class="heat__cell"
              data-l={lvl && lvl > 0 ? lvl : undefined}
              data-off={lvl === null ? '' : undefined}
              data-today={d === today ? '' : undefined}
              aria-label={label}
              title={label}
              onClick={() => onSelect(d)}
              style={{ padding: 0 }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function HeatLegend() {
  return (
    <div class="legend" aria-hidden="true">
      <span>Moins</span>
      <span class="heat__cell" />
      <span class="heat__cell" data-l="1" />
      <span class="heat__cell" data-l="2" />
      <span class="heat__cell" data-l="3" />
      <span class="heat__cell" data-l="4" />
      <span>Journée parfaite</span>
      <span style={{ marginLeft: 8 }} class="heat__cell" data-off />
      <span>Sans objectif</span>
    </div>
  );
}
