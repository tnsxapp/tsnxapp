import { useEffect, useRef, useState } from 'preact/hooks';
import { CAMP_EVERY, SUMMIT_STEPS } from '../../core/types';
import { LOGO_ROCK, LOGO_SILHOUETTE } from '../logo-data';
import { settings } from '../../data/store';
import { AvatarFigure } from './Avatar';
import { avatarImage } from '../avatar3d/images';

/**
 * La montagne de progression, dessinée à partir du logo tsnx.
 * Repère 400 × 360. Le logo (1000 × 1000) est posé en bas, légèrement étiré en hauteur.
 * Un sentier en lacets de 300 paliers mène au sommet ; un camp tous les 50 paliers.
 */

const SX = 0.4;
const SY = 0.46;
const TY = 360 - 1000 * SY;
const LOGO_TRANSFORM = `translate(0 ${TY}) scale(${SX} ${SY})`;

/** Lacets du sentier (repère 400 × 360), du camp de base au sommet, tous dans la silhouette. */
const TRAIL: [number, number][] = [
  [196, 352],
  [318, 318],
  [96, 282],
  [300, 248],
  [128, 214],
  [270, 184],
  [182, 154],
  [250, 127],
  [222, 104],
  [232, 84],
];

const SEG = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1]));
const TOTAL = SEG.reduce((a, b) => a + b, 0);

/** Point du sentier à une fraction 0–1 de sa longueur. */
export function trailPoint(f: number): [number, number] {
  let d = Math.max(0, Math.min(1, f)) * TOTAL;
  for (let i = 0; i < SEG.length; i++) {
    if (d <= SEG[i] || i === SEG.length - 1) {
      const t = SEG[i] ? Math.min(1, d / SEG[i]) : 0;
      return [TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * t, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * t];
    }
    d -= SEG[i];
  }
  return TRAIL[TRAIL.length - 1];
}

const TRAIL_D = `M${TRAIL.map((p) => p.join(',')).join(' L')}`;

const STARS = Array.from({ length: 26 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.6789;
  return { x: (a - Math.floor(a)) * 400, y: (b - Math.floor(b)) * 120, r: i % 5 === 0 ? 1.3 : 0.8, o: 0.35 + ((i * 7) % 10) / 16 };
});

function useAnimatedSteps(steps: number): number {
  const [shown, setShown] = useState(steps);
  const from = useRef(steps);
  useEffect(() => {
    const start = from.current;
    if (start === steps) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      from.current = steps;
      setShown(steps);
      return;
    }
    const t0 = performance.now();
    const dur = 1100;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - (1 - t) ** 3;
      setShown(start + (steps - start) * e);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = steps;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = steps;
    };
  }, [steps]);
  return shown;
}

const CAMP_LABELS = ['Camp 1', 'Camp 2', 'Camp 3', 'Camp 4', 'Camp 5'];

export function Mountain({
  steps,
  compact = false,
  label = true,
  detailed = false,
}: {
  steps: number;
  compact?: boolean;
  label?: boolean;
  /** Vue plein écran : noms des camps, repères tous les 10 paliers, camp de base et sommet nommés. */
  detailed?: boolean;
}) {
  const shown = useAnimatedSteps(steps);
  const avatar = settings.value.avatar;
  const f = shown / SUMMIT_STEPS;
  const [cx, cy] = trailPoint(f);
  const camps = Array.from({ length: SUMMIT_STEPS / CAMP_EVERY - 1 }, (_, i) => (i + 1) * CAMP_EVERY);
  const done = TOTAL * Math.min(1, f);
  const reached = steps >= SUMMIT_STEPS;
  const uid = compact ? 'm-c' : detailed ? 'm-d' : 'm-f';
  const ticks = detailed ? Array.from({ length: SUMMIT_STEPS / 10 - 1 }, (_, i) => (i + 1) * 10).filter((t) => t % CAMP_EVERY !== 0) : [];
  const text = (x: number, y: number, s: string, anchor: 'start' | 'end' | 'middle', size = 10) => (
    <text
      x={x}
      y={y}
      text-anchor={anchor}
      font-size={size}
      font-weight="800"
      fill="#121214"
      font-family="var(--font)"
      paint-order="stroke"
      stroke="#ffffff"
      stroke-width="3"
      stroke-linejoin="round"
    >
      {s}
    </text>
  );

  return (
    <svg
      class="mountain"
      viewBox={compact ? '40 70 330 290' : '0 0 400 360'}
      role="img"
      aria-label={`Montagne : palier ${steps} sur ${SUMMIT_STEPS}`}
      preserveAspectRatio={detailed ? 'xMidYMid slice' : 'xMidYMax slice'}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--mtn-sky-1)" />
          <stop offset="1" stop-color="var(--mtn-sky-2)" />
        </linearGradient>
        <clipPath id={`${uid}-clip`}>
          <path d={LOGO_SILHOUETTE} transform={LOGO_TRANSFORM} />
        </clipPath>
      </defs>
      <rect x="0" y="0" width="400" height="360" fill={`url(#${uid}-sky)`} />
      {!compact && STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="var(--mtn-star)" opacity={s.o} />)}
      <path d="M0,170 L60,124 L118,158 L190,112 L252,150 L330,104 L400,146 L400,360 L0,360Z" fill="var(--mtn-back-2)" />
      <path d="M0,252 L70,196 L150,240 L230,214 L290,236 L360,206 L400,226 L400,360 L0,360Z" fill="var(--mtn-back)" />

      {/* Montagne du logo : neige + roche */}
      <path d={LOGO_SILHOUETTE} transform={LOGO_TRANSFORM} fill="var(--mtn-snow)" />
      {LOGO_ROCK.map((d) => (
        <path key={d} d={d} transform={LOGO_TRANSFORM} fill="var(--mtn-rock)" />
      ))}

      {/* Sentier : reste à gravir (pointillé) puis parcouru (plein) */}
      <g clip-path={`url(#${uid}-clip)`}>
        <path
          d={TRAIL_D}
          fill="none"
          stroke="var(--mtn-trail)"
          stroke-width={compact ? 4 : 2.2}
          stroke-dasharray="1 6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        {done > 0 && (
          <>
            <path
              d={TRAIL_D}
              fill="none"
              stroke="#ffffff"
              stroke-width={compact ? 9 : 5.5}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-dasharray={`${done} ${TOTAL}`}
              opacity="0.9"
            />
            <path
              d={TRAIL_D}
              fill="none"
              stroke="#121214"
              stroke-width={compact ? 4 : 2.4}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-dasharray={`${done} ${TOTAL}`}
            />
          </>
        )}
      </g>

      {/* Repères tous les 10 paliers */}
      {ticks.map((t) => {
        const [x, y] = trailPoint(t / SUMMIT_STEPS);
        return <circle key={t} cx={x} cy={y} r="1.6" fill={steps >= t ? '#121214' : '#ffffff'} stroke="#121214" stroke-width="0.8" />;
      })}

      {/* Camps */}
      {!compact &&
        camps.map((c) => {
          const [x, y] = trailPoint(c / SUMMIT_STEPS);
          const ok = steps >= c;
          return (
            <g key={c} transform={`translate(${x} ${y})`} opacity={ok ? 1 : 0.85}>
              <line x1="0" y1="0" x2="0" y2="-15" stroke="#121214" stroke-width="1.6" stroke-linecap="round" />
              <path
                d="M0,-15 L10,-11.5 L0,-8Z"
                fill={ok ? '#121214' : '#ffffff'}
                stroke="#121214"
                stroke-width="1.2"
                stroke-linejoin="round"
              />
              <circle r="2.6" fill={ok ? '#121214' : '#ffffff'} stroke="#121214" stroke-width="1.2" />
              {label &&
                (detailed
                  ? x < 200
                    ? text(13, -7, `${CAMP_LABELS[c / CAMP_EVERY - 1]} · ${c}`, 'start', 8.5)
                    : text(-6, -7, `${CAMP_LABELS[c / CAMP_EVERY - 1]} · ${c}`, 'end', 8.5)
                  : text(x > 200 ? 8 : -8, 4, String(c), x > 200 ? 'start' : 'end'))}
            </g>
          );
        })}

      {detailed && (
        <>
          {text(TRAIL[0][0] + 14, TRAIL[0][1] - 4, 'Camp de base', 'start', 8.5)}
          {text(232, 50, `Sommet · ${SUMMIT_STEPS}`, 'middle', 9)}
        </>
      )}

      {/* Sommet */}
      <g transform="translate(232 84)">
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={compact ? -30 : -24}
          stroke={reached ? '#121214' : 'var(--text-3)'}
          stroke-width={compact ? 3 : 2}
          stroke-linecap="round"
        />
        <path
          d={compact ? 'M0,-30 L18,-24 L0,-18Z' : 'M0,-24 L15,-19 L0,-14Z'}
          fill={reached ? 'var(--brand)' : 'none'}
          stroke={reached ? 'var(--brand)' : 'var(--text-3)'}
          stroke-width="1.5"
          stroke-linejoin="round"
        />
      </g>

      {/* Grimpeur : l'avatar, debout sur son palier */}
      <g transform={`translate(${cx} ${cy})`}>
        <ellipse class="climber__halo" rx={compact ? 14 : 10} ry={compact ? 5 : 3.6} fill="var(--brand)" opacity="0.55" />
        {(() => {
          const sc = compact ? 0.95 : detailed ? 0.95 : 0.66;
          const img = avatarImage.value;
          if (!img) return <AvatarFigure cfg={avatar} scale={sc} />;
          // Image 3D : les pieds sont à 90 % de la hauteur de l'image, le personnage en occupe ~79 %.
          const h = 50 * sc;
          const w = h * 0.8;
          return <image href={img} x={-w / 2} y={-h * 0.9} width={w} height={h} preserveAspectRatio="xMidYMid meet" />;
        })()}
        {!compact && label && (
          <g transform={`translate(0 ${detailed ? -50 : -37})`}>
            <rect x="-17" y="-11" width="34" height="20" rx="10" fill="#121214" />
            <text y="3.5" text-anchor="middle" font-size="11" font-weight="800" fill="#ffffff" font-family="var(--font)">
              {Math.round(shown)}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}
