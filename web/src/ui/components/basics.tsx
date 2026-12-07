import type { ComponentChildren, JSX } from 'preact';
import { WEEKDAY_LETTERS, WEEKDAY_NAMES } from '../../core/dates';
import type { Weekday } from '../../core/types';
import { LOGO_ROCK, LOGO_SILHOUETTE } from '../logo-data';

export function Ring({
  value,
  size = 64,
  stroke = 6,
  label,
  color,
  track,
  fontSize,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: ComponentChildren;
  color?: string;
  track?: string;
  fontSize?: number;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  const style: Record<string, string> = {};
  if (color) style['--ring-color'] = color;
  if (track) style['--ring-track'] = track;
  return (
    <div class="ring" style={{ ...style, width: size, height: size }} role="img" aria-label={`${Math.round(v * 100)} %`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle class="ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" stroke-width={stroke} />
        <circle
          class="ring__value"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke-width={stroke}
          stroke-linecap="round"
          stroke-dasharray={c}
          stroke-dashoffset={c * (1 - v)}
          style={{ opacity: v > 0 ? 1 : 0 }}
        />
      </svg>
      {label !== undefined && (
        <div class="ring__label" style={{ fontSize: fontSize ?? Math.round(size * 0.24) }}>
          {label}
        </div>
      )}
    </div>
  );
}

export function Bar({ value, color, track, height }: { value: number; color?: string; track?: string; height?: number }) {
  const style: Record<string, string | number> = {};
  if (color) style['--bar-color'] = color;
  if (track) style['--bar-track'] = track;
  if (height) style.height = height;
  return (
    <div class="bar" style={style} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div class="bar__fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  sub,
  icon,
}: {
  label: string;
  value: ComponentChildren;
  unit?: string;
  sub?: ComponentChildren;
  icon?: ComponentChildren;
}) {
  return (
    <div class="stat">
      <div class="stat__label">
        {icon}
        {label}
      </div>
      <div class="stat__value">
        {value}
        {unit && <span class="stat__unit">{unit}</span>}
      </div>
      {sub && <div class="stat__sub">{sub}</div>}
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: ComponentChildren;
  title: string;
  text?: string;
  children?: ComponentChildren;
}) {
  return (
    <div class="empty">
      <div class="empty__icon">{icon}</div>
      <div class="empty__title">{title}</div>
      {text && <p class="small">{text}</p>}
      {children}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" class="switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />;
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={String(o.value)} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function DayChips({
  value,
  onChange,
  style,
}: {
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  style?: JSX.CSSProperties | Record<string, string>;
}) {
  return (
    <div class="day-chips" style={style} role="group" aria-label="Jours de la semaine">
      {WEEKDAY_LETTERS.map((l, i) => {
        const d = i as Weekday;
        const on = value.includes(d);
        return (
          <button
            type="button"
            key={i}
            class="day-chip"
            aria-pressed={on}
            aria-label={WEEKDAY_NAMES[i]}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : ([...value, d].sort() as Weekday[]))}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

/** Logo tsnx : la montagne du logo fourni, en vectoriel. */
export function LogoMark({ size = 40, bg = false, class: cls }: { size?: number; bg?: boolean; class?: string }) {
  return (
    <svg class={cls} width={size} height={size} viewBox={bg ? '0 0 1000 1000' : '0 330 1000 670'} aria-hidden="true">
      {bg && (
        <>
          <defs>
            <linearGradient id="lg-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.3" stop-color="#ffffff" />
              <stop offset="1" stop-color="#ffc2d3" />
            </linearGradient>
          </defs>
          <rect width="1000" height="1000" fill="url(#lg-sky)" />
        </>
      )}
      <path d={LOGO_SILHOUETTE} fill={bg ? '#ffffff' : 'var(--mtn-snow, #fff)'} />
      {LOGO_ROCK.map((d) => (
        <path key={d} d={d} fill="#FF0F57" />
      ))}
    </svg>
  );
}

export function PageHead({ title, children, sub }: { title: string; children?: ComponentChildren; sub?: boolean }) {
  return (
    <header class="page-head">
      {sub ? <h1 class="sub-title">{title}</h1> : <h1>{title}</h1>}
      {children}
    </header>
  );
}

export function Field({
  label,
  children,
  hint,
  htmlFor,
}: {
  label: string;
  children: ComponentChildren;
  hint?: ComponentChildren;
  htmlFor?: string;
}) {
  return (
    <div class="field">
      <label for={htmlFor}>{label}</label>
      {children}
      {hint && <div class="hint">{hint}</div>}
    </div>
  );
}

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)} %`);
