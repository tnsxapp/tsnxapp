import { signal } from '@preact/signals';
import { isNative } from './native';

/**
 * Service worker (PWA uniquement) : hors ligne complet et mises à jour maîtrisées.
 * Une nouvelle version s'installe en arrière-plan ; l'utilisateur choisit quand l'appliquer
 * (bandeau « Nouvelle version disponible »), pour ne jamais recharger l'app au milieu d'une saisie.
 */

export const updateReady = signal(false);
export const swState = signal<'unsupported' | 'registering' | 'active' | 'error'>('unsupported');
let registration: ServiceWorkerRegistration | null = null;
/** Rechargement seulement quand l'utilisateur a accepté la mise à jour
 * (la toute première installation prend aussi le contrôle de la page : il ne faut pas recharger). */
let updateRequested = false;

export async function registerServiceWorker() {
  if (isNative() || !('serviceWorker' in navigator)) return;
  if (!window.isSecureContext) return;
  swState.value = 'registering';
  try {
    registration = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
    swState.value = 'active';
    const watch = (w: ServiceWorker | null) => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = true;
      });
    };
    if (registration.waiting && navigator.serviceWorker.controller) updateReady.value = true;
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration!.installing));
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !updateRequested) return;
      reloading = true;
      location.reload();
    });
    // Vérifie les mises à jour au retour sur l'app (au plus une fois par heure).
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 3600_000) {
        last = Date.now();
        void registration?.update().catch(() => {});
      }
    });
  } catch (e) {
    console.warn('[tsnx] service worker', e);
    swState.value = 'error';
  }
}

export function applyUpdate() {
  updateRequested = true;
  const w = registration?.waiting;
  if (w) w.postMessage({ type: 'SKIP_WAITING' });
  else location.reload();
}

export async function checkForUpdate(): Promise<'none' | 'available' | 'offline' | 'unsupported'> {
  if (!registration) return 'unsupported';
  try {
    await registration.update();
    await new Promise((r) => setTimeout(r, 1200));
    return updateReady.value || registration.waiting ? 'available' : 'none';
  } catch {
    return 'offline';
  }
}
