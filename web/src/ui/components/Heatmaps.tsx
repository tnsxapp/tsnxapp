import { useLayoutEffect, useRef } from 'preact/hooks';
import { calendarLayout } from '../../core/calendar';
import type { DayStatus } from '../../core/day';
import { formatLong, WEEKDAY_LETTERS } from '../../core/dates';
import { heatLevel, isActiveOn, isDue, isDoneOn, type LogIndex } from '../../core/habits';
import type { Habit, ISODate } from '../../core/types';
import { useLongPress } from '../gestures';

/**
 * Calendrier : 7 colonnes (lundi → dimanche), une ligne par semaine depuis le début du programme.
 * L'encart montre 6 semaines ; il se place sur le bloc qui contient aujourd'hui
 * (semaines 1–6, 7–12…) et défile par blocs. Jours à venir grisés, aujourd'hui encadré.
 */

export type CellState = 'blank' | 'future' | 'off' | 'on';
export interface CellSpec {
  state: CellState;
  level?: number;
  label?: string;
}

const WEEKS_PER_PAGE = 6;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function Calendar({
  start,
  end,
  today,
  cell,
  numbers = false,
  label,
  onTap,
  onLong,
}: {
  start: ISODate;
  end: ISODate;
  today: ISODate;
  cell: (d: ISODate) => CellSpec;
  numbers?: boolean;
  label: string;
  onTap?: (d: ISODate) => void;
  onLong?: (d: ISODate) => void;
}) {
  const l = calendarLayout(start, end, today, WEEKS_PER_PAGE);
  const viewport = useRef<HTMLDivElement>(null);

  // Place l'encart sur le bloc de 6 semaines qui contient aujourd'hui.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const position = () => {
      const cells = el.querySelectorAll<HTMLElement>('.cal__cell');
      if (cells.length < 8) return;
      const pitch = cells[7].offsetTop - cells[0].offsetTop;
      el.scrollTop = l.page * WEEKS_PER_PAGE * pitch;
    };
    position();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [l.page]);

  const press = useLongPress<HTMLElement>((el) => el.dataset.date && onLong?.(el.dataset.date), {
    pick: (el) => (onLong ? (el.closest('.cal__cell[data-date]') as HTMLElement | null) : null),
    stopPropagation: true,
  });

  return (
    <div class={`cal${numbers ? ' cal--lg' : ''}`}>
      <div class="cal__head" aria-hidden="true">
        {WEEKDAY_LETTERS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div
        class="cal__viewport"
        ref={viewport}
        role={onTap ? 'grid' : undefined}
        aria-label={label}
        {...(onLong ? press : {})}
        onClick={
          onTap
            ? (e) => {
                const d = (e.target as HTMLElement).closest<HTMLElement>('.cal__cell[data-date]')?.dataset.date;
                if (d) onTap(d);
              }
            : undefined
        }
      >
        <div class="cal__grid">
          {l.days.map((d, i) => {
            const c = cell(d);
            const blank = c.state === 'blank';
            const dayNum = +d.slice(8);
            return (
              <span
                key={d}
                class="cal__cell"
                data-date={blank ? undefined : d}
                data-state={c.state}
                data-l={c.state === 'on' && c.level ? c.level : undefined}
                data-today={d === today ? '' : undefined}
                data-snap={i % (WEEKS_PER_PAGE * 7) === 0 ? '' : undefined}
                role={onTap && !blank ? 'button' : undefined}
                tabIndex={onTap && !blank && c.state !== 'future' ? 0 : undefined}
                aria-label={blank ? undefined : (c.label ?? formatLong(d))}
                aria-hidden={blank ? 'true' : undefined}
                onKeyDown={onTap ? (e) => (e.key === 'Enter' || e.key === ' ') && !blank && onTap(d) : undefined}
              >
                {numbers && !blank && <span class="cal__num">{dayNum === 1 ? `1 ${MONTHS[+d.slice(5, 7) - 1]}` : dayNum}</span>}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Spécification d'une case pour une habitude. */
export function habitCell(h: Habit, idx: LogIndex, today: ISODate, start: ISODate, end: ISODate) {
  return (d: ISODate): CellSpec => {
    if (d < start || d > end) return { state: 'blank' };
    const base = formatLong(d);
    if (d > today) return { state: 'future', label: `${base} : à venir` };
    if (!isActiveOn(h, d)) return { state: 'off', label: `${base} : hors suivi` };
    const done = isDoneOn(h, idx, d);
    const level = heatLevel(h, idx, d);
    if (done || level) return { state: 'on', level, label: `${base} : ${done ? 'fait' : 'en partie'}` };
    if (!isDue(h, d)) return { state: 'off', label: `${base} : pas prévu` };
    return { state: 'on', level: 0, label: `${base} : ${d === today ? 'à faire' : 'non fait'}` };
  };
}

/** Niveau 0–4 d'un jour du programme (journée parfaite = 4). */
export function dayLevel(d: DayStatus | undefined): number | null {
  if (!d || d.required === 0) return null;
  if (d.perfect) return 4;
  const r = d.done / d.required;
  if (r === 0) return 0;
  return r < 0.34 ? 1 : r < 0.67 ? 2 : 3;
}

export function programCell(days: Map<ISODate, DayStatus>, today: ISODate, start: ISODate, end: ISODate) {
  return (d: ISODate): CellSpec => {
    if (d < start || d > end) return { state: 'blank' };
    const base = formatLong(d);
    if (d > today) return { state: 'future', label: `${base} : à venir` };
    const st = days.get(d);
    const lvl = dayLevel(st);
    if (lvl === null) return { state: 'off', label: `${base} : aucun objectif` };
    return {
      state: 'on',
      level: lvl,
      label: `${base} : ${st!.perfect ? 'journée parfaite' : `${st!.done} sur ${st!.required}`}`,
    };
  };
}

export function HeatLegend() {
  return (
    <div class="legend" aria-hidden="true">
      <span>Moins</span>
      <span class="cal__swatch" data-state="on" />
      <span class="cal__swatch" data-state="on" data-l="1" />
      <span class="cal__swatch" data-state="on" data-l="2" />
      <span class="cal__swatch" data-state="on" data-l="3" />
      <span class="cal__swatch" data-state="on" data-l="4" />
      <span>Journée parfaite</span>
      <span style={{ marginLeft: 8 }} class="cal__swatch" data-state="future" />
      <span>À venir / sans objectif</span>
    </div>
  );
}
