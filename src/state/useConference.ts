import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Decimal from '../lib/decimal';
import { hashString, opKey, uid } from '../lib/text';
import { DEMO_BANK, DEMO_TOTVS } from '../lib/demo';
import { mergeBankResults, parseBankPages } from '../services/parseBank';
import { loadTotvsFile, parseTotvsRows, rowsFromText } from '../services/parseTotvs';
import { DEFAULT_SETTINGS, reconcile } from '../services/reconcile';
import {
  clearHistory,
  deleteSnapshot,
  loadChecks,
  loadHistory,
  loadSettings,
  patchSnapshotDone,
  saveChecks,
  saveSettings,
  upsertSnapshot,
  type Snapshot,
  type SnapshotOp,
} from '../services/storage';
import type { OperationData, ParseResult, ParseWarning, ReconciliationSummary, Settings } from '../types';

export interface TotvsSource {
  kind: 'file' | 'text' | 'snapshot';
  name: string;
  size?: number;
  status: 'reading' | 'ready' | 'error';
  rows?: unknown[][];
  encoding?: string;
  note?: string;
  ops?: OperationData[];
  error?: string;
}

export interface BankFile {
  id: string;
  kind: 'pdf' | 'text' | 'snapshot';
  name: string;
  size?: number;
  status: 'reading' | 'ready' | 'error';
  pages?: string[];
  ops?: OperationData[];
  error?: string;
}

export interface Toast {
  id: string;
  text: string;
  tone: 'ok' | 'warn';
}

const toSnapOps = (ops: OperationData[]): SnapshotOp[] => ops.map(o => ({ id: o.id, value: o.value.toString(), account: o.account, origin: o.origin }));
const fromSnapOps = (ops: SnapshotOp[]): OperationData[] => ops.map(o => ({ id: o.id, key: opKey(o.id), value: new Decimal(o.value), account: o.account, origin: o.origin }));

export function useConference() {
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [totvs, setTotvs] = useState<TotvsSource | null>(null);
  const [banks, setBanks] = useState<BankFile[]>([]);
  const [checks, setChecks] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [restoredFrom, setRestoredFrom] = useState<string | null>(null);

  // ---------- inicialização ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      const [s, h] = await Promise.all([loadSettings(), loadHistory()]);
      if (!alive) return;
      setSettingsState(s);
      setHistory(h);
      setSettingsLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = uid();
    setToasts(t => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 2600);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState(prev => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  // ---------- carregar dados ----------
  const loadTotvs = useCallback(async (file: File) => {
    setRestoredFrom(null);
    setTotvs({ kind: 'file', name: file.name, size: file.size, status: 'reading' });
    const loaded = await loadTotvsFile(file);
    setTotvs({
      kind: 'file',
      name: file.name,
      size: file.size,
      status: loaded.error ? 'error' : 'ready',
      rows: loaded.rows,
      encoding: loaded.encoding,
      note: loaded.note,
      error: loaded.error,
    });
  }, []);

  const loadTotvsText = useCallback((text: string) => {
    setRestoredFrom(null);
    if (!text.trim()) {
      setTotvs(null);
      return;
    }
    setTotvs({ kind: 'text', name: 'Texto colado', status: 'ready', rows: rowsFromText(text), encoding: 'texto' });
  }, []);

  const addBankFiles = useCallback(async (files: File[]) => {
    setRestoredFrom(null);
    const entries: BankFile[] = files.map(f => ({ id: uid(), kind: 'pdf', name: f.name, size: f.size, status: 'reading' }));
    // arquivo com mesmo nome substitui o anterior
    setBanks(prev => [...prev.filter(p => !(p.kind === 'pdf' && files.some(f => f.name === p.name))), ...entries]);
    const { extractPdfPages } = await import('../services/pdfText');
    await Promise.all(
      files.map(async (file, i) => {
        const id = entries[i].id;
        try {
          const pages = await extractPdfPages(file);
          setBanks(prev => prev.map(b => (b.id === id ? { ...b, status: 'ready', pages } : b)));
        } catch (err) {
          console.error(err);
          const msg = err instanceof Error && /password/i.test(err.message) ? 'PDF protegido por senha.' : 'Não consegui ler este PDF (arquivo corrompido?).';
          setBanks(prev => prev.map(b => (b.id === id ? { ...b, status: 'error', error: msg } : b)));
        }
      }),
    );
  }, []);

  const setBankText = useCallback((text: string) => {
    setRestoredFrom(null);
    setBanks(prev => {
      const rest = prev.filter(b => b.kind !== 'text');
      if (!text.trim()) return rest;
      return [...rest, { id: 'text', kind: 'text', name: 'Texto colado', status: 'ready', pages: [text] }];
    });
  }, []);

  const removeBank = useCallback((id: string) => setBanks(prev => prev.filter(b => b.id !== id)), []);
  const clearTotvs = useCallback(() => {
    setRestoredFrom(null);
    setTotvs(null);
  }, []);
  const clearBanks = useCallback(() => {
    setRestoredFrom(null);
    setBanks([]);
  }, []);
  const resetAll = useCallback(() => {
    setTotvs(null);
    setBanks([]);
    setRestoredFrom(null);
  }, []);

  const loadDemo = useCallback(() => {
    loadTotvsText(DEMO_TOTVS);
    setTotvs(t => (t ? { ...t, name: 'Exemplo (dados fictícios)' } : t));
    setBanks([{ id: 'text', kind: 'text', name: 'Exemplo (dados fictícios)', status: 'ready', pages: [DEMO_BANK] }]);
  }, [loadTotvsText]);

  // ---------- interpretação (reage às configurações sem reler arquivos) ----------
  const totvsResult: ParseResult | null = useMemo(() => {
    if (!totvs || totvs.status === 'reading') return null;
    if (totvs.error) return { operations: [], warnings: [], meta: { source: totvs.name }, error: totvs.error };
    if (totvs.ops) {
      return { operations: totvs.ops, warnings: [], meta: { source: totvs.name, accounts: Array.from(new Set(totvs.ops.map(o => o.account).filter((a): a is string => !!a))) } };
    }
    const res = parseTotvsRows(totvs.rows ?? [], totvs.name, { duplicatePolicy: settings.duplicatePolicy }, totvs.encoding);
    if (totvs.note) res.warnings.unshift({ severity: 'info', message: totvs.note });
    return res;
  }, [totvs, settings.duplicatePolicy]);

  const bankResults: Record<string, ParseResult> = useMemo(() => {
    const out: Record<string, ParseResult> = {};
    for (const b of banks) {
      if (b.status === 'reading') continue;
      if (b.status === 'error') out[b.id] = { operations: [], warnings: [], meta: { source: b.name }, error: b.error };
      else if (b.ops) out[b.id] = { operations: b.ops, warnings: [], meta: { source: b.name } };
      else out[b.id] = parseBankPages(b.pages ?? [], b.name, { minOpDigits: settings.minOpDigits, mode: settings.bankParseMode });
    }
    return out;
  }, [banks, settings.minOpDigits, settings.bankParseMode]);

  const merged = useMemo(() => {
    const ok = banks.map(b => bankResults[b.id]).filter((r): r is ParseResult => !!r && !r.error);
    return mergeBankResults(ok);
  }, [banks, bankResults]);

  const totvsOps = totvsResult && !totvsResult.error ? totvsResult.operations : null;
  const bankOps = merged.operations.length ? merged.operations : null;
  const reading = totvs?.status === 'reading' || banks.some(b => b.status === 'reading');

  const summary: ReconciliationSummary | null = useMemo(() => {
    if (!totvsOps || !bankOps) return null;
    return reconcile(totvsOps, bankOps, settings);
  }, [totvsOps, bankOps, settings]);

  /** Aviso de leitura agregado de todas as fontes. */
  const warnings = useMemo(() => {
    const list: { source: string; warning: ParseWarning }[] = [];
    if (totvsResult) totvsResult.warnings.forEach(w => list.push({ source: totvsResult.meta.source, warning: w }));
    for (const b of banks) bankResults[b.id]?.warnings.forEach(w => list.push({ source: b.name, warning: w }));
    merged.warnings.forEach(w => list.push({ source: 'Extratos', warning: w }));
    return list;
  }, [totvsResult, banks, bankResults, merged.warnings]);

  // ---------- identificação da conferência, checklist e histórico ----------
  const runId = useMemo(() => {
    if (!totvsOps || !bankOps) return null;
    const t = totvsOps.map(o => `${o.key}:${o.value.toFixed(2)}`).sort().join('|');
    const b = bankOps.map(o => `${o.key}:${o.value.toFixed(2)}`).sort().join('|');
    return hashString(`${t}#${b}`);
  }, [totvsOps, bankOps]);

  const checksRunRef = useRef<string | null>(null);
  useEffect(() => {
    if (!runId) {
      checksRunRef.current = null;
      setChecks(new Set());
      return;
    }
    let alive = true;
    checksRunRef.current = runId;
    void loadChecks(runId).then(list => {
      if (alive && checksRunRef.current === runId) setChecks(new Set(list));
    });
    return () => {
      alive = false;
    };
  }, [runId]);

  const toggleCheck = useCallback(
    (key: string) => {
      setChecks(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        if (checksRunRef.current) void saveChecks(checksRunRef.current, Array.from(next));
        return next;
      });
    },
    [],
  );

  const setAllChecks = useCallback(
    (keys: string[], value: boolean) => {
      setChecks(prev => {
        const next = new Set(prev);
        keys.forEach(k => (value ? next.add(k) : next.delete(k)));
        if (checksRunRef.current) void saveChecks(checksRunRef.current, Array.from(next));
        return next;
      });
    },
    [],
  );

  const doneCount = useMemo(() => (summary ? summary.rows.filter(r => r.needsAdjustment && checks.has(r.key)).length : 0), [summary, checks]);
  const doneRef = useRef(0);
  doneRef.current = doneCount;

  // Salva no histórico (com pequeno atraso para não gravar a cada clique).
  const snapshotPayload = useMemo(() => {
    if (!summary || !runId || !totvsOps || !bankOps || !totvs) return null;
    return {
      runId,
      totvsName: totvs.name,
      bankNames: banks.map(b => b.name),
      totvs: toSnapOps(totvsOps),
      bank: toSnapOps(bankOps),
      needsAdjustment: summary.needsAdjustment,
      adjustmentNet: summary.adjustmentNet.toFixed(2),
      operations: summary.rows.length,
    };
  }, [summary, runId, totvsOps, bankOps, totvs, banks]);

  useEffect(() => {
    if (!snapshotPayload || !settingsLoaded || restoredFrom === snapshotPayload.runId) return;
    const t = setTimeout(async () => {
      const now = new Date().toISOString();
      const next = await upsertSnapshot({
        id: snapshotPayload.runId,
        createdAt: now,
        updatedAt: now,
        totvsName: snapshotPayload.totvsName,
        bankNames: snapshotPayload.bankNames,
        totvs: snapshotPayload.totvs,
        bank: snapshotPayload.bank,
        stats: { operations: snapshotPayload.operations, needsAdjustment: snapshotPayload.needsAdjustment, adjustmentNet: snapshotPayload.adjustmentNet, done: doneRef.current },
      });
      setHistory(next);
    }, 1200);
    return () => clearTimeout(t);
  }, [snapshotPayload, settingsLoaded, restoredFrom]);

  // mantém o contador de "lançados" do histórico atualizado
  useEffect(() => {
    if (!runId) return;
    const t = setTimeout(async () => {
      await patchSnapshotDone(runId, doneCount);
      setHistory(prev => prev.map(s => (s.id === runId ? { ...s, stats: { ...s.stats, done: doneCount } } : s)));
    }, 900);
    return () => clearTimeout(t);
  }, [doneCount, runId]);

  const restoreSnapshot = useCallback(
    (snap: Snapshot) => {
      setTotvs({ kind: 'snapshot', name: snap.totvsName, status: 'ready', ops: fromSnapOps(snap.totvs) });
      setBanks([{ id: 'snap', kind: 'snapshot', name: snap.bankNames.join(', ') || 'Extratos do histórico', status: 'ready', ops: fromSnapOps(snap.bank) }]);
      setRestoredFrom(snap.id);
      toast('Conferência restaurada do histórico');
    },
    [toast],
  );

  const removeSnapshot = useCallback(async (id: string) => setHistory(await deleteSnapshot(id)), []);
  const wipeHistory = useCallback(async () => {
    await clearHistory();
    setHistory([]);
  }, []);

  return {
    settings,
    settingsLoaded,
    updateSettings,
    totvs,
    banks,
    totvsResult,
    bankResults,
    mergedBankOps: merged.operations,
    summary,
    warnings,
    reading,
    runId,
    checks,
    doneCount,
    toggleCheck,
    setAllChecks,
    history,
    restoredFrom,
    toasts,
    toast,
    loadTotvs,
    loadTotvsText,
    addBankFiles,
    setBankText,
    removeBank,
    clearTotvs,
    clearBanks,
    resetAll,
    loadDemo,
    restoreSnapshot,
    removeSnapshot,
    wipeHistory,
  };
}

export type Conference = ReturnType<typeof useConference>;
