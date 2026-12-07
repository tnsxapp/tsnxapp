/**
 * Pont vers l'application Android (.NET MAUI HybridWebView).
 *
 * Dans l'APK, l'interface est servie depuis https://0.0.0.1 par le HybridWebView ;
 * le script `_framework/hybridwebview.js` expose `window.HybridWebView.InvokeDotNet`.
 * Dans la PWA, `isNative()` est faux et chaque fonctionnalité a son équivalent web.
 */

interface HybridWebViewApi {
  InvokeDotNet(method: string, params?: unknown[]): Promise<unknown>;
}

declare global {
  interface Window {
    HybridWebView?: HybridWebViewApi;
    /** Appelé par le natif (bouton Retour Android) : renvoie true si l'interface a géré l'action. */
    tsnxOnBack?: () => boolean;
  }
}

export const NATIVE_ORIGIN_HOST = '0.0.0.1';

export function isNative(): boolean {
  return typeof location !== 'undefined' && location.hostname === NATIVE_ORIGIN_HOST;
}

let bridge: Promise<HybridWebViewApi | null> | null = null;

/** Charge (une seule fois) le script du pont fourni par le HybridWebView. */
export function nativeBridge(): Promise<HybridWebViewApi | null> {
  if (!isNative()) return Promise.resolve(null);
  if (bridge) return bridge;
  bridge = new Promise((resolve) => {
    if (window.HybridWebView) return resolve(window.HybridWebView);
    const s = document.createElement('script');
    s.src = '_framework/hybridwebview.js';
    s.onload = () => resolve(window.HybridWebView ?? null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return bridge;
}

async function invoke<T = unknown>(method: string, ...args: string[]): Promise<T | null> {
  const hwv = await nativeBridge();
  if (!hwv) return null;
  return (await hwv.InvokeDotNet(method, args)) as T;
}

export interface NativeReminder {
  id: number;
  /** Date-heure locale 'AAAA-MM-JJTHH:MM' */
  at: string;
  title: string;
  body: string;
}

export interface NativeFile {
  name: string;
  content: string;
}

/** Méthodes du pont (toutes les valeurs transitent en chaînes pour un passage sûr après élagage .NET). */
export const native = {
  appInfo: () => invoke<string>('AppInfo').then((s) => (s ? (JSON.parse(s) as { version: string; build: string }) : null)),
  saveBackup: (json: string) => invoke<string>('SaveBackup', json),
  loadBackup: () => invoke<string>('LoadBackup'),
  shareText: (title: string, text: string) => invoke<string>('ShareText', title, text),
  shareFile: (name: string, content: string, mime: string) => invoke<string>('ShareFile', name, content, mime),
  pickFile: () => invoke<string>('PickFile').then((s) => (s ? (JSON.parse(s) as NativeFile) : null)),
  scheduleReminders: (list: NativeReminder[]) => invoke<string>('ScheduleReminders', JSON.stringify(list)),
  notificationsAllowed: () => invoke<string>('NotificationsAllowed').then((s) => s === 'true'),
  requestNotifications: () => invoke<string>('RequestNotifications').then((s) => s === 'true'),
  setSystemBars: (dark: boolean, color: string) => invoke<string>('SetSystemBars', dark ? 'dark' : 'light', color),
  exit: () => invoke<string>('ExitApp'),
};
