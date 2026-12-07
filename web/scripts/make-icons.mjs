// Génère les icônes de l'application à partir du logo vectorisé (src/ui/logo-data.ts).
// Usage : node scripts/make-icons.mjs  → public/*.png, public/favicon.svg, ../android/Tsnx.App/Resources/AppIcon/*.svg
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const src = readFileSync(resolve(root, 'src/ui/logo-data.ts'), 'utf8');
const silhouette = /LOGO_SILHOUETTE = '([^']+)'/.exec(src)[1];
const rock = [...src.matchAll(/'(M1000 716[^']+|M455 1000[^']+)'/g)].map((m) => m[1]);

const BRAND = '#FF0F57';
const sky = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.28" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFC2D3"/></linearGradient>`;
// Montagne légèrement agrandie pour rester lisible en petit format.
const mountain = (t = 'translate(-60 -115) scale(1.12)') =>
  `<g transform="${t}"><path d="${silhouette}" fill="#FFFFFF"/>${rock.map((d) => `<path d="${d}" fill="${BRAND}"/>`).join('')}</g>`;

const fullBleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs>${sky('s')}</defs><rect width="1000" height="1000" fill="url(#s)"/>${mountain()}</svg>`;
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs>${sky('s')}<clipPath id="r"><rect width="1000" height="1000" rx="225"/></clipPath></defs><g clip-path="url(#r)"><rect width="1000" height="1000" fill="url(#s)"/>${mountain()}</g></svg>`;
// Masquable : contenu dans la zone sûre (cercle de 80 %) → montagne un peu plus petite.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs>${sky('s')}</defs><rect width="1000" height="1000" fill="url(#s)"/>${mountain('translate(0 0) scale(1)')}</svg>`;

const out = (f) => resolve(root, 'public', f);
mkdirSync(resolve(root, 'public'), { recursive: true });

const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out(file));

await png(rounded, 512, 'icon-512.png');
await png(rounded, 192, 'icon-192.png');
await png(maskable, 512, 'icon-maskable-512.png');
await png(maskable, 192, 'icon-maskable-192.png');
await png(fullBleed, 180, 'apple-touch-icon.png');
writeFileSync(out('favicon.svg'), rounded);

// Android (MAUI) : icône adaptative = fond + premier plan (zone sûre 66 %).
const androidDir = resolve(root, '../android/Tsnx.App/Resources/AppIcon');
mkdirSync(androidDir, { recursive: true });
writeFileSync(
  resolve(androidDir, 'appicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="456" height="456" viewBox="0 0 1000 1000"><defs>${sky('s')}</defs><rect width="1000" height="1000" fill="url(#s)"/></svg>`,
);
writeFileSync(
  resolve(androidDir, 'appiconfg.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="456" height="456" viewBox="0 0 1000 1000">${mountain('translate(0 30) scale(1)')}</svg>`,
);
const splashDir = resolve(root, '../android/Tsnx.App/Resources/Splash');
mkdirSync(splashDir, { recursive: true });
writeFileSync(
  resolve(splashDir, 'splash.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="208" height="208" viewBox="0 330 1000 670"><path d="${silhouette}" fill="#FFFFFF"/>${rock.map((d) => `<path d="${d}" fill="${BRAND}"/>`).join('')}</svg>`,
);
console.log('Icônes générées.');
