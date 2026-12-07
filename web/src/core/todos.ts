import type { ISODate, Todo } from './types';

export interface TodoBuckets {
  overdue: Todo[];
  today: Todo[];
  upcoming: Todo[];
  later: Todo[];
  doneToday: Todo[];
  done: Todo[];
}

const byTime = (a: Todo, b: Todo) =>
  (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.order - b.order || a.createdAt.localeCompare(b.createdAt);
const byDateTime = (a: Todo, b: Todo) => (a.date ?? '').localeCompare(b.date ?? '') || byTime(a, b);

/**
 * Répartition des to-do : une to-do non faite d'un jour passé passe « En retard »,
 * elle n'est jamais effacée automatiquement.
 */
export function bucketTodos(todos: Todo[], today: ISODate): TodoBuckets {
  const live = todos.filter((t) => !t.deletedAt);
  const open = live.filter((t) => !t.done);
  const done = live.filter((t) => t.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  return {
    overdue: open.filter((t) => t.date && t.date < today).sort(byDateTime),
    today: open.filter((t) => t.date === today).sort(byTime),
    upcoming: open.filter((t) => t.date && t.date > today).sort(byDateTime),
    later: open.filter((t) => !t.date).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)),
    doneToday: done.filter((t) => t.doneAt && t.date === today),
    done,
  };
}
