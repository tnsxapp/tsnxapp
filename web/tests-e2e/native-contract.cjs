/* Contrat JavaScript ↔ Android (HybridWebView), testé sans émulateur.
 *
 * L'APK sert l'interface depuis https://0.0.0.1 et expose window.HybridWebView via
 * `_framework/hybridwebview.js`. Ici, Playwright sert le build web sur cette origine et remplace
 * ce script par une doublure qui enregistre les appels : on vérifie que l'interface utilise bien
 * le pont natif (sauvegarde, rappels, export, barres système, bouton Retour).
 *
 * Prérequis : `npm run build`. Lancement : NODE_PATH=$(npm root -g) node tests-e2e/native-contract.cjs
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const FAKE_BRIDGE = `
window.__calls = [];
window.__nativeBackup = window.__nativeBackup || '';
window.HybridWebView = {
  InvokeDotNet: async (method, params) => {
    const args = (params || []).map((p) => p);
    window.__calls.push({ method, args });
    switch (method) {
      case 'LoadBackup': return window.__nativeBackup;
      case 'SaveBackup': window.__nativeBackup = args[0]; return 'ok';
      case 'NotificationsAllowed': return 'true';
      case 'RequestNotifications': return 'true';
      case 'PickFile': return '';
      default: return 'ok';
    }
  },
};`;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'dark' });
  await context.clock.install({ time: new Date('2026-12-07T09:00:00+01:00') });
  await context.route('https://0.0.0.1/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/_framework/hybridwebview.js') return route.fulfill({ body: FAKE_BRIDGE, contentType: 'text/javascript' });
    const file = path.join(DIST, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const calls = () => page.evaluate(() => window.__calls.map((c) => c.method));
  let ok = 0;
  const check = async (name, fn) => {
    await fn();
    ok++;
    console.log(`  ✓ ${name}`);
  };

  try {
    await page.goto('https://0.0.0.1/');
    await page.waitForSelector('.onb');

    await check('Plateforme Android détectée, pont chargé, sauvegarde native consultée', async () => {
      const c = await calls();
      assert.ok(c.includes('LoadBackup'), c.join());
      assert.ok(c.includes('SetSystemBars'), c.join());
      const sw = await page.evaluate(() => navigator.serviceWorker?.controller ?? null);
      assert.equal(sw, null, 'pas de service worker dans l’APK');
    });

    await check('Barres système accordées au thème (couleur de fond envoyée au natif)', async () => {
      const bars = await page.evaluate(() => window.__calls.filter((c) => c.method === 'SetSystemBars').pop().args);
      assert.deepEqual(bars, ['dark', '#09090B']);
    });

    await page.click('text=Commencer');
    await page.click('text=Continuer');
    await page.click('.day-chip[aria-label="lundi"]');
    await page.click('text=Continuer');
    await page.click("text=C'est parti");
    await page.waitForSelector('.hello');

    await check('Copie native des données après chaque modification', async () => {
      await page.locator('.tl-item', { hasText: 'Jeûne' }).locator('.now-btn').click();
      await context.clock.fastForward(5000);
      await page.waitForFunction(() => window.__nativeBackup.includes('"habitLogs"'));
      const data = JSON.parse(await page.evaluate(() => window.__nativeBackup));
      assert.equal(data.app, 'tsnx');
      assert.equal(data.data.habitLogs.length, 1);
    });

    await check('Rappels transmis au natif (to-do avec heure + rappel du soir)', async () => {
      await page.click('text=Ajouter une to-do');
      await page.fill('.sheet input[aria-label="Titre"]', 'Appeler le kiné');
      await page.click('.sheet [role="switch"][aria-label="Heure"]');
      await page.fill('.sheet input[type="time"]', '18:30');
      await page.click('.sheet .btn--primary');
      await page.click('[aria-label="Réglages"]');
      await page.click('[role="switch"][aria-label="Rappel du soir"]');
      await context.clock.fastForward(2000);
      await page.waitForFunction(() => window.__calls.some((c) => c.method === 'ScheduleReminders' && c.args[0].includes('Appeler le kiné') && c.args[0].includes('T21:00')));
      const list = JSON.parse(await page.evaluate(() => window.__calls.filter((c) => c.method === 'ScheduleReminders').pop().args[0]));
      const todo = list.find((r) => r.title === 'Appeler le kiné');
      assert.equal(todo.at, '2026-12-07T18:30');
      const evening = list.filter((r) => r.at.endsWith('T21:00'));
      assert.equal(evening.length, 14, '14 rappels du soir programmés à l’avance');
      assert.match(evening[0].body, /objectif/);
    });

    await check('Export : fichier transmis à la feuille de partage native', async () => {
      await page.click('text=Exporter mes données');
      await page.waitForFunction(() => window.__calls.some((c) => c.method === 'ShareFile'));
      const [name, content, mime] = await page.evaluate(() => window.__calls.find((c) => c.method === 'ShareFile').args);
      assert.equal(name, 'tsnx-sauvegarde-2026-12-07.json');
      assert.equal(mime, 'application/json');
      assert.equal(JSON.parse(content).app, 'tsnx');
    });

    await check('Bouton Retour Android : ferme la feuille, puis revient à l’Accueil, puis rend la main', async () => {
      await page.click('[aria-label="Retour"]');
      await page.waitForSelector('.hello');
      await page.click('.nav__item[aria-label="Lecture"]');
      await page.click('text=Ajouter');
      await page.waitForSelector('.sheet');
      assert.equal(await page.evaluate(() => window.tsnxOnBack()), true);
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.equal(await page.evaluate(() => window.tsnxOnBack()), true);
      await page.waitForSelector('.hello');
      assert.equal(await page.evaluate(() => window.tsnxOnBack()), false, 'à l’Accueil : le natif met l’app en arrière-plan');
    });

    await check('Réinstallation : la sauvegarde native est proposée au premier lancement', async () => {
      const backup = await page.evaluate(() => window.__nativeBackup);
      const p2 = await context.newPage();
      await p2.addInitScript((b) => (window.__nativeBackup = b), backup);
      await p2.goto('https://0.0.0.1/');
      // base locale vidée = nouvelle installation
      await p2.evaluate(async () => {
        await new Promise((r) => {
          const req = indexedDB.deleteDatabase('tsnx');
          req.onsuccess = req.onerror = req.onblocked = () => r();
        });
      });
      await page.close();
      await p2.reload();
      await p2.waitForSelector('text=Une sauvegarde a été trouvée');
      await p2.click('text=Restaurer mes données');
      await p2.waitForSelector('.hello');
      assert.equal(await p2.locator('.tl-item.is-done').count(), 1);
    });

    assert.deepEqual(errors, []);
    console.log(`\n${ok}/7 vérifications du contrat natif réussies`);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
