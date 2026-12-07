import { isHHMM, isISODate } from '../core/dates';
import type { DataSet } from '../core/types';
import { DATA_STORES, type DataStore } from './db';

export const SCHEMA_VERSION = 1;

export interface ExportFile {
  app: 'tsnx';
  schemaVersion: number;
  exportedAt: string;
  data: Record<DataStore, unknown[]>;
}

export interface BackupRecord {
  id: string; // 'auto:AAAA-MM-JJ' ou 'pre-import:horodatage'
  kind: 'auto' | 'pre-import' | 'pre-restore';
  createdAt: string;
  summary: BackupSummary;
  file: ExportFile;
}

export interface BackupSummary {
  habits: number;
  habitLogs: number;
  sessions: number;
  books: number;
  todos: number;
}

export function datasetToRecord(ds: DataSet): Record<DataStore, unknown[]> {
  return {
    settings: ds.settings ? [ds.settings] : [],
    habits: ds.habits,
    habitLogs: ds.habitLogs,
    programs: ds.programs,
    sessions: ds.sessions,
    books: ds.books,
    readingLogs: ds.readingLogs,
    todos: ds.todos,
  };
}

export function buildExport(data: Record<DataStore, unknown[]>, now = new Date()): ExportFile {
  return { app: 'tsnx', schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}

export function summarize(data: Record<DataStore, unknown[]>): BackupSummary {
  const live = (arr: unknown[]) => arr.filter((r) => !(r as { deletedAt?: unknown }).deletedAt).length;
  return {
    habits: live(data.habits ?? []),
    habitLogs: live(data.habitLogs ?? []),
    sessions: live(data.sessions ?? []),
    books: live(data.books ?? []),
    todos: live(data.todos ?? []),
  };
}

export const exportFileName = (date: string) => `tsnx-sauvegarde-${date}.json`;

export interface ImportResult {
  ok: boolean;
  errors: string[];
  file?: ExportFile;
  summary?: BackupSummary;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/**
 * Validation stricte d'un fichier d'export avant tout remplacement des données.
 * On vérifie la structure et les champs clés de chaque enregistrement ; un fichier invalide
 * n'efface jamais rien.
 */
export function validateImport(raw: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ["Ce fichier n'est pas un JSON valide."] };
  }
  if (!isObj(json) || json.app !== 'tsnx' || !isObj(json.data)) {
    return { ok: false, errors: ["Ce fichier n'est pas une sauvegarde tsnx."] };
  }
  if (typeof json.schemaVersion !== 'number' || json.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, errors: ["Cette sauvegarde vient d'une version plus récente de tsnx. Mets l'application à jour."] };
  }
  const data = json.data as Record<string, unknown>;
  const errors: string[] = [];
  const out = {} as Record<DataStore, unknown[]>;

  for (const s of DATA_STORES) {
    const arr = data[s] ?? [];
    if (!Array.isArray(arr)) {
      errors.push(`Section « ${s} » invalide.`);
      continue;
    }
    arr.forEach((r, i) => {
      const where = `${s}[${i}]`;
      if (!isObj(r) || !isStr(r.id) || !r.id) return errors.push(`${where} : identifiant manquant.`);
      switch (s) {
        case 'settings':
          if (!isISODate(r.startDate)) errors.push(`${where} : date de début invalide.`);
          break;
        case 'habits':
          if (!isStr(r.name) || !Array.isArray(r.versions) || !Array.isArray(r.periods) || !r.versions.length || !r.periods.length)
            errors.push(`${where} : habitude incomplète.`);
          break;
        case 'habitLogs':
          if (!isStr(r.habitId) || !isISODate(r.date)) errors.push(`${where} : saisie invalide.`);
          break;
        case 'programs':
          if (!isStr(r.name) || !Array.isArray(r.groups)) errors.push(`${where} : programme invalide.`);
          break;
        case 'sessions':
          if (!isISODate(r.date) || !Array.isArray(r.groups) || !Array.isArray(r.done)) errors.push(`${where} : séance invalide.`);
          break;
        case 'books':
          if (!isStr(r.title) || typeof r.totalPages !== 'number' || typeof r.currentPage !== 'number')
            errors.push(`${where} : livre invalide.`);
          break;
        case 'readingLogs':
          if (!isStr(r.bookId) || !isISODate(r.date) || typeof r.page !== 'number') errors.push(`${where} : journal de lecture invalide.`);
          break;
        case 'todos':
          if (!isStr(r.title) || !(r.date === null || isISODate(r.date)) || !(r.time === null || isHHMM(r.time)))
            errors.push(`${where} : to-do invalide.`);
          break;
      }
      return undefined;
    });
    out[s] = arr;
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  const file: ExportFile = {
    app: 'tsnx',
    schemaVersion: json.schemaVersion,
    exportedAt: isStr(json.exportedAt) ? json.exportedAt : new Date().toISOString(),
    data: out,
  };
  return { ok: true, errors: [], file, summary: summarize(out) };
}
