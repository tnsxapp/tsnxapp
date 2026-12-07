import { isNative, native } from './native';

/**
 * Enregistrer / partager un fichier.
 * - PWA : téléchargement classique (le fichier arrive dans « Téléchargements »).
 * - Android : feuille de partage native (Drive, Fichiers, e-mail…), le WebView ne gérant pas les téléchargements.
 */
export async function saveTextFile(name: string, content: string, mime = 'application/json'): Promise<'saved' | 'shared'> {
  if (isNative()) {
    await native.shareFile(name, content, mime);
    return 'shared';
  }
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}

/** Choisir un fichier texte (JSON). Renvoie null si annulé. */
export function pickTextFile(accept = 'application/json,.json'): Promise<{ name: string; content: string } | null> {
  if (isNative()) return native.pickFile();
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    let settled = false;
    const finish = (v: { name: string; content: string } | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(v);
    };
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return finish(null);
      try {
        finish({ name: f.name, content: await f.text() });
      } catch {
        finish(null);
      }
    };
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Partager un court texte (célébration). Renvoie le moyen utilisé. */
export async function shareText(title: string, text: string): Promise<'native' | 'web' | 'copied' | 'failed'> {
  if (isNative()) {
    await native.shareText(title, text);
    return 'native';
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'web';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'web';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
