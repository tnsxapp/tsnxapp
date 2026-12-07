import '@fontsource-variable/plus-jakarta-sans';
import './styles/tokens.css';
import './styles/app.css';
import { render } from 'preact';
import { App } from './ui/App';
import { loadAll, startClock } from './data/store';
import { startTheme } from './ui/theme';
import { startRouter } from './ui/router';
import { startCelebrations } from './ui/components/Celebration';
import { startReminders } from './platform/reminders';
import { registerServiceWorker } from './platform/sw';
import { nativeBridge } from './platform/native';
import { startAvatarImages } from './ui/avatar3d/images';

startTheme();
startRouter();
render(<App />, document.getElementById('app')!);

void (async () => {
  await nativeBridge(); // Android : charge le pont natif avant de lire une éventuelle sauvegarde
  await loadAll();
  startClock();
  startCelebrations();
  startAvatarImages();
  startReminders();
  void registerServiceWorker();
})();
