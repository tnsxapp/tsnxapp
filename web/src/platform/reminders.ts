import { effect, signal } from '@preact/signals';
import { addDays, dayNumber, hhmmToMinutes, nowHHMM } from '../core/dates';
import type { ISODate } from '../core/types';
import { liveTodos, settings, status, today, todayStatus } from '../data/store';
import { toast } from '../ui/toast';
import { isNative, native, type NativeReminder } from './native';

/**
 * Rappels.
 * - Android (APK) : notifications programmées par le système (AlarmManager), même application fermée.
 * - PWA : Chrome ne permet pas de programmer une notification locale à l'avance sans serveur ;
 *   les rappels sont donc affichés tant que l'application est ouverte (notification système si
 *   autorisée, sinon message dans l'app), et les to-do en retard sont mises en avant à l'ouverture.
 */

export const notifPermission = signal<NotificationPermission | 'unsupported'>(
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
);

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h % 800_000) + 1;
}

export function computeReminders(t: ISODate, now = nowHHMM()): NativeReminder[] {
  const out: NativeReminder[] = [];
  const horizon = addDays(t, 30);
  for (const todo of liveTodos.value) {
    if (todo.done || !todo.date || !todo.time) continue;
    if (todo.date < t || todo.date > horizon) continue;
    if (todo.date === t && hhmmToMinutes(todo.time) <= hhmmToMinutes(now)) continue;
    out.push({ id: hash(todo.id), at: `${todo.date}T${todo.time}`, title: todo.title, body: 'To-do · tsnx' });
  }
  const r = settings.value.reminders;
  if (r.dailyEnabled) {
    const st = todayStatus.value;
    for (let i = 0; i < 14; i++) {
      const d = addDays(t, i);
      if (i === 0 && (st.perfect !== false || hhmmToMinutes(r.dailyTime) <= hhmmToMinutes(now))) continue;
      const left = i === 0 ? st.required - st.done : 0;
      out.push({
        id: 900_000 + (dayNumber(d) % 90_000),
        at: `${d}T${r.dailyTime}`,
        title: 'tsnx',
        body:
          left > 0
            ? `Encore ${left} objectif${left > 1 ? 's' : ''} pour grimper d'un palier aujourd'hui.`
            : "Pense à valider tes objectifs du jour pour grimper d'un palier.",
      });
    }
  }
  return out;
}

let webTimers: ReturnType<typeof setTimeout>[] = [];

async function showWebNotification(title: string, body: string) {
  if (notifPermission.value === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) {
        await reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: `${title}-${body}` });
        return;
      }
      new Notification(title, { body, icon: 'icon-192.png' });
      return;
    } catch {
      /* repli sur le toast */
    }
  }
  toast(`${title === 'tsnx' ? '' : 'Rappel : '}${title === 'tsnx' ? body : title}`, { duration: 8000 });
}

function scheduleWeb(list: NativeReminder[]) {
  for (const t of webTimers) clearTimeout(t);
  webTimers = [];
  const now = Date.now();
  for (const r of list) {
    const [d, time] = r.at.split('T');
    const at = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +time.slice(0, 2), +time.slice(3, 5)).getTime();
    const delay = at - now;
    if (delay > 0 && delay < 24 * 3600 * 1000) webTimers.push(setTimeout(() => void showWebNotification(r.title, r.body), delay));
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (isNative()) return native.requestNotifications();
  if (typeof Notification === 'undefined') return false;
  const p = await Notification.requestPermission();
  notifPermission.value = p;
  return p === 'granted';
}

export function startReminders() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    if (status.value !== 'ready') return;
    const t = today.value;
    void [liveTodos.value, settings.value.reminders, todayStatus.value.perfect, todayStatus.value.done];
    clearTimeout(timer);
    timer = setTimeout(() => {
      const list = computeReminders(t);
      if (isNative()) void native.scheduleReminders(list).catch((e) => console.warn('[tsnx] rappels', e));
      else scheduleWeb(list);
    }, 800);
  });
}
