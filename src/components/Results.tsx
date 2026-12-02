import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Check, CheckCircle2, ChevronDown, ChevronsUpDown, ClipboardList, Copy, Download, FileSpreadsheet, FileText, Search, Table2 } from 'lucide-react';
import type { Conference } from '../state/useConference';
import type { ReconciliationRow, RowStatus } from '../types';
import { formatAdjustment, formatBRL, toPlainBR } from '../lib/money';
import { cn, copyText } from '../lib/utils';
import { adjustmentsTsv, exportCsv, exportPdf, exportXlsx, type ExportContext } from '../services/exporters';
import { instruction, NO_ACCOUNT, STATUS_LABEL } from '../services/reconcile';
import { Button, Card, Pill } from './ui';
import Decimal from '../lib/decimal';

type Filter = 'adjust' | 'all' | RowStatus;
type SortKey = 'op' | 'account' | 'bank' | 'totvs' | 'adj' | 'status';

const STATUS_DOT: Record<RowStatus, string> = {
  ok: 'bg-emerald-500',
  divergent: 'bg-rose-500',
  missing_totvs: 'bg-amber-500',
  ignored: 'bg-slate-400',
  btg: 'bg-sky-500',
};
const STATUS_ORDER: Record<RowStatus, number> = { divergent: 0, missing_totvs: 1, ok: 2, btg: 3, ignored: 4 };
const PAGE = 150;

function useExportContext(conf: Conference): ExportContext | null {
  const { summary, settings, totvs, banks, checks, warnings } = conf;
  return useMemo(
    () => (summary && totvs ? { summary, settings, totvsName: totvs.name, bankNames: banks.map(b => b.name), checks, warnings, generatedAt: new Date() } : null),
    [summary, settings, totvs, banks, checks, warnings],
  );
}

function ExportMenu({ conf }: { conf: Conference }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const ctx = useExportContext(conf);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!ctx) return null;
  const run = async (fn: () => void | Promise<void>, ok: string) => {
    setOpen(false);
    setBusy(true);
    try {
      await fn();
      conf.toast(ok);
    } catch (e) {
      console.error(e);
      conf.toast('Não foi possível gerar o arquivo', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const item = 'flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-navy-800 hover:bg-navy-50';
  return (
    <div className="relative" ref={ref}>
      <Button variant="navy" onClick={() => setOpen(o => !o)} disabled={busy} aria-haspopup="menu" aria-expanded={open}>
        <Download className="h-4 w-4" /> {busy ? 'Gerando…' : 'Exportar'} <ChevronDown className="h-3.5 w-3.5 opacity-70" />
      </Button>
      {open && (
        <div role="menu" className="fade-up absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-xl border border-navy-100 bg-white py-1 shadow-xl">
          <button role="menuitem" className={item} onClick={() => run(() => exportXlsx(ctx), 'Excel gerado')}>
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> <span><b className="font-semibold">Excel (.xlsx)</b><br /><span className="text-xs text-navy-500">Resumo, ajustes, todas e por conta</span></span>
          </button>
          <button role="menuitem" className={item} onClick={() => run(() => exportPdf(ctx), 'PDF gerado')}>
            <FileText className="h-4 w-4 text-rose-600" /> <span><b className="font-semibold">Relatório PDF</b><br /><span className="text-xs text-navy-500">Pronto para anexar ao fechamento</span></span>
          </button>
          <button role="menuitem" className={item} onClick={() => run(() => exportCsv(ctx), 'CSV gerado')}>
            <Table2 className="h-4 w-4 text-navy-500" /> <span><b className="font-semibold">CSV (;)</b><br /><span className="text-xs text-navy-500">Abre direto no Excel brasileiro</span></span>
          </button>
          <div className="my-1 border-t border-navy-100" />
          <button
            role="menuitem"
            className={item}
            onClick={async () => {
              setOpen(false);
              conf.toast((await copyText(adjustmentsTsv(ctx))) ? 'Lista de ajustes copiada' : 'Não consegui copiar', 'ok');
            }}
          >
            <ClipboardList className="h-4 w-4 text-gold-600" /> <span><b className="font-semibold">Copiar lista de ajustes</b><br /><span className="text-xs text-navy-500">Para colar em e-mail ou planilha</span></span>
          </button>
        </div>
      )}
    </div>
  );
}

function Hero({ conf }: { conf: Conference }) {
  const s = conf.summary!;
  const total = s.needsAdjustment;
  const pct = total ? Math.round((conf.doneCount / total) * 100) : 100;
  const net = s.adjustmentNet;
  const clean = total === 0;

  return (
    <section className="fade-up relative overflow-hidden rounded-2xl bg-navy-900 p-6 text-white shadow-lg sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold-400/10" />
      <div className="pointer-events-none absolute -bottom-24 right-24 h-48 w-48 rounded-full bg-navy-700/40" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">{clean ? 'Resultado da conferência' : 'Ajuste líquido a lançar no TOTVS'}</p>
          {clean ? (
            <p className="mt-2 flex items-center gap-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              <CheckCircle2 className="h-9 w-9 text-emerald-400" /> Tudo conciliado
            </p>
          ) : (
            <p className="num mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">{net.isZero() ? formatBRL(0) : formatAdjustment(net)}</p>
          )}
          <p className="mt-2 max-w-xl text-sm text-navy-200">
            {clean
              ? 'Todas as operações do extrato batem com o TOTVS dentro da tolerância configurada.'
              : 'O extrato do banco é a fonte da verdade: ajuste = saldo do extrato − saldo do TOTVS. O valor líquido soma o que falta incluir e as diferenças a somar ou subtrair.'}
          </p>
        </div>

        {!clean && (
          <div className="grid w-full max-w-md grid-cols-2 gap-3 lg:w-auto lg:min-w-[22rem]">
            <div className="rounded-xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-300"><ArrowUpRight className="h-3.5 w-3.5" /> A somar / incluir</p>
              <p className="num mt-0.5 text-lg font-bold">{formatBRL(s.adjustmentPositive)}</p>
            </div>
            <div className="rounded-xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-rose-300"><ArrowDownRight className="h-3.5 w-3.5" /> A subtrair</p>
              <p className="num mt-0.5 text-lg font-bold">{formatBRL(s.adjustmentNegative.abs())}</p>
            </div>
            <div className="col-span-2 rounded-xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-navy-100">Ajustes lançados no TOTVS</span>
                <span className="num font-bold text-gold-300">{conf.doneCount} de {total}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso dos ajustes lançados">
                <div className="h-full rounded-full bg-gold-400 transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function AccountBreakdown({ conf, account, onPick }: { conf: Conference; account: string; onPick: (a: string) => void }) {
  const s = conf.summary!;
  const [open, setOpen] = useState(true);
  if (s.byAccount.length < 2) return null;
  return (
    <Card>
      <button type="button" onClick={() => setOpen(o => !o)} className="flex w-full cursor-pointer items-center justify-between px-5 py-3 text-left" aria-expanded={open}>
        <span className="text-sm font-bold text-navy-900">Por conta (C/C Padrão) <span className="font-normal text-navy-400">· clique para filtrar</span></span>
        <ChevronDown className={cn('h-4 w-4 text-navy-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="overflow-x-auto border-t border-navy-100">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-navy-400">
              <tr>
                <th className="px-5 py-2 text-left font-semibold">Conta</th>
                <th className="px-3 py-2 text-right font-semibold">Operações</th>
                <th className="px-3 py-2 text-right font-semibold">Extrato</th>
                <th className="px-3 py-2 text-right font-semibold">TOTVS</th>
                <th className="px-5 py-2 text-right font-semibold">Ajuste líquido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {s.byAccount.map(a => (
                <tr key={a.account} onClick={() => onPick(account === a.account ? 'all' : a.account)} className={cn('cursor-pointer transition-colors hover:bg-gold-50/60', account === a.account && 'bg-gold-50')}>
                  <td className="px-5 py-2 font-semibold text-navy-800">{a.account}</td>
                  <td className="num px-3 py-2 text-right text-navy-600">{a.operations}</td>
                  <td className="num px-3 py-2 text-right">{formatBRL(a.bankTotal)}</td>
                  <td className="num px-3 py-2 text-right">{formatBRL(a.totvsTotal)}</td>
                  <td className={cn('num px-5 py-2 text-right font-bold', a.adjustment.greaterThan(0) && 'text-emerald-700', a.adjustment.lessThan(0) && 'text-rose-700', a.adjustment.isZero() && 'text-navy-300')}>
                    {a.pending ? formatAdjustment(a.adjustment) : '—'}
                    {a.pending > 0 && <span className="ml-1.5 text-[11px] font-medium text-navy-400">({a.pending})</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function CopyBtn({ text, label, onCopied, small }: { text: string; label: string; onCopied: (ok: boolean) => void; small?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async e => {
        e.stopPropagation();
        const ok = await copyText(text);
        onCopied(ok);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className={cn('inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md text-navy-400 transition-colors hover:bg-navy-100 hover:text-navy-800', small ? 'h-6 w-6' : 'h-7 w-7', done && 'text-emerald-600')}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function StatusBadge({ r }: { r: ReconciliationRow }) {
  const text = instruction(r);
  switch (r.status) {
    case 'ok':
      return <Pill tone="ok">{text}</Pill>;
    case 'divergent':
      return <Pill tone={r.difference.greaterThan(0) ? 'ok' : 'bad'}>{text}</Pill>;
    case 'missing_totvs':
      return <Pill tone="warn">{text}</Pill>;
    case 'ignored':
      return <Pill>{text}</Pill>;
    case 'btg':
      return r.suspect ? (
        <Pill tone="warn">
          <AlertTriangle className="h-3 w-3" /> {text}
        </Pill>
      ) : (
        <Pill tone="info">{text}</Pill>
      );
  }
}

export function Results({ conf }: { conf: Conference }) {
  const s = conf.summary!;
  const [filter, setFilter] = useState<Filter>(s.needsAdjustment ? 'adjust' : 'all');
  const [account, setAccount] = useState('all');
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'adj', dir: -1 });
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => setLimit(PAGE), [filter, account, query, hideDone, sort]);
  useEffect(() => {
    if (account !== 'all' && !s.byAccount.some(a => a.account === account)) setAccount('all');
  }, [s, account]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = s.rows.filter(r => {
      if (filter === 'adjust' && !r.needsAdjustment) return false;
      if (filter !== 'adjust' && filter !== 'all' && r.status !== filter) return false;
      if (account !== 'all' && (r.account || NO_ACCOUNT) !== account) return false;
      if (hideDone && r.needsAdjustment && conf.checks.has(r.key)) return false;
      if (q && !`${r.operationId} ${r.account ?? ''} ${r.origin ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const cmpNum = (a: Decimal | null, b: Decimal | null) => (a ?? new Decimal(0)).comparedTo(b ?? new Decimal(0));
    list = [...list].sort((a, b) => {
      let c = 0;
      switch (sort.key) {
        case 'op':
          c = a.operationId.localeCompare(b.operationId, 'pt-BR', { numeric: true });
          break;
        case 'account':
          c = (a.account ?? '').localeCompare(b.account ?? '', 'pt-BR');
          break;
        case 'bank':
          c = cmpNum(a.bankValue, b.bankValue);
          break;
        case 'totvs':
          c = cmpNum(a.totvsValue, b.totvsValue);
          break;
        case 'adj':
          c = a.difference.abs().comparedTo(b.difference.abs());
          break;
        case 'status':
          c = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
          break;
      }
      return c * sort.dir || a.operationId.localeCompare(b.operationId, 'pt-BR', { numeric: true });
    });
    return list;
  }, [s, filter, account, query, hideDone, sort, conf.checks]);

  const visible = rows.slice(0, limit);
  const totals = useMemo(() => {
    let bank = new Decimal(0);
    let totvs = new Decimal(0);
    let adj = new Decimal(0);
    for (const r of rows) {
      if (r.bankValue) bank = bank.plus(r.bankValue);
      if (r.totvsValue) totvs = totvs.plus(r.totvsValue);
      if (r.needsAdjustment) adj = adj.plus(r.difference);
    }
    return { bank, totvs, adj };
  }, [rows]);

  const tabs: { id: Filter; label: string; n: number; dot?: string }[] = [
    { id: 'adjust', label: 'Ajustes a fazer', n: s.needsAdjustment, dot: 'bg-gold-500' },
    { id: 'all', label: 'Todas', n: s.rows.length },
    { id: 'ok', label: STATUS_LABEL.ok + 's', n: s.counts.ok, dot: STATUS_DOT.ok },
    { id: 'divergent', label: 'Divergentes', n: s.counts.divergent, dot: STATUS_DOT.divergent },
    { id: 'missing_totvs', label: STATUS_LABEL.missing_totvs, n: s.counts.missing_totvs, dot: STATUS_DOT.missing_totvs },
    { id: 'ignored', label: 'Desconsideradas', n: s.counts.ignored, dot: STATUS_DOT.ignored },
    { id: 'btg', label: 'BTG', n: s.counts.btg, dot: STATUS_DOT.btg },
  ];

  const toggleSort = (key: SortKey) => setSort(p => (p.key === key ? { key, dir: (p.dir * -1) as 1 | -1 } : { key, dir: key === 'adj' || key === 'bank' || key === 'totvs' ? -1 : 1 }));
  const Th = ({ k, children, right }: { k: SortKey; children: string; right?: boolean }) => (
    <th className={cn('px-4 py-3 font-semibold', right ? 'text-right' : 'text-left')} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => toggleSort(k)} className={cn('inline-flex cursor-pointer items-center gap-1 uppercase tracking-wide hover:text-white', right && 'flex-row-reverse', sort.key === k && 'text-gold-300')}>
        {children} <ChevronsUpDown className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );

  const pendingKeys = rows.filter(r => r.needsAdjustment && !conf.checks.has(r.key)).map(r => r.key);
  const adjustRows = rows.filter(r => r.needsAdjustment);

  return (
    <div className="space-y-5">
      <Hero conf={conf} />
      <AccountBreakdown conf={conf} account={account} onPick={setAccount} />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-navy-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Filtro por situação" className="flex flex-wrap gap-1 rounded-xl bg-navy-50 p-1">
              {tabs
                .filter(t => t.id === 'adjust' || t.id === 'all' || t.n > 0)
                .map(t => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={filter === t.id}
                    onClick={() => setFilter(t.id)}
                    className={cn('flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors', filter === t.id ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-900')}
                  >
                    {t.dot && <span className={cn('h-2 w-2 rounded-full', t.dot)} />}
                    {t.label} <span className="num text-navy-400">{t.n}</span>
                  </button>
                ))}
            </div>
            <ExportMenu conf={conf} />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-[14rem] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar operação, conta ou origem…" className="h-9 w-full rounded-lg border border-navy-200 bg-white pl-9 pr-3 text-sm placeholder:text-navy-300 focus:border-gold-400" />
            </label>
            {s.byAccount.length > 1 && (
              <select value={account} onChange={e => setAccount(e.target.value)} aria-label="Filtrar por conta" className="h-9 cursor-pointer rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-800 focus:border-gold-400">
                <option value="all">Todas as contas</option>
                {s.byAccount.map(a => (
                  <option key={a.account} value={a.account}>
                    {a.account}
                  </option>
                ))}
              </select>
            )}
            {s.needsAdjustment > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-navy-700">
                <input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} className="h-4 w-4 cursor-pointer accent-gold-500" />
                Ocultar já lançados
              </label>
            )}
            {adjustRows.length > 0 && (
              <div className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" disabled={!pendingKeys.length} onClick={() => conf.setAllChecks(pendingKeys, true)}>
                  Marcar todos como lançados
                </Button>
                {conf.doneCount > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => conf.setAllChecks(adjustRows.map(r => r.key), false)}>
                    Limpar marcas
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table data-testid="results-table" className="w-full min-w-[56rem] text-sm">
            <thead className="bg-navy-900 text-[11px] text-navy-200">
              <tr>
                <th className="w-12 px-4 py-3 text-left font-semibold" title="Marque quando o ajuste for lançado no TOTVS">
                  <span className="sr-only">Lançado</span>
                  <Check className="h-3.5 w-3.5" />
                </th>
                <Th k="op">Operação</Th>
                <Th k="account">C/C Padrão</Th>
                <Th k="bank" right>Extrato</Th>
                <Th k="totvs" right>TOTVS</Th>
                <Th k="adj" right>Ajuste no TOTVS</Th>
                <Th k="status">Instrução</Th>
                <th className="px-4 py-3 text-left font-semibold uppercase tracking-wide">Origem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {visible.map(r => {
                const done = r.needsAdjustment && conf.checks.has(r.key);
                const pos = r.difference.greaterThan(0);
                return (
                  <tr key={r.key + r.status} className={cn('transition-colors hover:bg-navy-50/60', done && 'bg-emerald-50/40', !r.needsAdjustment && r.status !== 'ok' && 'text-navy-400')}>
                    <td className="px-4 py-2.5">
                      {r.needsAdjustment ? (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={`Marcar operação ${r.operationId} como lançada no TOTVS`}
                          onClick={() => conf.toggleCheck(r.key)}
                          className={cn('flex h-5 w-5 cursor-pointer items-center justify-center rounded-md border-2 transition-colors', done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-navy-200 bg-white hover:border-gold-500')}
                        >
                          {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </button>
                      ) : (
                        <span className={cn('block h-2.5 w-2.5 rounded-full', STATUS_DOT[r.status])} title={STATUS_LABEL[r.status]} />
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1">
                        <span className={cn('font-mono font-bold', done ? 'text-navy-400 line-through decoration-navy-300' : 'text-navy-900')}>{r.operationId}</span>
                        <CopyBtn text={r.operationId} label={`Copiar operação ${r.operationId}`} onCopied={ok => conf.toast(ok ? `Operação ${r.operationId} copiada` : 'Não consegui copiar', ok ? 'ok' : 'warn')} small />
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{r.account ? <Pill tone={r.account.toUpperCase().includes('BANES') ? 'ok' : 'neutral'}>{r.account}</Pill> : <span className="text-navy-300">—</span>}</td>
                    <td className="num px-4 py-2.5 text-right">{r.bankValue ? formatBRL(r.bankValue) : <span className="text-xs italic text-navy-300">ausente no extrato</span>}</td>
                    <td className="num px-4 py-2.5 text-right">{r.totvsValue ? formatBRL(r.totvsValue) : <span className="text-xs italic text-navy-300">ausente no TOTVS</span>}</td>
                    <td className="px-4 py-2.5 text-right">
                      {r.needsAdjustment ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <span className={cn('num inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-bold', pos ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800', done && 'opacity-50')}>
                            {pos ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                            {formatAdjustment(r.difference)}
                          </span>
                          <CopyBtn text={toPlainBR(r.difference.abs())} label={`Copiar valor ${toPlainBR(r.difference.abs())}`} onCopied={ok => conf.toast(ok ? `Valor ${toPlainBR(r.difference.abs())} copiado` : 'Não consegui copiar', ok ? 'ok' : 'warn')} small />
                        </span>
                      ) : (
                        <span className="num text-navy-300">R$ 0,00</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge r={r} /></td>
                    <td className="max-w-[14rem] truncate px-4 py-2.5 text-xs text-navy-500" title={r.origin}>{r.origin ?? '—'}</td>
                  </tr>
                );
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-sm text-navy-400">
                    Nenhuma operação para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="border-t-2 border-navy-100 bg-navy-50/70 text-sm font-bold text-navy-900">
                <tr>
                  <td />
                  <td className="px-4 py-3" colSpan={2}>
                    Total do filtro <span className="font-normal text-navy-400">({rows.length})</span>
                  </td>
                  <td className="num px-4 py-3 text-right">{formatBRL(totals.bank)}</td>
                  <td className="num px-4 py-3 text-right">{formatBRL(totals.totvs)}</td>
                  <td className={cn('num px-4 py-3 text-right', totals.adj.greaterThan(0) && 'text-emerald-700', totals.adj.lessThan(0) && 'text-rose-700')}>{totals.adj.isZero() ? '—' : formatAdjustment(totals.adj)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {rows.length > visible.length && (
          <div className="border-t border-navy-100 p-3 text-center">
            <Button size="sm" onClick={() => setLimit(l => l + PAGE)}>
              Mostrar mais {Math.min(PAGE, rows.length - visible.length)} de {rows.length - visible.length} restantes
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
