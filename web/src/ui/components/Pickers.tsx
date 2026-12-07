import { useRef } from 'preact/hooks';
import { Check, Pipette } from 'lucide-preact';
import { inkOn, normalizeHex, PALETTE } from '../../core/colors';
import { HABIT_ICONS } from '../icons';
import { cv } from '../theme';

/** Sélecteur de couleur : 12 couleurs préparées + couleur personnalisée. */
export function ColorPicker({
  value,
  onChange,
  allowNone,
}: {
  value: string | null;
  onChange: (hex: string | null) => void;
  allowNone?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const v = value ? normalizeHex(value) : null;
  const isCustom = !!v && !PALETTE.some((p) => p.hex === v);
  return (
    <div class="swatches" role="radiogroup" aria-label="Couleur">
      {allowNone && (
        <button
          type="button"
          class="swatch"
          style={{ '--sw': 'var(--surface-3)' }}
          aria-pressed={!v}
          aria-label="Sans couleur"
          onClick={() => onChange(null)}
        >
          {!v && <Check size={18} strokeWidth={3} />}
        </button>
      )}
      {PALETTE.map((p) => (
        <button
          type="button"
          key={p.hex}
          class="swatch"
          style={{ '--sw': p.hex, color: inkOn(p.hex) }}
          aria-pressed={v === p.hex}
          aria-label={p.name}
          title={p.name}
          onClick={() => onChange(p.hex)}
        >
          {v === p.hex && <Check size={18} strokeWidth={3} />}
        </button>
      ))}
      <button
        type="button"
        class={`swatch${isCustom ? '' : ' swatch--custom'}`}
        style={isCustom ? { '--sw': v!, color: inkOn(v!) } : { color: '#fff' }}
        aria-pressed={isCustom}
        aria-label="Couleur personnalisée"
        title="Couleur personnalisée"
        onClick={() => input.current?.click()}
      >
        <Pipette size={17} strokeWidth={2.4} />
      </button>
      <input
        ref={input}
        type="color"
        class="sr-only"
        value={v ?? '#ff0f57'}
        onInput={(e) => onChange(normalizeHex((e.target as HTMLInputElement).value))}
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
}

export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (k: string) => void }) {
  return (
    <div class="icons-grid" role="radiogroup" aria-label="Icône" style={cv(color)}>
      {Object.entries(HABIT_ICONS).map(([k, C]) => (
        <button type="button" key={k} class="icon-choice" aria-pressed={value === k} aria-label={k} onClick={() => onChange(k)}>
          <C size={21} strokeWidth={2.2} />
        </button>
      ))}
    </div>
  );
}
