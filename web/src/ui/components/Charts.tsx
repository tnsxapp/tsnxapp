import { useState } from 'preact/hooks';

/**
 * Graphiques SVG légers (sans dépendance), selon les règles de lisibilité :
 * barres fines (≤ 24 px) à bout arrondi de 4 px ancrées sur la ligne de base, grille en filet,
 * étiquettes sélectives, valeur détaillée au toucher (lecture au-dessus du graphique),
 * et un tableau accessible équivalent.
 */

export interface BarDatum {
  key: string;
  label: string; // étiquette d'axe (courte)
  value: number;
  title: string; // libellé complet pour la lecture
}

const W = 320;

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function roundedTopBar(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

export function BarChart({
  data,
  color,
  height = 150,
  format = (v: number) => String(v),
  max,
  unit = '',
  emptyText = 'Pas encore de données',
}: {
  data: BarDatum[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  max?: number;
  unit?: string;
  emptyText?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const top = max ?? niceMax(Math.max(0, ...data.map((d) => d.value)));
  const padL = 30;
  const padB = 22;
  const plotW = W - padL;
  const plotH = height - padB - 6;
  const slot = plotW / Math.max(1, data.length);
  const bw = Math.min(24, slot * 0.62);
  // Graduations : 0, milieu, max — sans doublon une fois arrondies (petites valeurs entières).
  const ticks = [0, top / 2, top].filter(
    (t, i, a) => a.findIndex((u) => format(Math.round(u * 10) / 10) === format(Math.round(t * 10) / 10)) === i,
  );
  const shown = sel ?? data.length - 1;
  const cur = data[shown];
  const labelEvery = Math.ceil(data.length / 6);
  const style = color ? { '--c': color } : undefined;
  const allZero = data.every((d) => d.value === 0);

  return (
    <div class="chart" style={style}>
      <div class="chart__readout" aria-live="polite">
        {cur ? (
          <>
            <b>
              {format(cur.value)}
              {unit}
            </b>
            <span>{cur.title}</span>
          </>
        ) : (
          <span>{emptyText}</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={allZero ? emptyText : `Graphique : ${data.length} valeurs`}>
        {ticks.map((t) => {
          const y = 6 + plotH - (t / top) * plotH;
          return (
            <g key={t}>
              <line class="chart__grid" x1={padL} x2={W} y1={y} y2={y} />
              <text class="chart__axis" x={padL - 6} y={y + 3.5} text-anchor="end">
                {format(Math.round(t * 10) / 10)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (Math.max(0, d.value) / top) * plotH;
          const x = padL + i * slot + (slot - bw) / 2;
          return (
            <g key={d.key}>
              <path class={`chart__bar${sel !== null && sel !== i ? ' is-dim' : ''}`} d={roundedTopBar(x, 6 + plotH - h, bw, h)} />
              <rect
                class="chart__hit"
                x={padL + i * slot}
                y={0}
                width={slot}
                height={height}
                onClick={() => setSel(sel === i ? null : i)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(i)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}
              />
              {(data.length - 1 - i) % labelEvery === 0 && (
                <text class="chart__axis" x={padL + i * slot + slot / 2} y={height - 6} text-anchor="middle">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <table class="sr-only">
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th>{d.title}</th>
              <td>
                {format(d.value)}
                {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface LinePoint {
  key: string;
  label: string;
  value: number | null;
  title: string;
}

/** Courbe 2 px avec voile à 10 %, ligne de cible en filet, lecture au toucher. */
export function LineChart({
  data,
  color,
  height = 150,
  format = (v: number) => String(v),
  target,
  invert = false,
}: {
  data: LinePoint[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  target?: number | null;
  invert?: boolean;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const vals = data.map((d) => d.value).filter((v): v is number => v !== null);
  const padL = 40;
  const padB = 22;
  const plotW = W - padL - 6;
  const plotH = height - padB - 10;
  let lo = Math.min(...vals, target ?? Infinity);
  let hi = Math.max(...vals, target ?? -Infinity);
  if (!vals.length) {
    lo = 0;
    hi = 1;
  }
  if (hi === lo) {
    hi += 1;
    lo -= 1;
  }
  const span = hi - lo;
  lo -= span * 0.1;
  hi += span * 0.1;
  const x = (i: number) => padL + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => {
    const r = (v - lo) / (hi - lo);
    return 10 + (invert ? r : 1 - r) * plotH;
  };
  const segs: string[] = [];
  let cur = '';
  data.forEach((d, i) => {
    if (d.value === null) {
      if (cur) segs.push(cur);
      cur = '';
      return;
    }
    cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)} `;
  });
  if (cur) segs.push(cur);
  const lastIdx = [...data.keys()].reverse().find((i) => data[i].value !== null);
  const shown = sel ?? lastIdx ?? null;
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  const style = color ? { '--c': color } : undefined;
  const slot = plotW / Math.max(1, data.length - 1);
  const labelEvery = Math.ceil(data.length / 5);

  return (
    <div class="chart" style={style}>
      <div class="chart__readout" aria-live="polite">
        {shown !== null && data[shown]?.value !== null ? (
          <>
            <b>{format(data[shown].value!)}</b>
            <span>{data[shown].title}</span>
          </>
        ) : (
          <span>{sel !== null ? `${data[sel].title} : pas de saisie` : 'Pas encore de données'}</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Courbe d'évolution">
        {ticks.map((t, i) => (
          <g key={i}>
            <line class="chart__grid" x1={padL} x2={W - 6} y1={y(t)} y2={y(t)} />
            <text class="chart__axis" x={padL - 6} y={y(t) + 3.5} text-anchor="end">
              {format(t)}
            </text>
          </g>
        ))}
        {target !== null && target !== undefined && (
          <g>
            <line class="chart__target" x1={padL} x2={W - 6} y1={y(target)} y2={y(target)} />
            <text class="chart__axis" x={W - 6} y={y(target) - 4} text-anchor="end">
              objectif
            </text>
          </g>
        )}
        {segs.map((s, i) => (
          <path key={i} class="chart__line" d={s} />
        ))}
        {data.map((d, i) =>
          d.value !== null && (i === shown || data.filter((p) => p.value !== null).length < 12) ? (
            <circle key={d.key} class="chart__dot" cx={x(i)} cy={y(d.value)} r={i === shown ? 5 : 3.5} />
          ) : null,
        )}
        {data.map((d, i) => (
          <rect
            key={`h${d.key}`}
            class="chart__hit"
            x={x(i) - slot / 2}
            y={0}
            width={Math.max(slot, 8)}
            height={height}
            onClick={() => setSel(sel === i ? null : i)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(i)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}
          />
        ))}
        {data.map((d, i) =>
          (data.length - 1 - i) % labelEvery === 0 ? (
            <text key={`l${d.key}`} class="chart__axis" x={x(i)} y={height - 6} text-anchor="middle">
              {d.label}
            </text>
          ) : null,
        )}
        {shown !== null && <line x1={x(shown)} x2={x(shown)} y1={10} y2={10 + plotH} class="chart__grid" />}
      </svg>
      <table class="sr-only">
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th>{d.title}</th>
              <td>{d.value === null ? '—' : format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
