import { Flag, Flame, Maximize2, MountainSnow, Sparkles, Sunrise } from 'lucide-preact';
import { CAMP_NAMES, dayStatus } from '../../core/day';
import { addDays, capitalize, formatFull, formatShort, formatShortYear } from '../../core/dates';
import { encouragement, paceMessage } from '../../core/encouragement';
import { formatValue, habitStats, isFinished, isDoneOn } from '../../core/habits';
import { isComplete, sessionProgress } from '../../core/gym';
import { weeklyPerfectRate } from '../../core/stats';
import type { ISODate } from '../../core/types';
import {
  dayCtx,
  getHabitValue,
  liveHabits,
  logIndex,
  mountain,
  programDayList,
  progress,
  sessionsByDate,
  settings,
  today,
  todayStatus,
  yesterdayStatus,
} from '../../data/store';
import { HabitIcon } from '../icons';
import { navigate, openSheet } from '../router';
import { cv } from '../theme';
import { Bar, PageHead, Stat, pct } from '../components/basics';
import { Sheet } from '../components/Sheet';
import { BarChart } from '../components/Charts';
import { Calendar, HeatLegend, programCell } from '../components/Heatmaps';
import { Mountain } from '../components/Mountain';
import { logHabit } from './HabitSheets';
import { openSessionDetail } from './Sport';

export function ProgressScreen() {
  const t = today.value;
  const m = mountain.value;
  const p = progress.value;
  const days = programDayList.value;
  const enc = encouragement(todayStatus.value, yesterdayStatus.value, m, t);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const weekly = weeklyPerfectRate(days)
    .slice(-12)
    .map((w) => ({
      key: w.week,
      label: formatShort(w.week).replace('.', ''),
      value: Math.round(w.value * 100),
      title: `Semaine du ${formatShort(w.week)} · ${w.n} jour${w.n > 1 ? 's' : ''} avec objectifs`,
    }));
  const camp = CAMP_NAMES[Math.min(6, m.camp)];
  const idx = logIndex.value;
  const rates = liveHabits.value
    .map((h) => ({ h, st: habitStats(h, idx, t) }))
    .filter((x) => x.st.rate !== null)
    .sort((a, b) => (b.st.rate ?? 0) - (a.st.rate ?? 0));
  const regularity = m.evaluated ? m.perfectCount / m.evaluated : null;

  return (
    <main class="page">
      <PageHead title="Progrès" />

      <button
        type="button"
        class="mountain-card mountain-card--link"
        aria-label="Agrandir la montagne"
        onClick={() => navigate('/montagne')}
      >
        <Mountain steps={m.steps} />
        <span class="mountain__expand" aria-hidden="true">
          <Maximize2 size={17} strokeWidth={2.4} />
        </span>
        <div class="mountain__overlay">
          <div>
            <div class="mountain__step">
              {m.steps}
              <small> / {m.summit}</small>
            </div>
            <div class="muted small" style={{ fontWeight: 650, marginTop: 4 }}>
              paliers gravis
            </div>
          </div>
          <div class="mountain__camp">{m.reached ? 'Sommet' : m.steps === 0 ? 'Camp de base' : camp}</div>
        </div>
      </button>

      <div class={`card encourage${enc.tone === 'success' ? ' encourage--success' : ''}`} style={{ marginTop: 12 }}>
        <div class="encourage__icon">
          {enc.tone === 'success' ? <Sparkles size={22} /> : enc.tone === 'rest' ? <Sunrise size={22} /> : <MountainSnow size={22} />}
        </div>
        <div class="grow">
          <div class="encourage__title">{enc.title}</div>
          <div class="encourage__body">{enc.body}</div>
          <div class="encourage__body" style={{ marginTop: 8, color: 'var(--text-3)' }}>
            {paceMessage(m)}
          </div>
        </div>
      </div>

      <div class="stat-grid" style={{ marginTop: 12 }}>
        <Stat
          label="Journées parfaites"
          value={m.perfectCount}
          sub={`sur ${m.evaluated} jour${m.evaluated > 1 ? 's' : ''} avec objectifs`}
        />
        <Stat label="Régularité" value={pct(regularity)} sub="journées parfaites" />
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
          <h2>Programme</h2>
          <span class="faint small">{p.state === 'running' ? `Jour ${p.day}` : p.state === 'before' ? 'À venir' : 'Terminé'}</span>
        </div>
        <div class="card">
          <div class="row" style={{ marginBottom: 10 }}>
            <div class="grow" style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>
              {Math.round(p.ratio * 100)} %
            </div>
            <div class="muted small" style={{ textAlign: 'right' }}>
              {p.elapsed} jour{p.elapsed > 1 ? 's' : ''} écoulé{p.elapsed > 1 ? 's' : ''}
              <br />
              {p.remaining} restant{p.remaining > 1 ? 's' : ''}
            </div>
          </div>
          <Bar value={p.ratio} height={10} />
          <div class="row muted small" style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <span>{formatShortYear(p.start)}</span>
            <span>{formatShortYear(p.end)}</span>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Calendrier</h2>
          <span class="faint small">Touche un jour pour le voir ou le corriger</span>
        </div>
        <div class="card" style={cv('#FF0F57')}>
          <Calendar
            start={p.start}
            end={p.end}
            today={t}
            cell={programCell(byDate, t, p.start, p.end)}
            numbers
            label="Calendrier du programme"
            onTap={(d) => (d <= t ? openDaySheet(d) : undefined)}
          />
          <HeatLegend />
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Journées parfaites</h2>
          <span class="faint small">% par semaine</span>
        </div>
        <div class="card">
          <BarChart data={weekly} max={100} format={(v) => `${Math.round(v)}`} unit=" %" emptyText="Les semaines apparaîtront ici" />
        </div>
      </section>

      {rates.length > 0 && (
        <section class="section">
          <div class="section-head">
            <h2>Régularité par habitude</h2>
          </div>
          <div class="card" style={{ padding: '8px 16px' }}>
            {rates.map(({ h, st }) => (
              <div class="rate-row" key={h.id} style={cv(h.color)}>
                <div class="row" style={{ minWidth: 0, gap: 8 }}>
                  <span style={{ color: 'var(--c-accent)' }}>
                    <HabitIcon name={h.icon} size={17} />
                  </span>
                  <span class="ellipsis" style={{ fontWeight: 650, opacity: isFinished(h, t) ? 0.6 : 1 }}>
                    {h.name}
                  </span>
                </div>
                <Bar value={st.rate ?? 0} color="var(--c-accent)" track="var(--c-tint-strong)" />
                <span class="rate-row__pct">{pct(st.rate)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

// ——— Jour passé : consultation et correction ———

export function openDaySheet(date: ISODate) {
  openSheet(() => <DaySheet date={date} />);
}

function DaySheet({ date }: { date: ISODate }) {
  const t = today.value;
  const st = dayStatus(dayCtx.value, date);
  const idx = logIndex.value;
  const s = sessionsByDate.value.get(date);
  const start = settings.value.startDate;
  return (
    <Sheet
      title={
        <>
          {capitalize(formatFull(date))}
          <div class="muted" style={{ fontSize: 14, fontWeight: 600 }}>
            {st.required === 0 ? 'Aucun objectif prévu' : st.perfect ? 'Journée parfaite' : `${st.done} sur ${st.required} objectifs`}
          </div>
        </>
      }
    >
      <div class="stack">
        {date < start && <div class="notice">Ce jour est antérieur au début du programme : il ne compte pas pour la montagne.</div>}
        {date > t && <div class="notice">Ce jour n'est pas encore arrivé.</div>}
        {st.objectives.length === 0 && <p class="muted">Rien n'était prévu ce jour-là.</p>}
        <div class="list">
          {st.objectives.map((o) =>
            o.type === 'gym' ? (
              <button
                type="button"
                class="list-item"
                key="gym"
                style={cv(s?.color ?? '#FF5A1F')}
                onClick={() => (s ? openSessionDetail(date) : undefined)}
                disabled={!s}
              >
                <span class="list-item__icon" style={o.done ? { background: 'var(--c)', color: 'var(--c-ink)' } : undefined}>
                  <Flame size={18} />
                </span>
                <span class="grow">
                  <span class="list-item__title" style={{ display: 'block' }}>
                    {s?.programName ?? 'Séance de salle'}
                  </span>
                  <span class="list-item__sub">
                    {s
                      ? `${sessionProgress(s).done} sur ${sessionProgress(s).total} exercices${isComplete(s) ? ' · terminée' : ''}`
                      : 'Pas de séance enregistrée'}
                  </span>
                </span>
              </button>
            ) : (
              <div class="list-item" key={o.habit.id} style={cv(o.habit.color)}>
                <span
                  class="list-item__icon"
                  style={isDoneOn(o.habit, idx, date) ? { background: 'var(--c)', color: 'var(--c-ink)' } : undefined}
                >
                  <HabitIcon name={o.habit.icon} size={18} />
                </span>
                <span class="grow">
                  <span class="list-item__title" style={{ display: 'block' }}>
                    {o.habit.name}
                    {!o.required && <span class="faint small"> · hebdo</span>}
                  </span>
                  <span class="list-item__sub">
                    {formatValue(o.habit, getHabitValue(o.habit.id, date)) || (o.done ? 'Fait' : 'Non fait')}
                  </span>
                </span>
                {date <= t && (
                  <button type="button" class="chip" style={{ height: 34 }} onClick={() => logHabit(o.habit, date)}>
                    {o.habit.kind === 'check' ? (o.done ? 'Annuler' : 'Valider') : 'Saisir'}
                  </button>
                )}
              </div>
            ),
          )}
        </div>
        {date <= t && date >= start && <p class="hint">Corriger un oubli met à jour la journée, les séries et la montagne.</p>}
        {date > addDays(t, 0) && null}
      </div>
    </Sheet>
  );
}
