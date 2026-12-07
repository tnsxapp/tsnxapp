/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version: string };
const buildDate = new Date().toISOString().slice(0, 10);

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

/**
 * Génère dist/service-worker.js après la compilation : liste exacte des fichiers à pré-cacher
 * et numéro de version dérivé de leur contenu (toute modification = nouvelle version détectée).
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'tsnx-service-worker',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const files = listFiles(outDir)
        .map((p) => relative(outDir, p).split('\\').join('/'))
        .filter((f) => f !== 'service-worker.js' && f !== '_headers' && f !== '_redirects' && !f.endsWith('.map') && !f.startsWith('screenshots/'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = `${pkg.version}-${hash.digest('hex').slice(0, 10)}`;
      const precache = ['./', ...files.map((f) => `./${f}`)];
      const tpl = readFileSync(resolve(__dirname, 'scripts/service-worker.template.js'), 'utf8');
      writeFileSync(join(outDir, 'service-worker.js'), tpl.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(precache, null, 2)));
      console.log(`\n[tsnx] service-worker.js : version ${version}, ${precache.length} fichiers pré-cachés`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  build: {
    target: 'es2021',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 600,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
