import { get, set, del, keys } from 'idb-keyval';
import type { Settings } from '../types';
import { DEFAULT_SETTINGS } from './reconcile';

/** Persistência local (IndexedDB). Se o navegador bloquear, o app segue funcionando só em memória. */
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

const SETTINGS_KEY = 'ca:settings';
const HISTORY_KEY = 'ca:history';
const checksKey = (runId: string) => `ca:checks:${runId}`;
export const HISTORY_LIMIT = 20;

export const loadSettings = (): Promise<Settings> =>
  safe(async () => ({ ...DEFAULT_SETTINGS, ...((await get<Partial<Settings>>(SETTINGS_KEY)) ?? {}) }), DEFAULT_SETTINGS);
export const saveSettings = (s: Settings) => safe(() => set(SETTINGS_KEY, s), undefined);

export interface SnapshotOp {
  id: string;
  value: string;
  account?: string;
  origin?: string;
}

export interface Snapshot {
  id: string;
  createdAt: string;
  updatedAt: string;
  totvsName: string;
  bankNames: string[];
  totvs: SnapshotOp[];
  bank: SnapshotOp[];
  /** Resumo para a lista do histórico. */
  stats: { operations: number; needsAdjustment: number; adjustmentNet: string; done: number };
}

export const loadHistory = (): Promise<Snapshot[]> => safe(async () => (await get<Snapshot[]>(HISTORY_KEY)) ?? [], []);

export async function upsertSnapshot(snap: Snapshot): Promise<Snapshot[]> {
  const list = await loadHistory();
  const existing = list.find(s => s.id === snap.id);
  const merged: Snapshot = existing ? { ...snap, createdAt: existing.createdAt } : snap;
  const next = [merged, ...list.filter(s => s.id !== snap.id)].slice(0, HISTORY_LIMIT);
  await safe(() => set(HISTORY_KEY, next), undefined);
  return next;
}

export async function deleteSnapshot(id: string): Promise<Snapshot[]> {
  const next = (await loadHistory()).filter(s => s.id !== id);
  await safe(() => set(HISTORY_KEY, next), undefined);
  await safe(() => del(checksKey(id)), undefined);
  return next;
}

export async function clearHistory(): Promise<void> {
  const all = await safe(() => keys(), [] as IDBValidKey[]);
  await Promise.all(all.filter(k => typeof k === 'string' && (k === HISTORY_KEY || k.startsWith('ca:checks:'))).map(k => safe(() => del(k), undefined)));
}

export const loadChecks = (runId: string): Promise<string[]> => safe(async () => (await get<string[]>(checksKey(runId))) ?? [], []);
export const saveChecks = (runId: string, list: string[]) => safe(() => set(checksKey(runId), list), undefined);

/** Atualiza só o contador de ajustes já lançados de uma conferência salva. */
export async function patchSnapshotDone(id: string, done: number): Promise<void> {
  const list = await loadHistory();
  const idx = list.findIndex(s => s.id === id);
  if (idx === -1 || list[idx].stats.done === done) return;
  list[idx] = { ...list[idx], stats: { ...list[idx].stats, done } };
  await safe(() => set(HISTORY_KEY, list), undefined);
}
