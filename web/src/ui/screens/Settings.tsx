import { useEffect, useState } from 'preact/hooks';
import { ArrowLeft, Bell, Download, Hand, HardDrive, RotateCcw, ShieldCheck, Trash, Upload } from 'lucide-preact';
import { addDays, formatFull, formatShortYear, isISODate, todayISO } from '../../core/dates';
import { PROGRAM_LENGTH } from '../../core/types';
import type { BackupRecord } from '../../data/backup';
import { exportFileName } from '../../data/backup';
import {
  currentGymDays,
  exportPayload,
  importFile,
  listBackups,
  markExported,
  persistentStorage,
  resetAll,
  restoreBackup,
  setGymDays,
  settings,
  today,
  updateSettings,
} from '../../data/store';
import { pickTextFile, saveTextFile } from '../../platform/files';
import { isNative, native } from '../../platform/native';
import { notifPermission, requestNotificationPermission } from '../../platform/reminders';
import { checkForUpdate, swState, updateReady, applyUpdate } from '../../platform/sw';
import { goBack, openSheet } from '../router';
import { ConfirmSheet } from '../components/Sheet';
import { DayChips, Field, Segmented, Switch } from '../components/basics';
import { silenceCurrentMilestones } from '../components/Celebration';
import { AvatarEditor, AvatarPreview } from '../components/Avatar';
import { toast } from '../toast';

declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;

function when(iso: string | null): string {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  return `${formatShortYear(todayISO(d))} à ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`;
}

export function SettingsScreen() {
  const s = settings.value;
  const t = today.value;
  const [name, setName] = useState(s.name);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [nativePerm, setNativePerm] = useState<boolean | null>(null);
  const native_ = isNative();

  const refreshBackups = () =>
    void listBackups()
      .then(setBackups)
      .catch(() => setBackups([]));
  useEffect(() => {
    refreshBackups();
    if (native_)
      void native
        .notificationsAllowed()
        .then(setNativePerm)
        .catch(() => setNativePerm(null));
  }, []);

  const doExport = async () => {
    try {
      const how = await saveTextFile(exportFileName(t), exportPayload());
      markExported();
      toast(how === 'shared' ? 'Sauvegarde prête à partager' : 'Sauvegarde téléchargée', { tone: 'success' });
    } catch (e) {
      toast(`Export impossible : ${e instanceof Error ? e.message : e}`, { tone: 'error' });
    }
  };

  const doImport = async () => {
    const f = await pickTextFile();
    if (!f) return;
    openSheet(() => (
      <ConfirmSheet
        title="Remplacer toutes les données ?"
        confirm="Importer"
        danger
        text={
          <>
            Le contenu de <b>{f.name}</b> va remplacer toutes tes données actuelles. Une sauvegarde de sécurité est créée juste avant : tu
            pourras revenir en arrière depuis « Sauvegardes automatiques ».
          </>
        }
        onConfirm={async () => {
          const r = await importFile(f.content);
          if (r.ok) {
            silenceCurrentMilestones();
            toast('Données importées', { tone: 'success' });
            refreshBackups();
          } else toast(r.errors[0] ?? 'Fichier invalide', { tone: 'error', duration: 6000 });
        }}
      />
    ));
  };

  const doRestore = (b: BackupRecord) =>
    openSheet(() => (
      <ConfirmSheet
        title="Restaurer cette sauvegarde ?"
        confirm="Restaurer"
        text={`Tes données reviendront à l'état du ${when(b.createdAt)} (${b.summary.habits} habitudes, ${b.summary.habitLogs} saisies, ${b.summary.sessions} séances). L'état actuel est sauvegardé avant.`}
        onConfirm={async () => {
          try {
            await restoreBackup(b.id);
            silenceCurrentMilestones();
            toast('Sauvegarde restaurée', { tone: 'success' });
            refreshBackups();
          } catch (e) {
            toast(`Restauration impossible : ${e instanceof Error ? e.message : e}`, { tone: 'error' });
          }
        }}
      />
    ));

  const onStart = (v: string) => {
    if (!isISODate(v) || v === s.startDate) return;
    openSheet(() => (
      <ConfirmSheet
        title="Changer la date de début ?"
        confirm="Changer"
        text={`Le programme ira du ${formatFull(v)} au ${formatFull(addDays(v, PROGRAM_LENGTH - 1))}. Les journées parfaites sont recomptées sur cette période.`}
        onConfirm={() => {
          updateSettings({ startDate: v });
          toast('Date de début mise à jour', { tone: 'success' });
        }}
      />
    ));
  };

  const askNotif = async () => {
    const ok = await requestNotificationPermission();
    if (native_) setNativePerm(ok);
    toast(ok ? 'Notifications autorisées' : 'Notifications refusées : tu peux les activer dans les réglages du téléphone', {
      tone: ok ? 'success' : 'info',
      duration: 5000,
    });
  };

  const notifOk = native_ ? nativePerm === true : notifPermission.value === 'granted';

  return (
    <main class="page page--sub">
      <header class="page-head">
        <button type="button" class="icon-btn" aria-label="Retour" onClick={() => goBack('/')}>
          <ArrowLeft size={20} strokeWidth={2.4} />
        </button>
        <h1 class="sub-title">Réglages</h1>
      </header>

      <div class="stack">
        <section>
          <div class="section-head">
            <h2>Profil</h2>
          </div>
          <div class="card form">
            <Field label="Prénom (pour l'accueil)">
              <input
                class="input"
                value={name}
                maxLength={30}
                placeholder="Optionnel"
                onInput={(e) => setName((e.target as HTMLInputElement).value)}
                onBlur={() => name !== s.name && updateSettings({ name: name.trim() })}
              />
            </Field>
            <div class="field">
              <span class="field-label">Thème</span>
              <Segmented
                label="Thème"
                value={s.theme}
                onChange={(theme) => updateSettings({ theme })}
                options={[
                  { value: 'auto', label: 'Automatique' },
                  { value: 'dark', label: 'Sombre' },
                  { value: 'light', label: 'Clair' },
                ]}
              />
            </div>
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Avatar du grimpeur</h2>
          </div>
          <div class="card row">
            <div class="avatar-stage" style={{ padding: 4, width: 92, flexShrink: 0 }}>
              <AvatarPreview cfg={s.avatar} size={84} />
            </div>
            <div class="grow">
              <div style={{ fontWeight: 700 }}>{s.avatar ? 'Ton grimpeur sur la montagne' : 'Grimpeur neutre (casque)'}</div>
              <div class="muted small" style={{ margin: '2px 0 10px' }}>
                Silhouette, couleur de peau, coiffure et tenue.
              </div>
              <button type="button" class="btn btn--sm btn--inverse" onClick={() => openSheet(() => <AvatarEditor />)}>
                Personnaliser
              </button>
            </div>
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Programme de 365 jours</h2>
          </div>
          <div class="card form">
            <Field label="Date de début" hint={`Fin le ${formatFull(addDays(s.startDate, PROGRAM_LENGTH - 1))}.`}>
              <input class="input" type="date" value={s.startDate} onChange={(e) => onStart((e.target as HTMLInputElement).value)} />
            </Field>
            <div class="field">
              <span class="field-label">Jours de salle</span>
              <DayChips value={currentGymDays.value} onChange={setGymDays} style={{ '--c': 'var(--sport)', '--c-ink': '#fff' }} />
              <div class="hint">Les séances alternent automatiquement. Un changement s'applique à partir d'aujourd'hui.</div>
            </div>
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Rappels</h2>
          </div>
          <div class="card form">
            <div class="row">
              <div class="grow">
                <div style={{ fontWeight: 700 }}>Rappel du soir</div>
                <div class="muted small">Seulement si des objectifs du jour restent à faire.</div>
              </div>
              <Switch
                checked={s.reminders.dailyEnabled}
                label="Rappel du soir"
                onChange={(v) => {
                  updateSettings({ reminders: { ...s.reminders, dailyEnabled: v } });
                  if (v && !notifOk) void askNotif();
                }}
              />
            </div>
            {s.reminders.dailyEnabled && (
              <input
                class="input"
                type="time"
                value={s.reminders.dailyTime}
                aria-label="Heure du rappel"
                onChange={(e) =>
                  updateSettings({ reminders: { ...s.reminders, dailyTime: (e.target as HTMLInputElement).value || '21:00' } })
                }
              />
            )}
            <div class="row">
              <Bell size={18} />
              <div class="grow small muted">
                {notifOk
                  ? 'Notifications autorisées.'
                  : notifPermission.value === 'unsupported' && !native_
                    ? 'Notifications non disponibles sur ce navigateur.'
                    : 'Notifications non autorisées.'}
              </div>
              {!notifOk && (native_ || notifPermission.value !== 'unsupported') && (
                <button type="button" class="btn btn--sm" onClick={askNotif}>
                  Autoriser
                </button>
              )}
            </div>
            {!native_ && (
              <div class="notice">
                Sur la version web (PWA), Chrome ne permet pas de programmer une notification à l'avance sans serveur : les rappels des
                to-do avec heure et du soir s'affichent tant que l'application est ouverte, et les to-do en retard sont mises en avant à
                l'ouverture. L'application Android envoie, elle, de vraies notifications programmées.
              </div>
            )}
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Gestes</h2>
          </div>
          <div class="card" style={{ padding: '6px 16px' }}>
            {[
              ['Maintenir une case du calendrier', 'corriger ce jour-là (valider, annuler ou saisir)'],
              ["Maintenir une carte d'habitude", 'options : fiche, modifier, archiver, supprimer'],
              ['Maintenir « Saisir »', 'reprendre ta dernière valeur (ou la cible)'],
              ['Maintenir une to-do', 'options : demain, plus tard, date, supprimer'],
              ["Maintenir la coche d'un exercice", 'valider ou annuler tout le groupe'],
              ['Glisser une to-do', 'à droite : faite · à gauche : demain'],
            ].map(([g, a]) => (
              <div class="kv" key={g} style={{ alignItems: 'flex-start' }}>
                <span class="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <Hand size={15} style={{ marginTop: 2, flexShrink: 0 }} />
                  {g}
                </span>
                <span style={{ fontWeight: 600, color: 'var(--text-2)', maxWidth: '52%' }}>{a}</span>
              </div>
            ))}
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Données</h2>
          </div>
          <div class="list">
            <div class="list-item">
              <span class="list-item__icon">
                <ShieldCheck size={19} />
              </span>
              <span class="grow">
                <span class="list-item__title" style={{ display: 'block' }}>
                  Enregistrement automatique
                </span>
                <span class="list-item__sub">
                  Chaque action est enregistrée sur cet appareil.
                  {native_
                    ? ' Une copie est aussi conservée dans les fichiers de l’application.'
                    : persistentStorage.value
                      ? ' Stockage persistant accordé par le navigateur.'
                      : ' Installe l’app pour un stockage persistant.'}
                </span>
              </span>
            </div>
            <button type="button" class="list-item" onClick={doExport}>
              <span class="list-item__icon">
                <Download size={19} />
              </span>
              <span class="grow">
                <span class="list-item__title" style={{ display: 'block' }}>
                  Exporter mes données
                </span>
                <span class="list-item__sub">Fichier JSON · dernier export : {when(s.lastExportAt)}</span>
              </span>
            </button>
            <button type="button" class="list-item" onClick={doImport}>
              <span class="list-item__icon">
                <Upload size={19} />
              </span>
              <span class="grow">
                <span class="list-item__title" style={{ display: 'block' }}>
                  Importer une sauvegarde
                </span>
                <span class="list-item__sub">Remplace les données après vérification du fichier</span>
              </span>
            </button>
          </div>

          <div class="section-head" style={{ marginTop: 22 }}>
            <h2 style={{ fontSize: 17 }}>Sauvegardes automatiques</h2>
            <span class="faint small">7 jours</span>
          </div>
          <div class="list">
            {backups.length === 0 && (
              <div class="list-item">
                <span class="list-item__icon">
                  <HardDrive size={19} />
                </span>
                <span class="list-item__sub">La première sauvegarde est créée automatiquement aujourd'hui.</span>
              </div>
            )}
            {backups.map((b) => (
              <div class="list-item" key={b.id}>
                <span class="list-item__icon">
                  <HardDrive size={19} />
                </span>
                <span class="grow">
                  <span class="list-item__title" style={{ display: 'block' }}>
                    {b.kind === 'auto' ? 'Quotidienne' : b.kind === 'pre-import' ? 'Avant import' : 'Avant restauration'} ·{' '}
                    {when(b.createdAt)}
                  </span>
                  <span class="list-item__sub">
                    {b.summary.habits} habitudes · {b.summary.habitLogs} saisies · {b.summary.sessions} séances · {b.summary.books} livres
                  </span>
                </span>
                <button type="button" class="btn btn--sm" onClick={() => doRestore(b)}>
                  <RotateCcw size={15} /> Restaurer
                </button>
              </div>
            ))}
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Application</h2>
          </div>
          <div class="card">
            <div class="kv">
              <span>Version</span>
              <span>
                {__APP_VERSION__} · {__BUILD_DATE__}
              </span>
            </div>
            <div class="kv">
              <span>Plateforme</span>
              <span>
                {native_ ? 'Android (APK)' : window.matchMedia('(display-mode: standalone)').matches ? 'PWA installée' : 'Navigateur'}
              </span>
            </div>
            {!native_ && (
              <div class="kv">
                <span>Hors ligne</span>
                <span>
                  {swState.value === 'active' ? 'Disponible' : swState.value === 'registering' ? 'Préparation…' : 'Indisponible ici'}
                </span>
              </div>
            )}
            {!native_ && swState.value === 'active' && (
              <button
                type="button"
                class="btn btn--block"
                style={{ marginTop: 10 }}
                onClick={async () => {
                  if (updateReady.value) return applyUpdate();
                  const r = await checkForUpdate();
                  toast(
                    r === 'available'
                      ? 'Nouvelle version prête'
                      : r === 'offline'
                        ? 'Hors ligne : vérification impossible'
                        : 'Tu as la dernière version',
                    { tone: r === 'available' ? 'success' : 'info' },
                  );
                }}
              >
                {updateReady.value ? 'Installer la nouvelle version' : 'Rechercher une mise à jour'}
              </button>
            )}
          </div>
        </section>

        <section class="section">
          <button
            type="button"
            class="btn btn--danger btn--block"
            onClick={() =>
              openSheet(() => (
                <ConfirmSheet
                  title="Tout effacer ?"
                  danger
                  confirm="Tout effacer"
                  text="Habitudes, saisies, séances, livres et to-do seront effacés. Tes deux séances de salle sont remises par défaut. Une sauvegarde de sécurité est créée avant : tu pourras la restaurer ci-dessus."
                  onConfirm={async () => {
                    await resetAll();
                    refreshBackups();
                    toast('Données effacées');
                  }}
                />
              ))
            }
          >
            <Trash size={18} /> Tout effacer
          </button>
        </section>
      </div>
    </main>
  );
}
