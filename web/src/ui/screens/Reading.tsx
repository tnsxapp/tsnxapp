import { useState } from 'preact/hooks';
import { BookOpen, Pencil, Plus } from 'lucide-preact';
import { diffDays, formatShort, formatShortYear } from '../../core/dates';
import { bookProgress, estimateFinish, pagesByDay, readingStats } from '../../core/reading';
import { weeklySum } from '../../core/stats';
import type { Book, BookStatus } from '../../core/types';
import { PALETTE, READING, suggestColor } from '../../core/colors';
import { addBook, books, deleteBook, liveBooks, liveReadingLogs, setBookPage, setBookStatus, today, updateBook } from '../../data/store';
import { closeSheet, openSheet } from '../router';
import { cv } from '../theme';
import { Sheet } from '../components/Sheet';
import { Bar, Empty, Field, PageHead, Segmented, Stat } from '../components/basics';
import { ColorPicker } from '../components/Pickers';
import { BarChart } from '../components/Charts';
import { toast } from '../toast';

const STATUS_LABEL: Record<BookStatus, string> = { toread: 'À lire', reading: 'En cours', done: 'Terminé' };

// ——— Mise à jour de la page ———

export function openPageSheet(id: string) {
  openSheet(() => <PageSheet id={id} />);
}

function PageSheet({ id }: { id: string }) {
  const b = books.value.find((x) => x.id === id);
  const [page, setPage] = useState(b ? b.currentPage : 0);
  if (!b) return <Sheet title="Livre introuvable">{null}</Sheet>;
  const clamp = (n: number) => Math.max(0, Math.min(b.totalPages, Math.round(n) || 0));
  const save = (p = page) => {
    setBookPage(b.id, p);
    closeSheet();
  };
  const delta = page - b.currentPage;
  return (
    <Sheet
      title={<span class="ellipsis">{b.title}</span>}
      foot={
        <>
          <button type="button" class="btn" onClick={() => save(b.totalPages)}>
            Terminé
          </button>
          <button type="button" class="btn btn--primary grow" onClick={() => save()} disabled={page === b.currentPage}>
            Enregistrer la page {page}
          </button>
        </>
      }
    >
      <div class="form" style={cv(b.color)}>
        <div class="stepper">
          <button type="button" class="icon-btn icon-btn--plain" aria-label="Page précédente" onClick={() => setPage(clamp(page - 1))}>
            −
          </button>
          <input
            class="input input--big grow"
            inputMode="numeric"
            value={page}
            aria-label="Page actuelle"
            onInput={(e) => setPage(clamp(parseInt((e.target as HTMLInputElement).value)))}
            onFocus={(e) => (e.target as HTMLInputElement).select()}
          />
          <button type="button" class="icon-btn icon-btn--plain" aria-label="Page suivante" onClick={() => setPage(clamp(page + 1))}>
            +
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={b.totalPages}
          value={page}
          onInput={(e) => setPage(clamp(+(e.target as HTMLInputElement).value))}
          aria-label="Page"
        />
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <span class="muted small">
            {Math.round((page / b.totalPages) * 100)} % · sur {b.totalPages} pages
          </span>
          <span class="small" style={{ fontWeight: 700, color: delta > 0 ? 'var(--success)' : 'var(--text-2)' }}>
            {delta > 0 ? `+${delta} pages` : delta < 0 ? `${delta} pages` : ''}
          </span>
        </div>
        <div class="chips">
          {[5, 10, 20, 50].map((n) => (
            <button type="button" key={n} class="chip" onClick={() => setPage(clamp(page + n))}>
              +{n}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

// ——— Ajout / modification ———

export function openBookEditor(book?: Book) {
  openSheet(() => <BookEditor book={book} />);
}

function BookEditor({ book }: { book?: Book }) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [total, setTotal] = useState(book ? String(book.totalPages) : '');
  const [current, setCurrent] = useState(book ? String(book.currentPage) : '0');
  const [status, setStatus] = useState<BookStatus>(book?.status ?? 'toread');
  const [notes, setNotes] = useState(book?.notes ?? '');
  const [color, setColor] = useState(book?.color ?? (liveBooks.value.length ? suggestColor(liveBooks.value.map((b) => b.color)) : READING));
  const [start, setStart] = useState(book?.startDate ?? '');
  const [end, setEnd] = useState(book?.endDate ?? '');
  const totalN = parseInt(total);
  const valid = title.trim() && totalN > 0;

  const submit = () => {
    if (!valid) return;
    if (book) {
      updateBook(book.id, {
        title: title.trim() || book.title,
        author: author.trim(),
        totalPages: totalN,
        notes,
        color,
        startDate: start || null,
        endDate: end || null,
      });
      if (parseInt(current) !== book.currentPage) setBookPage(book.id, parseInt(current) || 0);
      if (status !== book.status && status !== books.value.find((x) => x.id === book.id)?.status) setBookStatus(book.id, status);
      toast('Livre mis à jour', { tone: 'success' });
    } else {
      addBook({ title, author, totalPages: totalN, currentPage: parseInt(current) || 0, status, notes, color });
      toast(`« ${title.trim()} » ajouté`, { tone: 'success' });
    }
    closeSheet();
  };

  return (
    <Sheet
      title={book ? 'Modifier le livre' : 'Ajouter un livre'}
      foot={
        <>
          {book && (
            <button
              type="button"
              class="btn btn--danger"
              onClick={() => {
                closeSheet();
                deleteBook(book.id);
              }}
            >
              Supprimer
            </button>
          )}
          <button type="button" class="btn btn--primary grow" disabled={!valid} onClick={submit}>
            {book ? 'Enregistrer' : 'Ajouter'}
          </button>
        </>
      }
    >
      <div class="form">
        <Field label="Titre">
          <input
            class="input"
            value={title}
            maxLength={120}
            placeholder="Titre du livre"
            onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            autoFocus={!book}
          />
        </Field>
        <Field label="Auteur">
          <input
            class="input"
            value={author}
            maxLength={80}
            placeholder="Auteur"
            onInput={(e) => setAuthor((e.target as HTMLInputElement).value)}
          />
        </Field>
        <div class="grid-2">
          <Field label="Pages au total">
            <input
              class="input"
              inputMode="numeric"
              value={total}
              placeholder="320"
              onInput={(e) => setTotal((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
            />
          </Field>
          <Field label="Page actuelle">
            <input
              class="input"
              inputMode="numeric"
              value={current}
              onInput={(e) => setCurrent((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
            />
          </Field>
        </div>
        <div class="field">
          <span class="field-label">Statut</span>
          <Segmented
            label="Statut"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'toread', label: 'À lire' },
              { value: 'reading', label: 'En cours' },
              { value: 'done', label: 'Terminé' },
            ]}
          />
          <div class="hint">La progression est calculée à partir de la page actuelle ; le statut suit automatiquement ta lecture.</div>
        </div>
        {book && (
          <div class="grid-2">
            <Field label="Début de lecture">
              <input class="input" type="date" value={start} onInput={(e) => setStart((e.target as HTMLInputElement).value)} />
            </Field>
            <Field label="Fin de lecture">
              <input
                class="input"
                type="date"
                value={end}
                min={start || undefined}
                onInput={(e) => setEnd((e.target as HTMLInputElement).value)}
              />
            </Field>
          </div>
        )}
        <Field label="Notes personnelles">
          <textarea
            class="textarea"
            value={notes}
            maxLength={4000}
            placeholder="Idées, citations, impressions…"
            onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)}
          />
        </Field>
        <div class="field">
          <span class="field-label">Couleur</span>
          <ColorPicker value={color} onChange={(c) => setColor(c ?? PALETTE[8].hex)} />
        </div>
      </div>
    </Sheet>
  );
}

// ——— Écran ———

function ReadingCard({ b, avg }: { b: Book; avg: number }) {
  const t = today.value;
  const p = bookProgress(b);
  const eta = estimateFinish(b, avg, t);
  return (
    <div class="book-card" style={cv(b.color)}>
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div class="grow">
          <div class="book-card__title">{b.title}</div>
          {b.author && (
            <div class="muted small" style={{ marginTop: 2 }}>
              {b.author}
            </div>
          )}
        </div>
        <button type="button" class="icon-btn icon-btn--plain" aria-label="Modifier le livre" onClick={() => openBookEditor(b)}>
          <Pencil size={17} strokeWidth={2.4} />
        </button>
      </div>
      <Bar value={p} />
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 750 }}>
          {b.currentPage} / {b.totalPages}
          <span class="muted" style={{ fontWeight: 600 }}>
            {' '}
            · {Math.round(p * 100)} %
          </span>
        </span>
        <span class="muted small">
          {eta ? `Fin estimée ${formatShort(eta)}` : b.startDate ? `Depuis le ${formatShort(b.startDate)}` : ''}
        </span>
      </div>
      <div class="row">
        <button
          type="button"
          class="btn grow"
          style={{ background: 'var(--c-tint-strong)' }}
          onClick={() => setBookPage(b.id, b.currentPage + 10)}
        >
          +10 pages
        </button>
        <button type="button" class="btn btn--inverse grow" onClick={() => openPageSheet(b.id)}>
          Page…
        </button>
      </div>
    </div>
  );
}

export function ReadingScreen() {
  const t = today.value;
  const list = liveBooks.value;
  const stats = readingStats(list, liveReadingLogs.value, t);
  const [tab, setTab] = useState<BookStatus>(stats.reading || !stats.toRead ? 'reading' : 'toread');
  const shown = list
    .filter((b) => b.status === tab)
    .sort((a, b) => (tab === 'done' ? (b.endDate ?? '').localeCompare(a.endDate ?? '') : a.order - b.order));
  const weeks = weeklySum(pagesByDay(list, liveReadingLogs.value), t, 8).map((w) => ({
    key: w.week,
    label: formatShort(w.week).replace('.', ''),
    value: w.value,
    title: `Semaine du ${formatShort(w.week)}`,
  }));

  return (
    <main class="page">
      <PageHead title="Lecture">
        <button type="button" class="pill-btn" onClick={() => openBookEditor()}>
          Ajouter
          <span class="pill-btn__icon">
            <Plus size={18} strokeWidth={2.8} />
          </span>
        </button>
      </PageHead>

      <div class="stat-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginBottom: 16 }}>
        <Stat label="Cette semaine" value={stats.pagesThisWeek} unit="p." />
        <Stat label="En cours" value={stats.reading} />
        <Stat label={`Lus en ${t.slice(0, 4)}`} value={stats.doneThisYear} />
      </div>

      <Segmented
        label="Statut"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'reading', label: `En cours · ${stats.reading}` },
          { value: 'toread', label: `À lire · ${stats.toRead}` },
          { value: 'done', label: `Terminés · ${stats.done}` },
        ]}
      />

      <div class="stack" style={{ marginTop: 14 }}>
        {shown.length === 0 && (
          <div class="card">
            <Empty
              icon={<BookOpen size={28} />}
              title={tab === 'reading' ? 'Aucune lecture en cours' : tab === 'toread' ? 'Ta liste est vide' : 'Aucun livre terminé'}
              text={tab === 'toread' ? 'Ajoute les livres que tu veux lire ensuite.' : undefined}
            >
              {tab !== 'done' && (
                <button type="button" class="btn btn--primary" onClick={() => openBookEditor()}>
                  <Plus size={18} /> Ajouter un livre
                </button>
              )}
            </Empty>
          </div>
        )}
        {tab === 'reading' && shown.map((b) => <ReadingCard key={b.id} b={b} avg={stats.avgPerDay30} />)}
        {tab !== 'reading' && shown.length > 0 && (
          <div class="list">
            {shown.map((b) => (
              <div class="list-item" key={b.id} style={cv(b.color)}>
                <span class="book-cover">{b.totalPages}</span>
                <button type="button" class="grow" style={{ textAlign: 'left', minWidth: 0 }} onClick={() => openBookEditor(b)}>
                  <div class="list-item__title ellipsis">{b.title}</div>
                  <div class="list-item__sub ellipsis">
                    {b.author ? `${b.author} · ` : ''}
                    {tab === 'done' && b.endDate
                      ? `Terminé le ${formatShortYear(b.endDate)}${b.startDate ? ` · ${Math.max(1, diffDays(b.startDate, b.endDate) + 1)} j` : ''}`
                      : `${b.totalPages} pages`}
                  </div>
                </button>
                {tab === 'toread' && (
                  <button type="button" class="btn btn--sm btn--inverse" onClick={() => setBookStatus(b.id, 'reading')}>
                    Commencer
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <section class="section">
        <div class="section-head">
          <h2>Pages lues</h2>
          <span class="faint small">8 semaines</span>
        </div>
        <div class="card">
          <BarChart data={weeks} color="var(--reading)" unit=" pages" emptyText="Aucune page enregistrée" />
        </div>
      </section>
    </main>
  );
}

export { STATUS_LABEL };
