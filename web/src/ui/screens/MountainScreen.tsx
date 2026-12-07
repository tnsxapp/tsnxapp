import { ArrowLeft, Check, Flag, Flame, Minus, MountainSnow, UserRound } from 'lucide-preact';
import { altitudeFor, CAMP_NAMES, campDates, dayStatus, SUMMIT_ALTITUDE } from '../../core/day';
import { addDays, capitalize, dateRange, formatShortYear, formatWeekdayShort, maxDate } from '../../core/dates';
import { encouragement, paceMessage } from '../../core/encouragement';
import { CAMP_EVERY, SUMMIT_STEPS } from '../../core/types';
import { dayCtx, mountain, programDayList, progress, settings, today, todayStatus, yesterdayStatus } from '../../data/store';
import { goBack, openSheet } from '../router';
import { Bar, Stat } from '../components/basics';
import { AvatarEditor } from '../components/Avatar';
import { Mountain } from '../components/Mountain';

const nf = new Intl.NumberFormat('fr-FR');

/** La montagne en grand : où j'en suis, les camps, le rythme, les derniers jours. */
export function MountainScreen() {
  const t = today.value;
  const m = mountain.value;
  const p = progress.value;
  const days = programDayList.value;
  const camps = campDates(days);
  const enc = encouragement(todayStatus.value, yesterdayStatus.value, m, t);
  const alt = altitudeFor(m.steps);
  const week = dateRange(maxDate(addDays(t, -6), p.start), t).map((d) => dayStatus(dayCtx.value, d));
  const campLabel = m.reached ? 'Sommet' : m.steps < CAMP_EVERY ? 'Camp de base' : CAMP_NAMES[m.camp];

  return (
    <main class="mtn-page">
      <section class="mtn-hero">
        <Mountain steps={m.steps} detailed />
        <div class="mtn-hero__top">
          <button type="button" class="icon-btn" aria-label="Retour" onClick={() => goBack('/progres')}>
            <ArrowLeft size={20} strokeWidth={2.4} />
          </button>
          <div class="mountain__camp">{campLabel}</div>
          <button type="button" class="pill-btn" onClick={() => openSheet(() => <AvatarEditor />)}>
            Avatar
            <span class="pill-btn__icon">
              <UserRound size={17} strokeWidth={2.4} />
            </span>
          </button>
        </div>
        <div class="mtn-hero__bottom">
          <div class="mountain__step">
            {m.steps}
            <small> / {SUMMIT_STEPS}</small>
          </div>
          <div class="mtn-hero__meta">
            {Math.round(m.ratio * 100)} % de l'ascension · {nf.format(alt)} m
          </div>
        </div>
      </section>

      <div class="page page--sub mtn-body">
        {!settings.value.avatar && (
          <button
            type="button"
            class="gesture-tip"
            style={{ width: '100%', textAlign: 'left' }}
            onClick={() => openSheet(() => <AvatarEditor />)}
          >
            <UserRound size={18} style={{ flexShrink: 0, marginTop: 1, color: 'var(--brand)' }} />
            <span>
              <b>Crée ton avatar</b> : le grimpeur porte un casque neutre tant que tu ne l'as pas personnalisé.
            </span>
          </button>
        )}

        <div class="card">
          <div class="row" style={{ marginBottom: 10 }}>
            <div class="grow">
              <div class="card-title">{m.reached ? 'Sommet atteint' : `Prochain camp : ${CAMP_NAMES[Math.min(6, m.camp + 1)]}`}</div>
              <div class="muted small">
                {m.reached
                  ? `${SUMMIT_STEPS} journées parfaites`
                  : `Plus que ${m.toNextCamp} palier${m.toNextCamp > 1 ? 's' : ''} (palier ${m.nextCamp})`}
              </div>
            </div>
            <MountainSnow size={22} style={{ color: 'var(--brand)' }} />
          </div>
          <Bar value={m.reached ? 1 : (m.steps % CAMP_EVERY) / CAMP_EVERY} height={10} />
        </div>

        <div class="card" style={{ marginTop: 12 }}>
          <div class="encourage__title">{enc.title}</div>
          <div class="encourage__body">{enc.body}</div>
          <div class="encourage__body" style={{ marginTop: 8, color: 'var(--text-3)' }}>
            {paceMessage(m)}
          </div>
        </div>

        <div class="stat-grid" style={{ marginTop: 12 }}>
          <Stat
            label="Journées parfaites"
            value={m.perfectCount}
            sub={`sur ${m.evaluated} jour${m.evaluated > 1 ? 's' : ''} avec objectifs`}
          />
          <Stat label="Jours restants" value={p.remaining} sub={`${m.needed} palier${m.needed > 1 ? 's' : ''} à gravir`} />
          <Stat
            label="Série en cours"
            icon={<Flame size={14} strokeWidth={2.6} style={{ color: 'var(--brand)' }} />}
            value={m.perfectStreak}
            unit={m.perfectStreak > 1 ? 'jours' : 'jour'}
          />
          <Stat
            label="Meilleure série"
            icon={<Flag size={14} strokeWidth={2.6} />}
            value={m.bestPerfectStreak}
            unit={m.bestPerfectStreak > 1 ? 'jours' : 'jour'}
          />
        </div>

        <section class="section">
          <div class="section-head">
            <h2>7 derniers jours</h2>
          </div>
          <div class="card week-strip">
            {week.map((d) => {
              const state = d.perfect === true ? 'perfect' : d.required === 0 ? 'neutral' : d.date === t ? 'today' : 'missed';
              return (
                <div class="week-strip__day" key={d.date} data-state={state}>
                  <span class="week-strip__dot">
                    {state === 'perfect' ? <Check size={16} strokeWidth={3} /> : state === 'neutral' ? <Minus size={14} /> : null}
                  </span>
                  <span class="week-strip__label">{d.date === t ? 'auj.' : formatWeekdayShort(d.date)}</span>
                </div>
              );
            })}
          </div>
          <div class="legend" style={{ justifyContent: 'center' }}>
            <span class="week-strip__mini" data-state="perfect" /> parfaite
            <span class="week-strip__mini" data-state="missed" style={{ marginLeft: 8 }} /> incomplète
            <span class="week-strip__mini" data-state="neutral" style={{ marginLeft: 8 }} /> sans objectif
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Les camps</h2>
          </div>
          <div class="list">
            <div class="list-item">
              <span class="camp-dot is-on">
                <Flag size={15} />
              </span>
              <span class="grow">
                <span class="list-item__title" style={{ display: 'block' }}>
                  Camp de base
                </span>
                <span class="list-item__sub">Départ le {formatShortYear(p.start)} · 0 m</span>
              </span>
            </div>
            {camps.map((date, i) => {
              const step = (i + 1) * CAMP_EVERY;
              const name = step === SUMMIT_STEPS ? 'Sommet' : CAMP_NAMES[i + 1];
              return (
                <div class="list-item" key={step}>
                  <span class={`camp-dot${date ? ' is-on' : ''}`}>{date ? <Check size={15} strokeWidth={3} /> : step}</span>
                  <span class="grow">
                    <span class="list-item__title" style={{ display: 'block' }}>
                      {name} · palier {step}
                    </span>
                    <span class="list-item__sub">
                      {date ? `Atteint le ${formatShortYear(date)}` : `Encore ${step - m.steps} palier${step - m.steps > 1 ? 's' : ''}`} ·{' '}
                      {nf.format(altitudeFor(step))} m
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Comment on grimpe</h2>
          </div>
          <div class="card muted small" style={{ lineHeight: 1.55 }}>
            Une <b style={{ color: 'var(--text)' }}>journée parfaite</b>, c'est-à-dire tous les objectifs prévus ce jour-là remplis, fait
            monter d'un palier. Une journée incomplète ne fait pas redescendre. Un camp t'attend tous les {CAMP_EVERY} paliers et le sommet
            est à {SUMMIT_STEPS}, sur les 365 jours du programme. L'altitude est symbolique : le sommet culmine à{' '}
            {nf.format(SUMMIT_ALTITUDE)} m, comme le mont Blanc.
            <div style={{ marginTop: 8 }}>{capitalize(`programme du ${formatShortYear(p.start)} au ${formatShortYear(p.end)}`)}.</div>
          </div>
        </section>
      </div>
    </main>
  );
}
