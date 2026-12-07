import { useState } from 'preact/hooks';
import { Check, ChevronLeft, Dumbbell } from 'lucide-preact';
import { addDays, formatFull, isISODate, maxDate } from '../../core/dates';
import { exerciseCount } from '../../core/gym';
import { PROGRAM_LENGTH, type Weekday } from '../../core/types';
import { habitFromTemplate, HABIT_TEMPLATES } from '../../data/seed';
import {
  addHabits,
  applyNativeRestore,
  autoBackup,
  livePrograms,
  nativeRestore,
  setGymDays,
  today,
  updateSettings,
} from '../../data/store';
import { HabitIcon } from '../icons';
import { cv } from '../theme';
import { DayChips, Field, LogoMark } from '../components/basics';
import { silenceCurrentMilestones } from '../components/Celebration';
import { toast } from '../toast';

export function Onboarding() {
  const t = today.value;
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [start, setStart] = useState(t);
  const [days, setDays] = useState<Weekday[]>([]);
  const [picked, setPicked] = useState<string[]>(HABIT_TEMPLATES.filter((x) => x.suggested).map((x) => x.key));
  const [busy, setBusy] = useState(false);
  const restore = nativeRestore.value;
  const steps = 4;

  const finish = () => {
    const from = maxDate(t, start);
    addHabits(HABIT_TEMPLATES.filter((x) => picked.includes(x.key)).map((x, i) => habitFromTemplate(x, from, i)));
    if (days.length) setGymDays(days);
    updateSettings({ name: name.trim(), startDate: start, onboarded: true });
    void autoBackup();
  };

  const doRestore = async () => {
    setBusy(true);
    try {
      await applyNativeRestore();
      silenceCurrentMilestones();
      updateSettings({ onboarded: true });
      toast('Données restaurées', { tone: 'success' });
    } catch (e) {
      toast(`Restauration impossible : ${e instanceof Error ? e.message : e}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main class="onb">
      <div class="onb__dots" aria-hidden="true">
        {Array.from({ length: steps }, (_, i) => (
          <span key={i} class={i === step ? 'is-on' : ''} />
        ))}
      </div>

      {step === 0 && (
        <>
          <div class="onb__hero">
            <LogoMark bg size={600} />
          </div>
          <h1 class="onb__title">tsnx</h1>
          <p class="onb__text">
            365 jours pour construire ta routine, suivre ton sport et tes lectures, et gravir la montagne une journée parfaite à la fois.
          </p>
          {restore && (
            <div class="card" style={{ marginTop: 18 }}>
              <div class="card-title">Une sauvegarde a été trouvée</div>
              <p class="muted small" style={{ margin: '6px 0 12px' }}>
                {restore.summary.habits} habitudes, {restore.summary.habitLogs} saisies, {restore.summary.sessions} séances,{' '}
                {restore.summary.books} livres.
              </p>
              <button type="button" class="btn btn--primary btn--block" disabled={busy} onClick={doRestore}>
                Restaurer mes données
              </button>
            </div>
          )}
          <div style={{ marginTop: 20 }}>
            <Field label="Ton prénom (optionnel)">
              <input
                class="input"
                value={name}
                maxLength={30}
                placeholder="Pour te dire bonjour"
                onInput={(e) => setName((e.target as HTMLInputElement).value)}
              />
            </Field>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h1 class="onb__title" style={{ marginTop: 8 }}>
            Quand commence ton année ?
          </h1>
          <p class="onb__text">Le programme dure 365 jours. Par défaut, il démarre aujourd'hui.</p>
          <div class="card form" style={{ marginTop: 22 }}>
            <Field label="Date de début">
              <input
                class="input"
                type="date"
                value={start}
                onInput={(e) => isISODate((e.target as HTMLInputElement).value) && setStart((e.target as HTMLInputElement).value)}
              />
            </Field>
            <div class="kv">
              <span>Jour 1</span>
              <span>{formatFull(start)}</span>
            </div>
            <div class="kv">
              <span>Jour 365</span>
              <span>{formatFull(addDays(start, PROGRAM_LENGTH - 1))}</span>
            </div>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h1 class="onb__title" style={{ marginTop: 8 }}>
            Tes jours de salle
          </h1>
          <p class="onb__text">Ces jours-là, la séance devient un objectif du jour. Tes séances alternent automatiquement.</p>
          <div class="card" style={{ marginTop: 22 }}>
            <DayChips value={days} onChange={setDays} style={{ '--c': 'var(--sport)', '--c-ink': '#fff' }} />
          </div>
          <div class="stack" style={{ marginTop: 14 }}>
            {livePrograms.value.map((p) => (
              <div class="tpl" key={p.id} style={cv(p.color)}>
                <span class="tpl__icon">
                  <Dumbbell size={20} />
                </span>
                <span class="grow">
                  <span class="list-item__title" style={{ display: 'block' }}>
                    {p.name} · déjà prête
                  </span>
                  <span class="list-item__sub">
                    {exerciseCount(p.groups)} exercices · {p.groups.map((g) => g.name).join(', ')}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p class="hint" style={{ marginTop: 12 }}>
            Tu pourras modifier tes programmes et tes jours à tout moment.
          </p>
        </>
      )}

      {step === 3 && (
        <>
          <h1 class="onb__title" style={{ marginTop: 8 }}>
            Tes premières habitudes
          </h1>
          <p class="onb__text">
            Choisis celles à suivre dès maintenant. Tu pourras en créer d'autres, avec le type de saisie de ton choix.
          </p>
          <div class="stack" style={{ marginTop: 20 }}>
            {HABIT_TEMPLATES.map((tp) => {
              const on = picked.includes(tp.key);
              return (
                <button
                  type="button"
                  key={tp.key}
                  class="tpl"
                  style={cv(tp.color)}
                  aria-pressed={on}
                  onClick={() => setPicked(on ? picked.filter((k) => k !== tp.key) : [...picked, tp.key])}
                >
                  <span class="tpl__icon">
                    <HabitIcon name={tp.icon} size={21} />
                  </span>
                  <span class="grow">
                    <span class="list-item__title" style={{ display: 'block' }}>
                      {tp.name}
                    </span>
                    <span class="list-item__sub">{tp.hint}</span>
                  </span>
                  <span class="tpl__check">{on && <Check size={15} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <div class="onb__foot">
        {step > 0 && (
          <button
            type="button"
            class="icon-btn icon-btn--plain"
            style={{ width: 56, height: 56 }}
            aria-label="Retour"
            onClick={() => setStep(step - 1)}
          >
            <ChevronLeft size={22} />
          </button>
        )}
        <button type="button" class="btn btn--primary btn--lg grow" onClick={() => (step < steps - 1 ? setStep(step + 1) : finish())}>
          {step === 0 ? 'Commencer' : step < steps - 1 ? 'Continuer' : "C'est parti"}
        </button>
      </div>
    </main>
  );
}
