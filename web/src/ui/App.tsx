import { Component, type ComponentChildren } from 'preact';
import { Download, RefreshCw } from 'lucide-preact';
import { fatalError, settings, status, exportPayload } from '../data/store';
import { exportFileName } from '../data/backup';
import { todayISO } from '../core/dates';
import { saveTextFile } from '../platform/files';
import { applyUpdate, updateReady } from '../platform/sw';
import { route } from './router';
import { BottomNav, SaveIndicator, Toasts } from './components/Chrome';
import { SheetHost } from './components/Sheet';
import { CelebrationLayer } from './components/Celebration';
import { LogoMark } from './components/basics';
import { HomeScreen } from './screens/Home';
import { HabitsScreen } from './screens/Habits';
import { SessionScreen, SportScreen } from './screens/Sport';
import { ReadingScreen } from './screens/Reading';
import { ProgressScreen } from './screens/Progress';
import { MountainScreen } from './screens/MountainScreen';
import { TodosScreen } from './screens/Todos';
import { SettingsScreen } from './screens/Settings';
import { Onboarding } from './screens/Onboarding';

/** Filet de sécurité : en cas d'erreur d'affichage, on garde la possibilité d'exporter ses données. */
class ErrorBoundary extends Component<{ children: ComponentChildren }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[tsnx] erreur d’affichage', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div class="fatal">
        <LogoMark size={64} />
        <h1 style={{ fontSize: 22 }}>Un problème d'affichage est survenu</h1>
        <p class="muted">
          Tes données sont intactes sur cet appareil. Tu peux recharger l'application ou exporter une sauvegarde par sécurité.
        </p>
        <button type="button" class="btn btn--primary" onClick={() => location.reload()}>
          <RefreshCw size={18} /> Recharger
        </button>
        <button type="button" class="btn" onClick={() => void saveTextFile(exportFileName(todayISO()), exportPayload())}>
          <Download size={18} /> Exporter mes données
        </button>
        <code class="faint small">{String(this.state.error.message)}</code>
      </div>
    );
  }
}

function Screen() {
  switch (route.value) {
    case '/habitudes':
      return <HabitsScreen />;
    case '/sport':
      return <SportScreen />;
    case '/sport/seance':
      return <SessionScreen />;
    case '/lecture':
      return <ReadingScreen />;
    case '/progres':
      return <ProgressScreen />;
    case '/montagne':
      return <MountainScreen />;
    case '/todo':
      return <TodosScreen />;
    case '/reglages':
      return <SettingsScreen />;
    default:
      return <HomeScreen />;
  }
}

export function App() {
  if (status.value === 'loading')
    return (
      <div class="splash" aria-label="Chargement">
        <LogoMark size={84} />
      </div>
    );
  if (status.value === 'error')
    return (
      <div class="fatal">
        <LogoMark size={64} />
        <h1 style={{ fontSize: 22 }}>Impossible d'ouvrir le stockage local</h1>
        <p class="muted">
          Le navigateur refuse l'accès au stockage de l'application (navigation privée ou stockage désactivé ?). Rien n'a été effacé.
        </p>
        <code class="faint small">{fatalError.value}</code>
        <button type="button" class="btn btn--primary" onClick={() => location.reload()}>
          Réessayer
        </button>
      </div>
    );

  return (
    <ErrorBoundary>
      {settings.value.onboarded ? (
        <>
          <Screen />
          <BottomNav />
        </>
      ) : (
        <Onboarding />
      )}
      <SheetHost />
      <Toasts />
      <SaveIndicator />
      <CelebrationLayer />
      {updateReady.value && (
        <div class="update-bar" role="status">
          <span class="grow">Nouvelle version disponible</span>
          <button type="button" class="btn btn--sm btn--primary" onClick={applyUpdate}>
            Mettre à jour
          </button>
        </div>
      )}
    </ErrorBoundary>
  );
}
