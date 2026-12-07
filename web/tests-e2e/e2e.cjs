/* Tests de bout en bout de tsnx (Playwright, navigateur Chromium réel).
 *
 * Prérequis : `npm run build` puis `npm run preview` (http://127.0.0.1:4173).
 * Lancement : NODE_PATH=$(npm root -g) node tests-e2e/e2e.cjs
 *
 * Le parcours utilise l'application comme un utilisateur : rien n'est injecté dans la base.
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const URL = process.env.TSNX_URL || 'http://127.0.0.1:4173/';
const SHOTS = process.env.TSNX_SHOTS || path.join(os.tmpdir(), 'tsnx-e2e');
fs.mkdirSync(SHOTS, { recursive: true });

let step = 0;
const results = [];
async function check(name, fn) {
  step++;
  try {
    await fn();
    results.push(['OK', name]);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push(['ÉCHEC', name, e.message]);
    console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`);
    throw e;
  }
}

(async () => {
  // WebGL logiciel (SwiftShader) : comme sur un téléphone, l'avatar est rendu en 3D.
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    colorScheme: 'dark',
    acceptDownloads: true,
  });
  // Horloge contrôlée : lundi 7 décembre 2026, 20 h 30 (heure de Paris).
  await context.clock.install({ time: new Date('2026-12-07T20:30:00+01:00') });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text()));
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${String(step).padStart(2, '0')}-${n}.png`) });
  const longPress = async (loc) => {
    const box = await loc.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await context.clock.runFor(650);
    await page.mouse.up();
  };
  /** Ligne et colonne visibles (dans l'encart de 6 semaines) de la case du jour. */
  const todayCellPosition = (card) =>
    page.locator(card).evaluate((el) => {
      const vp = el.querySelector('.cal__viewport');
      const cell = el.querySelector('.cal__cell[data-today]');
      const a = vp.getBoundingClientRect();
      const b = cell.getBoundingClientRect();
      const size = b.width;
      const pitch = (a.width - size) / 6;
      return { row: Math.round((b.top - a.top) / pitch) + 0, col: Math.round((b.left - a.left) / pitch) + 0 }; // + 0 : évite -0
    });

  try {
    await check('Premier lancement : accueil et réglages initiaux', async () => {
      await page.goto(URL);
      await page.waitForSelector('.onb');
      await page.fill('.onb input.input', 'Alex');
      // Laisse le service worker s'installer et prendre le contrôle : la saisie ne doit pas être perdue.
      await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 10000 });
      await page.waitForTimeout(500);
      assert.equal(await page.inputValue('.onb input.input'), 'Alex');
      await page.click('text=Commencer');
      await page.click('text=Continuer'); // date de début = aujourd'hui
      for (const d of ['lundi', 'mercredi', 'vendredi']) await page.click(`.day-chip[aria-label="${d}"]`);
      await page.click('text=Continuer');
      // Sommeil, Jeûne, OMAD présélectionnés
      assert.equal(await page.locator('.tpl[aria-pressed="true"]').count(), 3);
      await page.click("text=C'est parti");
      await page.waitForSelector('.hello');
      assert.match(await page.textContent('.hello__date'), /Lundi 7 décembre/);
      assert.match(await page.textContent('.hello__kicker'), /Bonsoir Alex/);
      assert.match(await page.textContent('.day-banner'), /Jour\s*1\s*\/\s*365/);
      assert.match(await page.textContent('.day-banner'), /364 j restants/);
    });

    await check('Objectifs du jour : 3 habitudes + la séance (jour de salle)', async () => {
      assert.match(await page.textContent('.focus-card__title'), /4 objectifs aujourd'hui/);
      assert.equal(await page.locator('.timeline .tl-item').count(), 4);
    });

    await check('Cocher une habitude en un geste (Jeûne, OMAD)', async () => {
      const row = (n) => page.locator('.tl-item', { hasText: n });
      await row('Jeûne').locator('.now-btn').click();
      await row('OMAD').locator('.now-btn').click();
      assert.equal(await page.locator('.tl-item.is-done').count(), 2);
      assert.match(await page.textContent('.focus-card__title'), /2 sur 4/);
    });

    await check('Sommeil : coucher/réveil, durée calculée automatiquement', async () => {
      await page.locator('.tl-item', { hasText: 'Sommeil' }).locator('.now-btn').click();
      await page.waitForSelector('.sheet');
      await page.fill('.sheet input[type="time"] >> nth=0', '23:15');
      await page.fill('.sheet input[type="time"] >> nth=1', '07:05');
      assert.match(await page.textContent('.sheet'), /7 h 50/);
      assert.match(await page.textContent('.sheet'), /Objectif ≥ 7 h atteint/);
      await shot('sommeil');
      await page.click('.sheet >> text=Enregistrer');
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.equal(await page.locator('.tl-item.is-done').count(), 3);
    });

    await check('Séance : cocher chaque exercice, progression, séance terminée', async () => {
      await page.locator('.tl-item', { hasText: 'Séance n°1' }).locator('.now-btn').click();
      await page.waitForSelector('.session-hero');
      assert.match(await page.textContent('.session-hero'), /0 sur 10/);
      const checks = page.locator('.ex__check[aria-pressed="false"]');
      await checks.first().click();
      assert.match(await page.textContent('.session-hero'), /1 sur 10/);
      assert.match(await page.textContent('.session-hero'), /9 exercices restants/);
      // séries par pastilles : 4 × 12 → 4 pastilles
      const ex = page.locator('.ex', { hasText: 'Chest flies' });
      for (let i = 0; i < 4; i++) await ex.locator('.sets button').nth(i).click();
      assert.equal(await ex.getAttribute('class'), 'ex is-done');
      // appui long sur une coche : tout le groupe Cardio d'un coup
      await longPress(page.locator('.ex', { hasText: 'Corde à sauter' }).locator('.ex__check'));
      await page.waitForSelector('.toast:has-text("Cardio : 3 exercices validés")');
      assert.match(await page.textContent('.ex-group:has-text("Cardio") .ex-group__title'), /3\/3/);
      while ((await checks.count()) > 0) await checks.first().click();
      assert.match(await page.textContent('.session-hero'), /10 sur 10/);
      assert.match(await page.textContent('.session-hero'), /Séance terminée/);
      await shot('seance');
    });

    await check('Journée parfaite → la montagne monte (palier 1) + célébration', async () => {
      await page.click('[aria-label="Retour"]');
      await page.waitForSelector('.celebrate-root', { timeout: 4000 });
      assert.match(await page.textContent('.fire-card'), /Premier palier/);
      await shot('celebration');
      await page.click('.fire-card [aria-label="Fermer"]');
      await page.click('.nav__item[aria-label="Progrès"]');
      await page.waitForSelector('.mountain__step');
      assert.match(await page.textContent('.mountain__step'), /^1\s*\/\s*300/);
      assert.match(await page.textContent('.encourage'), /Tu grimpes au palier 1 sur 300/);
      await page.waitForTimeout(1300);
      await shot('montagne');
    });

    await check('Décocher le jour même fait redescendre, recocher fait remonter', async () => {
      await page.click('.nav__item[aria-label="Accueil"]');
      await page.locator('.tl-item', { hasText: 'OMAD' }).locator('.now-btn').click();
      assert.match(await page.textContent('.mini-mtn'), /Palier 0/);
      await page.locator('.tl-item', { hasText: 'OMAD' }).locator('.now-btn').click();
      assert.match(await page.textContent('.mini-mtn'), /Palier 1/);
    });

    await check("Fiche d'habitude : série et nombre de fois, accessibles en touchant la carte", async () => {
      await page.click('.nav__item[aria-label="Habitudes"]');
      await page.locator('.habit-card', { hasText: 'Jeûne' }).locator('.habit-card__body').click();
      await page.waitForSelector('.sheet');
      const txt = await page.textContent('.sheet');
      assert.match(txt, /Série actuelle\s*1/);
      assert.match(txt, /Total réalisé\s*1\s*fois/);
      await shot('fiche-habitude');
      await page.goBack(); // le bouton Retour ferme la feuille
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.match(page.url(), /#\/habitudes$/);
    });

    await check('Calendrier : jour 1 en haut à gauche, jours à venir grisés', async () => {
      const pos = await todayCellPosition('.habit-card:has-text("Jeûne")');
      assert.deepEqual(pos, { row: 0, col: 0 });
      const future = await page.locator('.habit-card:has-text("Jeûne") .cal__cell[data-state="future"]').count();
      assert.ok(future > 300, `jours à venir affichés : ${future}`);
    });

    await check('Appuis longs : case du calendrier (corriger le jour) et carte (options)', async () => {
      const cell = page.locator('.habit-card:has-text("OMAD") .cal__cell[data-today]');
      await longPress(cell);
      await page.waitForSelector('.toast:has-text("OMAD : annulé")');
      await longPress(cell);
      await page.waitForSelector('.toast:has-text("OMAD : validé")');
      await longPress(page.locator('.habit-card:has-text("OMAD") .habit-card__head'));
      await page.waitForSelector('.sheet:has-text("Voir la fiche et les statistiques")');
      await page.goBack();
      await page.waitForSelector('.sheet', { state: 'detached' });
    });

    await check('Créer une habitude personnalisée (nombre + valeur cible)', async () => {
      await page.click('text=Ajouter');
      await page.waitForSelector('.sheet');
      await page.fill('#h-name', 'Eau');
      await page.click('.sheet .chip:has-text("Nombre")');
      await page.fill('#h-unit', 'L');
      await page.click('.sheet [role="switch"][aria-label="Valeur cible"]');
      await page.fill('.sheet input[aria-label="Valeur cible"]', '2');
      await page.click('.sheet .swatch[aria-label="Cyan"]');
      await page.click('.sheet .icon-choice[aria-label="droplet"]');
      await page.click("text=Créer l'habitude");
      await page.waitForSelector('.habit-card:has-text("Eau")');
      // saisie partielle : 1,5 L < 2 L → non réalisé
      await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn').click();
      await page.fill('.sheet input[aria-label="Eau"]', '1,5');
      await page.click('.sheet >> text=Enregistrer');
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.match(await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn').textContent(), /1,5 L/);
      assert.equal(await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn--done').count(), 0);
      await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn').click();
      await page.fill('.sheet input[aria-label="Eau"]', '2');
      await page.click('.sheet >> text=Enregistrer');
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.equal(await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn--done').count(), 1);
      await shot('habitudes');
    });

    await check('Lecture : ajouter un livre, progression calculée, statut automatique', async () => {
      await page.click('.nav__item[aria-label="Lecture"]');
      await page.click('text=Ajouter');
      await page.fill('.sheet input[placeholder="Titre du livre"]', 'Les Misérables');
      await page.fill('.sheet input[placeholder="Auteur"]', 'Victor Hugo');
      await page.fill('.sheet input[placeholder="320"]', '400');
      await page.click('.sheet .btn--primary');
      await page.waitForSelector('.sheet', { state: 'detached' });
      await page.click('.segmented button:has-text("À lire")');
      await page.click('text=Commencer');
      await page.click('.segmented button:has-text("En cours")');
      await page.click('text=Page…');
      await page.fill('.sheet input[aria-label="Page actuelle"]', '100');
      await page.click('.sheet .btn--primary');
      await page.waitForSelector('.sheet', { state: 'detached' });
      const card = await page.textContent('.book-card');
      assert.match(card, /100 \/ 400/);
      assert.match(card, /25 %/);
      await page.click('text=+10 pages');
      assert.match(await page.textContent('.book-card'), /110 \/ 400/);
      await shot('lecture');
    });

    await check('To-do : ajout pour aujourd’hui avec heure, « Plus tard », cocher', async () => {
      await page.click('.nav__item[aria-label="Accueil"]');
      await page.click('text=Ajouter une to-do');
      await page.fill('.sheet input[aria-label="Titre"]', 'Appeler le kiné');
      await page.click('.sheet [role="switch"][aria-label="Heure"]');
      await page.fill('.sheet input[type="time"]', '21:45');
      await page.click('.sheet .btn--primary');
      await page.waitForSelector('.sheet', { state: 'detached' });
      await page.click('text=Ajouter une to-do');
      await page.fill('.sheet input[aria-label="Titre"]', 'Renouveler le passeport');
      await page.click('.sheet .chip:has-text("Plus tard")');
      await page.click('.sheet .btn--primary');
      await page.waitForSelector('.sheet', { state: 'detached' });
      assert.equal(await page.locator('.todo', { hasText: 'Appeler le kiné' }).count(), 1);
      assert.equal(await page.locator('.todo', { hasText: 'passeport' }).count(), 0); // pas aujourd'hui
      await page.locator('.todo', { hasText: 'Appeler le kiné' }).locator('.todo__check').click();
      assert.equal(await page.locator('.todo.is-done').count(), 1);
      await page.click('text=Tout voir');
      await page.click('.segmented button:has-text("Plus tard")');
      assert.equal(await page.locator('.todo', { hasText: 'passeport' }).count(), 1);
      // appui long sur une to-do : ses options
      await longPress(page.locator('.todo', { hasText: 'passeport' }).locator('.todo__title'));
      await page.waitForSelector('.sheet:has-text("Choisir une date")');
      await page.goBack();
      await page.waitForSelector('.sheet', { state: 'detached' });
      await page.click('[aria-label="Retour"]');
    });

    await check('Persistance : tout est retrouvé après rechargement', async () => {
      await page.reload();
      await page.waitForSelector('.hello');
      assert.equal(await page.locator('.timeline .tl-item.is-done').count(), 5); // séance + 4 habitudes (dont Eau)
      assert.match(await page.textContent('.mini-mtn'), /Palier 1/);
      assert.match(await page.textContent('.read-card'), /Page 110/);
      assert.equal(await page.locator('.todo.is-done').count(), 1);
    });

    await check('Changement de jour à minuit : Jour 2, la journée d’hier reste acquise', async () => {
      await context.clock.fastForward('04:00:00'); // → mardi 8 décembre, 00 h 30
      await page.waitForFunction(() => document.querySelector('.hello__date')?.textContent?.includes('Mardi 8 décembre'), null, { timeout: 5000 });
      assert.match(await page.textContent('.day-banner'), /Jour\s*2\s*\/\s*365/);
      assert.match(await page.textContent('.mini-mtn'), /Palier 1/);
      // mardi n'est pas un jour de salle : 4 habitudes (dont Eau) à faire
      assert.match(await page.textContent('.focus-card__title'), /4 objectifs aujourd'hui/);
      assert.match(await page.textContent('.sport-card'), /Jour de repos/);
      await shot('jour2');
    });

    await check('Appui long sur « Saisir » : reprend la dernière valeur (Eau : 2 L)', async () => {
      await page.click('.nav__item[aria-label="Habitudes"]');
      await longPress(page.locator('.habit-card:has-text("Eau") .habit-card__btn'));
      await page.waitForSelector('.toast:has-text("Eau : 2 L (comme la dernière fois)")');
      assert.equal(await page.locator('.habit-card', { hasText: 'Eau' }).locator('.habit-card__btn--done').count(), 1);
      await page.click('.nav__item[aria-label="Accueil"]');
    });

    await check('Correction d’un jour passé depuis le calendrier annuel', async () => {
      await page.click('.nav__item[aria-label="Progrès"]');
      await page.click('.cal__cell[aria-label^="lundi 7 décembre"]');
      await page.waitForSelector('.sheet');
      assert.match(await page.textContent('.sheet'), /Journée parfaite/);
      await page.locator('.sheet .list-item', { hasText: 'Jeûne' }).locator('.chip').click(); // annuler
      assert.match(await page.textContent('.sheet__title'), /4 sur 5 objectifs/);
      assert.match(await page.textContent('.mountain__step'), /^0/);
      await page.locator('.sheet .list-item', { hasText: 'Jeûne' }).locator('.chip').click(); // revalider
      assert.match(await page.textContent('.mountain__step'), /^1/);
      await page.goBack();
    });

    await check('Export JSON puis import : données identiques', async () => {
      await page.click('.nav__item[aria-label="Accueil"]');
      await page.click('[aria-label="Réglages"]');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Exporter mes données')]);
      const file = path.join(SHOTS, dl.suggestedFilename());
      await dl.saveAs(file);
      assert.match(dl.suggestedFilename(), /^tsnx-sauvegarde-2026-12-08\.json$/);
      const json = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(json.app, 'tsnx');
      assert.equal(json.data.habits.length, 4);
      assert.equal(json.data.programs.length, 2);
      assert.equal(json.data.sessions.length, 1);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Importer une sauvegarde')]);
      await chooser.setFiles(file);
      await page.click('.sheet >> text=Importer');
      await page.waitForSelector('.toast:has-text("Données importées")');
      await page.click('[aria-label="Retour"]');
      assert.match(await page.textContent('.mini-mtn'), /Palier 1/);
    });

    await check('Hors ligne : l’application s’ouvre sans réseau (service worker)', async () => {
      await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 10000 });
      await context.setOffline(true);
      await page.reload();
      await page.waitForSelector('.hello', { timeout: 10000 });
      assert.match(await page.textContent('.mini-mtn'), /Palier 1/);
      await shot('hors-ligne');
      await context.setOffline(false);
    });

    await check('Montagne en plein écran et avatar personnalisé', async () => {
      await page.click('.nav__item[aria-label="Progrès"]');
      await page.click('.mountain-card--link');
      await page.waitForSelector('.mtn-hero');
      assert.match(await page.textContent('.mtn-page'), /Camp de base[\s\S]*Camp 1 · palier 50/);
      await page.click('.mtn-hero >> text=Avatar');
      await page.waitForSelector('.sheet .avatar-stage img', { timeout: 20000 }); // aperçu 3D
      await page.click('.sheet .segmented button:has-text("Homme")');
      await page.click('.hair-choice:has-text("Bouclée")');
      await page.click('.sheet .swatch[aria-label="Roux"]');
      await page.click('.sheet >> text=Enregistrer');
      await page.waitForSelector('.toast:has-text("Avatar enregistré")');
      assert.equal(await page.locator('text=Crée ton avatar').count(), 0);
      await page.waitForSelector('.mtn-hero image', { timeout: 20000 }); // grimpeur rendu en 3D
      assert.ok(await page.evaluate(() => !!localStorage.getItem('tsnx-avatar-3d')), 'image 3D mémorisée');
      await shot('montagne-avatar');
      await page.click('[aria-label="Retour"]');
    });

    await check('Calendrier par blocs de 6 semaines : jour 42 en bas à droite, jour 43 en haut à gauche', async () => {
      await context.clock.setSystemTime(new Date('2027-01-17T12:00:00+01:00')); // dimanche, jour 42
      await context.clock.runFor(61_000); // l'app vérifie la date chaque minute
      await page.click('.nav__item[aria-label="Habitudes"]');
      await page.waitForFunction(() => !!document.querySelector('.habit-card .cal__cell[data-today][data-date="2027-01-17"]'));
      assert.deepEqual(await todayCellPosition('.habit-card:has-text("Jeûne")'), { row: 5, col: 6 });
      await context.clock.setSystemTime(new Date('2027-01-18T08:00:00+01:00')); // lundi, jour 43 (semaine 7)
      await context.clock.runFor(61_000);
      await page.waitForFunction(() => !!document.querySelector('.habit-card .cal__cell[data-today][data-date="2027-01-18"]'));
      assert.deepEqual(await todayCellPosition('.habit-card:has-text("Jeûne")'), { row: 0, col: 0 });
      await shot('semaine-7');
    });

    await check('PWA installable (critères Chrome)', async () => {
      const cdp = await context.newCDPSession(page);
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      assert.deepEqual(installabilityErrors, [], JSON.stringify(installabilityErrors));
      const { url, errors: manifestErrors } = await cdp.send('Page.getAppManifest');
      assert.match(url, /manifest\.json$/);
      assert.deepEqual(manifestErrors, []);
    });

    await check('Aucune erreur JavaScript pendant le parcours', async () => {
      assert.deepEqual(errors, []);
    });
  } finally {
    await browser.close();
    const ok = results.filter((r) => r[0] === 'OK').length;
    console.log(`\n${ok}/${results.length} vérifications réussies · captures : ${SHOTS}`);
    if (ok !== results.length) process.exitCode = 1;
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
