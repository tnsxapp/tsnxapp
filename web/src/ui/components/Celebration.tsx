import { computed, effect, signal } from '@preact/signals';
import { ChevronRight, X } from 'lucide-preact';
import { gymStats } from '../../core/gym';
import { CAMP_EVERY, SUMMIT_STEPS } from '../../core/types';
import {
  liveBooks,
  markCelebrated,
  mountain,
  programDayList,
  sessionList,
  settings,
  status,
  today,
  updateSettings,
} from '../../data/store';
import { shareText } from '../../platform/files';
import { toast } from '../toast';

export interface Celebration {
  key: string;
  title: string;
  text: string;
  share: string;
}

export const celebration = signal<Celebration | null>(null);

const PERFECT_STREAKS = [3, 7, 14, 30, 60, 100, 150, 200, 250, 300];
const GYM_STREAKS = [5, 10, 20, 30, 50, 75, 100];

const gym = computed(() => gymStats(sessionList.value, settings.value.gymDays, settings.value.startDate, today.value));

/** Paliers atteints actuellement (clés stables : une célébration n'apparaît qu'une fois). */
const achieved = computed<Celebration[]>(() => {
  const m = mountain.value;
  const out: Celebration[] = [];
  if (m.perfectCount >= 1)
    out.push({
      key: 'first-perfect',
      title: 'Premier palier',
      text: 'Ta première journée parfaite. La montagne commence ici.',
      share: 'Première journée parfaite sur tsnx.',
    });
  for (let k = 1; k * CAMP_EVERY < SUMMIT_STEPS; k++) {
    if (m.steps >= k * CAMP_EVERY)
      out.push({
        key: `camp:${k}`,
        title: `Camp ${k} atteint`,
        text: `${k * CAMP_EVERY} journées parfaites. Plus que ${SUMMIT_STEPS - k * CAMP_EVERY} paliers avant le sommet.`,
        share: `Camp ${k} atteint sur tsnx : ${k * CAMP_EVERY} journées parfaites.`,
      });
  }
  if (m.reached)
    out.push({
      key: 'summit',
      title: 'Sommet atteint',
      text: `${SUMMIT_STEPS} journées parfaites. Tu as gravi la montagne.`,
      share: `Sommet atteint sur tsnx : ${SUMMIT_STEPS} journées parfaites.`,
    });
  const lastPerfect = [...programDayList.value].reverse().find((d) => d.perfect === true)?.date;
  if (lastPerfect && PERFECT_STREAKS.includes(m.perfectStreak))
    out.push({
      key: `pstreak:${m.perfectStreak}:${lastPerfect}`,
      title: 'En feu !',
      text: `${m.perfectStreak} journées parfaites d'affilée. Rien n'a été laissé de côté.`,
      share: `${m.perfectStreak} journées parfaites d'affilée sur tsnx 🔥`,
    });
  const g = gym.value;
  const lastSession = [...sessionList.value].reverse().find((s) => s.done.length > 0)?.date;
  if (lastSession && GYM_STREAKS.includes(g.streak))
    out.push({
      key: `gstreak:${g.streak}:${lastSession}`,
      title: 'Série de salle',
      text: `${g.streak} séances sans manquer un jour prévu. Continue comme ça.`,
      share: `${g.streak} séances d'affilée à la salle, suivies avec tsnx 💪`,
    });
  for (const b of liveBooks.value)
    if (b.status === 'done' && b.endDate === today.value)
      out.push({
        key: `book:${b.id}`,
        title: 'Livre terminé',
        text: `« ${b.title} »${b.author ? ` de ${b.author}` : ''} : ${b.totalPages} pages lues jusqu'au bout.`,
        share: `J'ai terminé « ${b.title} » (${b.totalPages} pages), suivi avec tsnx 📚`,
      });
  return out;
});

/** Marque comme déjà célébrés les paliers actuels (après un import ou une restauration). */
export function silenceCurrentMilestones() {
  const keys = achieved.value.map((c) => c.key).filter((k) => !settings.value.celebrated.includes(k));
  if (keys.length) updateSettings({ celebrated: [...settings.value.celebrated, ...keys] });
}

export function startCelebrations() {
  effect(() => {
    if (status.value !== 'ready' || !settings.value.onboarded || celebration.value) return;
    const next = achieved.value.find((c) => !settings.value.celebrated.includes(c.key));
    if (next) setTimeout(() => (celebration.value = next), 450);
  });
}

function Flame({ x, scale, color, opacity, core = true }: { x: string; scale: number; color: string; opacity: number; core?: boolean }) {
  return (
    <svg
      viewBox="0 0 100 130"
      style={{ position: 'absolute', bottom: '-8px', left: x, width: `${90 * scale}px`, opacity }}
      aria-hidden="true"
    >
      <path
        d="M52 2 C62 30 92 44 88 82 C85 112 66 128 48 128 C22 128 8 108 10 84 C12 62 28 54 30 32 C40 46 42 58 44 66 C52 50 58 28 52 2Z"
        fill={color}
      />
      {core && (
        <path
          d="M50 70 C58 84 68 92 64 108 C61 120 54 124 47 124 C36 124 30 114 32 104 C34 94 44 90 50 70Z"
          fill="#ffb020"
          opacity="0.85"
        />
      )}
    </svg>
  );
}

export function CelebrationLayer() {
  const c = celebration.value;
  if (!c) return null;
  const close = () => {
    markCelebrated(c.key);
    celebration.value = null;
  };
  const share = async () => {
    const r = await shareText('tsnx', c.share);
    if (r === 'copied') toast('Texte copié', { tone: 'success' });
    if (r === 'failed') toast('Partage indisponible sur cet appareil', { tone: 'error' });
  };
  return (
    <div
      class="celebrate-root"
      onClick={(e) => e.target === e.currentTarget && close()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-title"
    >
      <div class="fire-card">
        <div class="fire-card__glow" />
        <div class="fire-card__flames">
          <Flame x="-30px" scale={2.1} color="rgba(0,0,0,0.42)" opacity={1} core={false} />
          <Flame x="calc(100% - 120px)" scale={1.35} color="#ff3d1f" opacity={0.95} />
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              class="spark"
              style={{
                left: `${(i * 37) % 100}%`,
                animationDuration: `${1.8 + (i % 5) * 0.4}s`,
                animationDelay: `${(i % 7) * 0.3}s`,
                '--dx': `${((i % 3) - 1) * 18}px`,
              }}
            />
          ))}
        </div>
        <div class="fire-card__content">
          <h2 class="fire-card__title" id="fire-title">
            {c.title}
          </h2>
          <p class="fire-card__text">{c.text}</p>
          <div class="fire-card__actions">
            <button type="button" class="btn" onClick={share}>
              Partager <ChevronRight size={18} strokeWidth={2.6} />
            </button>
            <button type="button" class="btn btn--close" onClick={close} aria-label="Fermer">
              <X size={18} strokeWidth={2.6} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
