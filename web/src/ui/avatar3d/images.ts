import { effect, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { AvatarConfig } from '../../core/types';
import { settings, status } from '../../data/store';

/**
 * Images de l'avatar 3D.
 * - Le moteur 3D (three.js) n'est chargé qu'à la demande (morceau séparé du code).
 * - Chaque rendu est mis en cache en mémoire ; l'image de l'avatar actuel est aussi gardée
 *   dans le stockage local pour s'afficher instantanément au démarrage, sans charger la 3D.
 * - Sans WebGL (rare), on renvoie null et l'interface garde le dessin vectoriel.
 */

type Framing = 'body' | 'head';
const SIZES: Record<Framing, { width: number; height: number }> = {
  body: { width: 400, height: 500 },
  head: { width: 160, height: 160 },
};
const STORE_KEY = 'tsnx-avatar-3d';

const cache = new Map<string, string>();
let engine: Promise<typeof import('./render')> | null = null;
let unsupported = false;
let queue: Promise<unknown> = Promise.resolve();

export const imageKey = (cfg: AvatarConfig | null, framing: Framing) => JSON.stringify([framing, cfg]);

export function renderImage(cfg: AvatarConfig | null, framing: Framing = 'body'): Promise<string | null> {
  if (unsupported) return Promise.resolve(null);
  const key = imageKey(cfg, framing);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  // Rendus en file : un seul contexte WebGL, jamais deux rendus simultanés.
  const job = queue.then(async () => {
    const again = cache.get(key);
    if (again) return again;
    try {
      engine ??= import('./render');
      const m = await engine;
      if (!m.webglAvailable()) {
        unsupported = true;
        return null;
      }
      const url = m.renderAvatar(cfg, { ...SIZES[framing], framing });
      cache.set(key, url);
      return url;
    } catch (e) {
      console.warn('[tsnx] rendu 3D indisponible, dessin vectoriel utilisé', e);
      unsupported = true;
      return null;
    }
  });
  queue = job.catch(() => null);
  return job;
}

/** Image 3D de l'avatar enregistré (null = dessin vectoriel en attendant / en secours). */
export const avatarImage = signal<string | null>(null);

function readStored(key: string): string | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { key: string; url: string } | null;
    return s && s.key === key ? s.url : null;
  } catch {
    return null;
  }
}

function store(key: string, url: string) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ key, url }));
  } catch {
    /* stockage plein : l'image sera simplement recalculée */
  }
}

export function startAvatarImages() {
  let current = '';
  effect(() => {
    if (status.value !== 'ready') return;
    const cfg = settings.value.avatar;
    const key = imageKey(cfg, 'body');
    if (key === current) return;
    current = key;
    const stored = readStored(key);
    if (stored) {
      cache.set(key, stored);
      avatarImage.value = stored;
      return;
    }
    void renderImage(cfg, 'body').then((url) => {
      if (current !== key) return;
      avatarImage.value = url;
      if (url) store(key, url);
    });
  });
}

/** Image 3D pour une configuration quelconque (aperçus de l'éditeur). Garde la précédente pendant le calcul. */
export function useAvatarImage(cfg: AvatarConfig | null, framing: Framing = 'body'): string | null {
  const key = imageKey(cfg, framing);
  const [state, setState] = useState<{ key: string; url: string | null }>({ key, url: cache.get(key) ?? null });
  useEffect(() => {
    let alive = true;
    const hit = cache.get(key);
    if (hit) setState({ key, url: hit });
    else void renderImage(cfg, framing).then((url) => alive && setState({ key, url }));
    return () => {
      alive = false;
    };
  }, [key]);
  return state.url;
}
