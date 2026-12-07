import { useMemo, useState } from 'preact/hooks';
import { Check } from 'lucide-preact';
import { mix, PALETTE, inkOn } from '../../core/colors';
import type { AvatarConfig, AvatarHair } from '../../core/types';
import { settings, updateSettings } from '../../data/store';
import { closeSheet } from '../router';
import { Sheet } from './Sheet';
import { Segmented } from './basics';
import { toast } from '../toast';
import { DEFAULT_HAIR_COLOR, HAIR_COLORS } from '../avatar3d/palette';
import { avatarImage, useAvatarImage } from '../avatar3d/images';

/**
 * Avatar du grimpeur, dessiné en vectoriel. Quatre réglages génériques seulement :
 * genre (silhouette), couleur de peau, coiffure, couleur de la tenue.
 * Sans réglage (null), le grimpeur porte un casque neutre : rien n'est présumé.
 */

export const SKIN_TONES = ['#F6DCC9', '#EDC4A4', '#DDA582', '#BC8160', '#8E5C3D', '#5F3D27'];

export const HAIR_STYLES: { key: AvatarHair; label: string }[] = [
  { key: 'short', label: 'Courte' },
  { key: 'buzz', label: 'Rasée' },
  { key: 'curly', label: 'Bouclée' },
  { key: 'long', label: 'Carré' },
  { key: 'ponytail', label: 'Queue-de-cheval' },
  { key: 'bun', label: 'Chignon' },
];

export const DEFAULT_AVATAR: AvatarConfig = { gender: 'f', skin: 1, hair: 'long', outfit: '#6E7B4E', hairColor: DEFAULT_HAIR_COLOR };

// Style « figurine » : volumes simples, matière mate, ombrage doux venant du haut à gauche.
const HAIR = ['#4B3830', '#2A1F1A'] as const;
const PANTS = ['#5E7898', '#3E536D'] as const;
const SHOES = ['#FFFDF8', '#D9D2C6'] as const;
const EYES = '#1B1B1D';

let seq = 0;
const lighten = (hex: string, t: number) => mix(hex, '#FFFFFF', t);
const darken = (hex: string, t: number) => mix(hex, '#000000', t);

function Grad({ id, from, to, diagonal = true }: { id: string; from: string; to: string; diagonal?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
      <stop offset="0" stop-color={from} />
      <stop offset="1" stop-color={to} />
    </linearGradient>
  );
}

/** Cheveux derrière le visage (volume, longueurs, queue, chignon). */
function HairBack({ hair, fill }: { hair: AvatarHair; fill: string }) {
  switch (hair) {
    case 'long':
      // Carré arrêté sous le menton, volume arrondi (comme la référence).
      return (
        <path
          d="M-7.3,-30.2 C-7.8,-38.6 7.8,-38.6 7.3,-30.2 L7.4,-23.6 C7.4,-22.6 6.8,-22.1 6,-22.1 L-6,-22.1 C-6.8,-22.1 -7.4,-22.6 -7.4,-23.6 Z"
          fill={fill}
        />
      );
    case 'ponytail':
      return (
        <g fill={fill}>
          <path d="M4.6,-33.4 C9.8,-34 11,-27.8 9.6,-22.6 C9,-20.8 7.4,-20.6 7.7,-22.8 C8.4,-26.6 7.6,-29.8 4.4,-30.6 Z" />
          <path d="M-6.4,-30 C-6.8,-37.8 6.8,-37.8 6.4,-30 C6.4,-29 5.8,-28.8 5.4,-29.6 L-5.4,-29.6 C-5.8,-28.8 -6.4,-29 -6.4,-30 Z" />
        </g>
      );
    case 'bun':
      return (
        <g fill={fill}>
          <circle cx="0" cy="-37.6" r="2.8" />
          <path d="M-6.4,-30 C-6.8,-37.8 6.8,-37.8 6.4,-30 C6.4,-29 5.8,-28.8 5.4,-29.6 L-5.4,-29.6 C-5.8,-28.8 -6.4,-29 -6.4,-30 Z" />
        </g>
      );
    case 'short':
      return (
        <path
          d="M-6.4,-30 C-6.8,-37.8 6.8,-37.8 6.4,-30 C6.4,-29 5.8,-28.8 5.4,-29.6 L-5.4,-29.6 C-5.8,-28.8 -6.4,-29 -6.4,-30 Z"
          fill={fill}
        />
      );
    default:
      return null;
  }
}

/** Cheveux devant : frange droite et raie au milieu, mèches qui encadrent le visage. */
function HairFront({ hair, fill, line }: { hair: AvatarHair; fill: string; line: string }) {
  const fringe = 'M-5.95,-30.9 C-6.5,-37.2 6.5,-37.2 5.95,-30.9 C3.2,-31.5 -3.2,-31.5 -5.95,-30.9 Z';
  const part = (
    <path d="M0,-35.4 C0.08,-34.2 0.08,-32.8 0,-31.6" stroke={line} stroke-width="0.35" fill="none" stroke-linecap="round" opacity="0.45" />
  );
  switch (hair) {
    case 'buzz':
      return <path d="M-5.6,-30.6 C-5.9,-36.7 5.9,-36.7 5.6,-30.6 C3.4,-32 -3.4,-32 -5.6,-30.6 Z" fill={fill} opacity="0.9" />;
    case 'curly':
      return (
        <g fill={fill}>
          {[
            [-4.6, -33.3, 2.5],
            [-1.7, -35.5, 2.7],
            [1.7, -35.5, 2.7],
            [4.6, -33.3, 2.5],
            [-6.1, -30.3, 2.1],
            [6.1, -30.3, 2.1],
            [-3.1, -31.9, 1.9],
            [0, -32.5, 1.9],
            [3.1, -31.9, 1.9],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
      );
    case 'long':
      return (
        <g>
          <path d={fringe} fill={fill} />
          <path
            d="M-7.3,-30.9 L-5.05,-30.9 C-5.3,-28 -5.25,-25.4 -4.9,-23.3 C-5.2,-22.6 -5.9,-22.1 -6.4,-22.1 C-7,-22.2 -7.4,-22.7 -7.4,-23.6 Z"
            fill={fill}
          />
          <path
            d="M7.3,-30.9 L5.05,-30.9 C5.3,-28 5.25,-25.4 4.9,-23.3 C5.2,-22.6 5.9,-22.1 6.4,-22.1 C7,-22.2 7.4,-22.7 7.4,-23.6 Z"
            fill={fill}
          />
          {part}
        </g>
      );
    default:
      return (
        <g>
          <path d={fringe} fill={fill} />
          {part}
        </g>
      );
  }
}

/** Le grimpeur, style figurine. Origine aux pieds, ~38 unités de haut. */
export function AvatarFigure({ cfg, x = 0, y = 0, scale = 1 }: { cfg: AvatarConfig | null; x?: number; y?: number; scale?: number }) {
  const id = useMemo(() => `av${++seq}`, []);
  const skin = cfg ? (SKIN_TONES[cfg.skin] ?? SKIN_TONES[2]) : SKIN_TONES[1];
  const outfit = cfg ? cfg.outfit : '#FF0F57';
  const f = cfg?.gender === 'f';
  const sh = f ? 5.4 : 6.2; // largeur d'épaules
  const hem = f ? 5.5 : 5.7;
  const u = (k: string) => `url(#${id}-${k})`;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <defs>
        <radialGradient id={`${id}-skin`} cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stop-color={lighten(skin, 0.16)} />
          <stop offset="0.6" stop-color={skin} />
          <stop offset="1" stop-color={darken(skin, 0.12)} />
        </radialGradient>
        <Grad id={`${id}-top`} from={lighten(outfit, 0.16)} to={darken(outfit, 0.18)} />
        <Grad
          id={`${id}-hair`}
          from={cfg?.hairColor ? lighten(cfg.hairColor, 0.12) : HAIR[0]}
          to={cfg?.hairColor ? darken(cfg.hairColor, 0.2) : HAIR[1]}
        />
        <Grad id={`${id}-pants`} from={PANTS[0]} to={PANTS[1]} />
        <Grad id={`${id}-shoe`} from={SHOES[0]} to={SHOES[1]} diagonal={false} />
        <radialGradient id={`${id}-ground`}>
          <stop offset="0" stop-color="#000" stop-opacity="0.32" />
          <stop offset="1" stop-color="#000" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="0" cy="0.2" rx="7.6" ry="1.9" fill={u('ground')} />
      {cfg && (
        <g transform="translate(0 -22.6) scale(1.12) translate(0 22.6)">
          <HairBack hair={cfg.hair} fill={u('hair')} />
        </g>
      )}

      {/* Jambes : pantalon droit, revers discret */}
      <path
        d="M-4.7,-12.8 L-0.45,-12.8 L-0.55,-3.4 C-0.55,-2.9 -0.9,-2.7 -1.3,-2.7 L-3.9,-2.7 C-4.4,-2.7 -4.7,-3 -4.7,-3.5 Z"
        fill={u('pants')}
      />
      <path d="M4.7,-12.8 L0.45,-12.8 L0.55,-3.4 C0.55,-2.9 0.9,-2.7 1.3,-2.7 L3.9,-2.7 C4.4,-2.7 4.7,-3 4.7,-3.5 Z" fill={u('pants')} />
      <rect x="-4.7" y="-4.3" width="4.15" height="1.3" rx="0.6" fill={lighten(PANTS[0], 0.12)} />
      <rect x="0.55" y="-4.3" width="4.15" height="1.3" rx="0.6" fill={lighten(PANTS[0], 0.12)} />

      {/* Baskets épaisses claires */}
      <path
        d="M-5.7,-1.1 C-5.8,-2.6 -5,-3.3 -3.9,-3.3 L-1.3,-3.3 C-0.4,-3.3 -0.1,-2.6 -0.1,-1.8 L-0.1,-0.7 C-0.1,-0.25 -0.4,0 -0.9,0 L-5,0 C-5.4,0 -5.7,-0.3 -5.7,-0.7 Z"
        fill={u('shoe')}
      />
      <path
        d="M5.7,-1.1 C5.8,-2.6 5,-3.3 3.9,-3.3 L1.3,-3.3 C0.4,-3.3 0.1,-2.6 0.1,-1.8 L0.1,-0.7 C0.1,-0.25 0.4,0 0.9,0 L5,0 C5.4,0 5.7,-0.3 5.7,-0.7 Z"
        fill={u('shoe')}
      />
      <rect x="-5.7" y="-0.9" width="5.6" height="0.9" rx="0.45" fill={SHOES[1]} />
      <rect x="0.1" y="-0.9" width="5.6" height="0.9" rx="0.45" fill={SHOES[1]} />

      {/* Bras (manches) et mains */}
      <path
        d={`M${-sh + 0.3},-21.9 C${-sh - 1.6},-21.5 ${-sh - 2.1},-20 ${-sh - 2},-18.6 L${-sh - 1.8},-13.7 C${-sh - 1.8},-13.1 ${-sh - 1.3},-12.8 ${-sh - 0.8},-12.9 L${-sh + 0.4},-13.1 Z`}
        fill={u('top')}
      />
      <path
        d={`M${sh - 0.3},-21.9 C${sh + 1.6},-21.5 ${sh + 2.1},-20 ${sh + 2},-18.6 L${sh + 1.8},-13.7 C${sh + 1.8},-13.1 ${sh + 1.3},-12.8 ${sh + 0.8},-12.9 L${sh - 0.4},-13.1 Z`}
        fill={u('top')}
      />
      <ellipse cx={-sh - 0.75} cy="-12.1" rx="0.95" ry="1.25" fill={u('skin')} />
      <ellipse cx={sh + 0.75} cy="-12.1" rx="0.95" ry="1.25" fill={u('skin')} />

      {/* Sweat uni (sans poche ni cordons) */}
      <path
        d={`M${-sh},-22.6 C${-sh / 2},-23.6 ${sh / 2},-23.6 ${sh},-22.6 C${sh + 0.6},-22.2 ${sh + 0.7},-21.3 ${sh + 0.6},-20.4 L${hem + 0.4},-13.6 C${hem + 0.3},-12.8 ${hem - 0.2},-12.4 ${hem - 1},-12.4 L${-hem + 1},-12.4 C${-hem + 0.2},-12.4 ${-hem - 0.3},-12.8 ${-hem - 0.4},-13.6 L${-sh - 0.6},-20.4 C${-sh - 0.7},-21.3 ${-sh - 0.6},-22.2 ${-sh},-22.6 Z`}
        fill={u('top')}
      />
      <path
        d="M-2.9,-23.2 C-1.7,-21.9 1.7,-21.9 2.9,-23.2"
        stroke={darken(outfit, 0.25)}
        stroke-width="0.55"
        fill="none"
        stroke-linecap="round"
      />

      {/* Tête (proportion figurine, agrandie autour du cou) : visage nu, deux grands yeux ronds */}
      <g transform="translate(0 -22.6) scale(1.12) translate(0 22.6)">
        <path
          d="M-5.6,-29.6 C-5.6,-34 -3.2,-35.2 0,-35.2 C3.2,-35.2 5.6,-34 5.6,-29.6 C5.6,-25.4 3.6,-23.1 0,-23.1 C-3.6,-23.1 -5.6,-25.4 -5.6,-29.6 Z"
          fill={u('skin')}
        />
        <circle cx="-2.3" cy="-28.2" r="1.2" fill={EYES} />
        <circle cx="2.3" cy="-28.2" r="1.2" fill={EYES} />
        {cfg ? (
          <HairFront hair={cfg.hair} fill={u('hair')} line={darken(cfg.hairColor ?? HAIR[1], 0.35)} />
        ) : (
          <g>
            {/* Casque d'alpiniste neutre tant que l'avatar n'est pas personnalisé */}
            <path d="M-6.5,-30.6 C-6.9,-38.6 6.9,-38.6 6.5,-30.6 Z" fill={u('top')} />
            <rect x="-6.9" y="-31.4" width="13.8" height="1.5" rx="0.75" fill={darken(outfit, 0.25)} />
            <ellipse cx="-2.4" cy="-35.4" rx="1.4" ry="0.8" fill="#FFFFFF" opacity="0.35" />
          </g>
        )}
      </g>
    </g>
  );
}

/** Aperçu de l'avatar : rendu 3D (calculé à la demande), dessin vectoriel en secours. */
export function AvatarPreview({ cfg, size = 96 }: { cfg: AvatarConfig | null; size?: number }) {
  const url = useAvatarImage(cfg, 'body');
  if (url) return <img src={url} width={size * 0.8} height={size} alt="" class="avatar-img" draggable={false} />;
  return (
    <svg width={size} height={size} viewBox="-20 -45 40 47" aria-hidden="true">
      <AvatarFigure cfg={cfg} />
    </svg>
  );
}

/** Aperçu de l'avatar enregistré (image mémorisée : instantané). */
export function SavedAvatarPreview({ size = 96 }: { size?: number }) {
  const url = avatarImage.value;
  if (url) return <img src={url} width={size * 0.8} height={size} alt="" class="avatar-img" draggable={false} />;
  return <AvatarPreview cfg={settings.value.avatar} size={size} />;
}

/** Vignette de coiffure : tête en 3D, dessin en secours. */
function HairThumb({ cfg, hair }: { cfg: AvatarConfig; hair: AvatarHair }) {
  const url = useAvatarImage({ ...cfg, hair }, 'head');
  if (url) return <img src={url} width="56" height="56" alt="" class="avatar-img" draggable={false} />;
  return <HeadPreview hair={hair} skin={SKIN_TONES[cfg.skin]} />;
}

/** Tête seule (vignettes de coiffure). */
function HeadPreview({ hair, skin }: { hair: AvatarHair; skin: string }) {
  return (
    <svg viewBox="-9 -40.5 18 21" width="48" height="56" aria-hidden="true">
      <HairBack hair={hair} fill={HAIR[1]} />
      <path
        d="M-5.6,-29.6 C-5.6,-34 -3.2,-35.2 0,-35.2 C3.2,-35.2 5.6,-34 5.6,-29.6 C5.6,-25.4 3.6,-23.1 0,-23.1 C-3.6,-23.1 -5.6,-25.4 -5.6,-29.6 Z"
        fill={skin}
      />
      <circle cx="-2.3" cy="-28.2" r="1.2" fill={EYES} />
      <circle cx="2.3" cy="-28.2" r="1.2" fill={EYES} />
      <HairFront hair={hair} fill={HAIR[1]} line="#000" />
    </svg>
  );
}

// ——— Éditeur ———

export function AvatarEditor() {
  const [cfg, setCfg] = useState<AvatarConfig>(settings.value.avatar ?? DEFAULT_AVATAR);
  const set = (patch: Partial<AvatarConfig>) => setCfg({ ...cfg, ...patch });
  return (
    <Sheet
      title="Ton avatar"
      foot={
        <>
          {settings.value.avatar && (
            <button
              type="button"
              class="btn"
              onClick={() => {
                updateSettings({ avatar: null });
                closeSheet();
                toast('Grimpeur neutre rétabli');
              }}
            >
              Neutre
            </button>
          )}
          <button
            type="button"
            class="btn btn--primary grow"
            onClick={() => {
              updateSettings({ avatar: cfg });
              closeSheet();
              toast('Avatar enregistré', { tone: 'success' });
            }}
          >
            Enregistrer
          </button>
        </>
      }
    >
      <div class="form">
        <div class="avatar-stage">
          <AvatarPreview cfg={cfg} size={240} />
        </div>
        <div class="field">
          <span class="field-label">Silhouette</span>
          <Segmented
            label="Silhouette"
            value={cfg.gender}
            onChange={(gender) => set({ gender })}
            options={[
              { value: 'f', label: 'Femme' },
              { value: 'm', label: 'Homme' },
            ]}
          />
        </div>
        <div class="field">
          <span class="field-label">Couleur de peau</span>
          <div class="swatches">
            {SKIN_TONES.map((c, i) => (
              <button
                type="button"
                key={c}
                class="swatch"
                style={{ '--sw': c, color: inkOn(c) }}
                aria-pressed={cfg.skin === i}
                aria-label={`Teinte ${i + 1}`}
                onClick={() => set({ skin: i })}
              >
                {cfg.skin === i && <Check size={18} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <span class="field-label">Coiffure</span>
          <div class="hair-grid">
            {HAIR_STYLES.map((h) => (
              <button type="button" key={h.key} class="hair-choice" aria-pressed={cfg.hair === h.key} onClick={() => set({ hair: h.key })}>
                <HairThumb cfg={cfg} hair={h.key} />
                <span>{h.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <span class="field-label">Couleur des cheveux</span>
          <div class="swatches">
            {HAIR_COLORS.map((c) => (
              <button
                type="button"
                key={c.hex}
                class="swatch"
                style={{ '--sw': c.hex, color: inkOn(c.hex) }}
                aria-pressed={(cfg.hairColor ?? DEFAULT_HAIR_COLOR) === c.hex}
                aria-label={c.name}
                title={c.name}
                onClick={() => set({ hairColor: c.hex })}
              >
                {(cfg.hairColor ?? DEFAULT_HAIR_COLOR) === c.hex && <Check size={18} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <span class="field-label">Couleur de la tenue</span>
          <div class="swatches">
            {PALETTE.map((p) => (
              <button
                type="button"
                key={p.hex}
                class="swatch"
                style={{ '--sw': p.hex, color: inkOn(p.hex) }}
                aria-pressed={cfg.outfit === p.hex}
                aria-label={p.name}
                onClick={() => set({ outfit: p.hex })}
              >
                {cfg.outfit === p.hex && <Check size={18} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
