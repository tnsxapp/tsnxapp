import { CAMP_NAMES, type DayStatus, type MountainState } from './day';
import type { ISODate } from './types';

/** Choix déterministe d'une variante selon la date (le message ne change pas à chaque rendu). */
function pick<T>(variants: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return variants[h % variants.length];
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export interface Encouragement {
  title: string;
  body: string;
  tone: 'success' | 'progress' | 'start' | 'rest';
}

/**
 * Message du jour, calculé à partir des vraies données : objectifs faits/restants,
 * journée d'hier, série, distance au prochain camp. Jamais culpabilisant.
 */
export function encouragement(
  today: DayStatus | undefined,
  yesterday: DayStatus | undefined,
  m: MountainState,
  date: ISODate,
): Encouragement {
  const campName = (steps: number) => CAMP_NAMES[Math.min(6, Math.floor(steps / 50))];

  if (!today || today.required === 0) {
    return {
      tone: 'rest',
      title: "Pas d'objectif prévu aujourd'hui",
      body: 'Une journée neutre : la montagne ne bouge pas. Avance tes to-do ou ta lecture si tu en as envie.',
    };
  }

  const remaining = today.required - today.done;

  if (today.perfect) {
    if (m.reached) return { tone: 'success', title: 'Sommet atteint', body: `${m.steps} journées parfaites. Tu es au sommet.` };
    const camp = m.steps % 50 === 0 && m.steps > 0;
    return {
      tone: 'success',
      title: camp ? `${campName(m.steps)} atteint` : pick(['Journée parfaite', 'Tout est fait', 'Un palier de plus'], date),
      body: camp
        ? `Palier ${m.steps} sur ${m.summit}. Prochaine étape : ${campName(m.steps + 50)}.`
        : `Tu grimpes au palier ${m.steps} sur ${m.summit}.${
            m.perfectStreak > 1 ? ` ${m.perfectStreak} journées parfaites d'affilée.` : ''
          }`,
    };
  }

  const toGo =
    remaining === 1 ? 'Plus qu’un objectif pour grimper d’un palier.' : `Encore ${remaining} objectifs pour grimper d’un palier.`;

  if (today.done === 0) {
    const fromYesterday =
      yesterday && yesterday.perfect === false
        ? pick(["Hier n'était pas complet, aujourd'hui est une nouvelle chance.", "Hier est derrière toi. Aujourd'hui compte."], date)
        : m.perfectStreak > 0
          ? `Série en cours : ${plural(m.perfectStreak, 'journée parfaite', 'journées parfaites')}.`
          : pick(['Un objectif après l’autre.', 'La montagne se gravit un palier à la fois.'], date);
    return {
      tone: 'start',
      title: `${plural(today.required, 'objectif', 'objectifs')} aujourd'hui`,
      body: `${fromYesterday} ${toGo}`,
    };
  }

  const near = m.nextCamp && m.toNextCamp <= 5 ? ` Le ${campName(m.nextCamp)} est à ${plural(m.toNextCamp, 'palier', 'paliers')}.` : '';
  return {
    tone: 'progress',
    title: `${today.done} sur ${today.required}`,
    body: `${pick(['Garde le rythme.', 'Ça avance bien.', 'Belle avancée.'], date)} ${toGo}${near}`,
  };
}

/** Message de rythme vers le sommet (écran Montagne). */
export function paceMessage(m: MountainState): string {
  if (m.reached) return 'Sommet atteint. Chaque journée parfaite de plus est un bonus.';
  if (m.daysLeft === 0) return `Programme terminé à ${m.steps} paliers sur ${m.summit}.`;
  if (!m.feasible)
    return `Le sommet n'est plus atteignable sur ce programme (il reste ${m.daysLeft} jours pour ${m.needed} paliers), mais chaque palier gagné reste acquis.`;
  const margin = m.daysLeft - m.needed;
  if (margin === 0) return `Il faut maintenant une journée parfaite chaque jour : ${m.needed} paliers en ${m.daysLeft} jours.`;
  return `${plural(m.needed, 'palier', 'paliers')} à gravir en ${m.daysLeft} jours : tu peux encore te permettre ${plural(margin, 'journée incomplète', 'journées incomplètes')}.`;
}
