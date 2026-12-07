// Captures d'écran du manifeste (boîte d'installation enrichie de Chrome).
// Prérequis : `npm run preview`. Lancement : NODE_PATH=$(npm root -g) node scripts/make-screenshots.cjs
const { chromium } = require('playwright');
const path = require('node:path');
const OUT = path.resolve(__dirname, '../public/screenshots');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.clock.install({ time: new Date('2026-12-07T19:30:00+01:00') });
  const p = await ctx.newPage();
  await p.goto(process.env.TSNX_URL || 'http://127.0.0.1:4173/');
  await p.waitForSelector('.onb');
  await p.click('text=Commencer');
  await p.click('text=Continuer');
  for (const d of ['lundi', 'mercredi', 'vendredi']) await p.click(`.day-chip[aria-label="${d}"]`);
  await p.click('text=Continuer');
  await p.click("text=C'est parti");
  await p.waitForSelector('.hello');
  await p.locator('.tl-item', { hasText: 'Jeûne' }).locator('.now-btn').click();
  await p.locator('.tl-item', { hasText: 'OMAD' }).locator('.now-btn').click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, 'accueil.png') });
  await p.click('.nav__item[aria-label="Habitudes"]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, 'habitudes.png') });
  await p.click('.nav__item[aria-label="Progrès"]');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'progres.png') });
  await b.close();
})();
