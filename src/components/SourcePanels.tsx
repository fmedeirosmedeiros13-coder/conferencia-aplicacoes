import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileSpreadsheet, FileText, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Conference } from '../state/useConference';
import { accountKey } from '../lib/text';
import { cn, formatBytes } from '../lib/utils';
import { Card, IconButton, Pill } from './ui';

function Step({ n, done }: { n: number; done: boolean }) {
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', done ? 'bg-gold-400 text-navy-950' : 'bg-navy-900 text-gold-300')}>{n}</span>
  );
}

function Drop({ accept, multiple, onFiles, title, hint, compact }: { accept: string; multiple?: boolean; onFiles: (f: File[]) => void; title: string; hint: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      className={cn(
        'group flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-navy-200 bg-navy-50/60 text-center transition-colors hover:border-gold-400 hover:bg-gold-50/60',
        compact ? 'gap-1 px-4 py-3' : 'gap-2 px-4 py-9',
      )}
    >
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={e => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />
      {compact ? (
        <span className="flex items-center gap-2 text-sm font-semibold text-navy-700">
          <Plus className="h-4 w-4 text-gold-600" /> {title}
        </span>
      ) : (
        <>
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-navy-700 shadow-sm ring-1 ring-navy-100 transition-colors group-hover:text-gold-600">
            <Upload className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold text-navy-900">{title}</span>
          <span className="text-xs text-navy-500">{hint}</span>
        </>
      )}
    </button>
  );
}

function PasteBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [local, setLocal] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <textarea
      value={local}
      onChange={e => {
        setLocal(e.target.value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onChange(e.target.value), 350);
      }}
      placeholder={placeholder}
      spellCheck={false}
      className="h-40 w-full resize-y rounded-xl border border-navy-200 bg-white p-3 font-mono text-xs text-navy-800 placeholder:text-navy-300 focus:border-gold-400"
    />
  );
}

function ModeSwitch({ mode, onChange }: { mode: 'file' | 'text'; onChange: (m: 'file' | 'text') => void }) {
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-navy-100 p-0.5 text-xs font-semibold">
      {(['file', 'text'] as const).map(m => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={cn('cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 transition-colors', mode === m ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-800')}
        >
          {m === 'file' ? 'Arquivo' : 'Colar texto'}
        </button>
      ))}
    </div>
  );
}

function ErrorLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

export function TotvsPanel({ conf }: { conf: Conference }) {
  const { totvs, totvsResult, settings } = conf;
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const ignored = new Set(settings.ignoredAccounts.map(accountKey));
  const ok = !!totvsResult && !totvsResult.error;

  return (
    <Card className="p-5">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
        <div className="flex items-center gap-3">
          <Step n={1} done={ok} />
          <div>
            <h2 className="font-bold text-navy-900">Relatório do TOTVS</h2>
            <p className="text-xs text-navy-500">CSV, TXT, XLS ou XLSX com as colunas Operação e Sdo Operação</p>
          </div>
        </div>
        <ModeSwitch mode={mode} onChange={setMode} />
      </div>

      <div className="mt-4 space-y-3">
        {mode === 'text' ? (
          <PasteBox value="" onChange={conf.loadTotvsText} placeholder="Cole aqui o conteúdo do CSV do TOTVS (com o cabeçalho)…" />
        ) : !totvs ? (
          <Drop accept=".csv,.txt,.tsv,.xls,.xlsx,.xlsm" onFiles={f => conf.loadTotvs(f[0])} title="Arraste o relatório do TOTVS ou clique para escolher" hint="Os dados são lidos no seu navegador — nada é enviado para fora" />
        ) : null}

        {totvs && (
          <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-navy-500" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate text-sm font-semibold text-navy-900">{totvs.name}</span>
                  {totvs.size !== undefined && <span className="text-xs text-navy-400">{formatBytes(totvs.size)}</span>}
                  {totvs.encoding && totvs.kind === 'file' && <Pill>{totvs.encoding}</Pill>}
                  {totvs.kind === 'snapshot' && <Pill tone="gold">do histórico</Pill>}
                </div>
                {totvs.status === 'reading' && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-navy-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Lendo…
                  </p>
                )}
                {ok && totvsResult && (
                  <>
                    <p className="mt-1 text-xs text-navy-600">
                      <b className="num text-navy-900">{totvsResult.operations.length}</b> operações
                      {totvsResult.meta.columns && (
                        <>
                          {' '}· colunas <i>{totvsResult.meta.columns.operation}</i> / <i>{totvsResult.meta.columns.balance}</i>
                          {totvsResult.meta.columns.account && <> / <i>{totvsResult.meta.columns.account}</i></>}
                        </>
                      )}
                      {totvsResult.meta.headerRow ? <> · cabeçalho na linha {totvsResult.meta.headerRow}</> : null}
                    </p>
                    {!!totvsResult.meta.accounts?.length && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {totvsResult.meta.accounts.map(a => (
                          <Pill key={a} tone={ignored.has(accountKey(a)) ? 'neutral' : 'info'} className={ignored.has(accountKey(a)) ? 'line-through decoration-navy-300' : ''}>
                            {a}
                          </Pill>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              <IconButton label="Remover arquivo do TOTVS" onClick={conf.clearTotvs}>
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </div>
          </div>
        )}
        {totvsResult?.error && <ErrorLine>{totvsResult.error}</ErrorLine>}
        {totvs && mode === 'file' && ok && (
          <Drop compact accept=".csv,.txt,.tsv,.xls,.xlsx,.xlsm" onFiles={f => conf.loadTotvs(f[0])} title="Trocar arquivo" hint="" />
        )}
      </div>
    </Card>
  );
}

export function BankPanel({ conf }: { conf: Conference }) {
  const { banks, bankResults, mergedBankOps } = conf;
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const files = banks.filter(b => b.kind !== 'text');
  const ok = mergedBankOps.length > 0;

  return (
    <Card className="p-5">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
        <div className="flex items-center gap-3">
          <Step n={2} done={ok} />
          <div>
            <h2 className="font-bold text-navy-900">Extratos do banco (Banestes)</h2>
            <p className="text-xs text-navy-500">Um ou vários PDFs — ou cole o texto do extrato</p>
          </div>
        </div>
        <ModeSwitch mode={mode} onChange={setMode} />
      </div>

      <div className="mt-4 space-y-3">
        {mode === 'text' ? (
          <PasteBox value="" onChange={conf.setBankText} placeholder={'Cole aqui o texto do extrato…\nEx.: OPERAÇÃO 19716412 … SALDO BRUTO ATUAL 25.054,61'} />
        ) : !files.length ? (
          <Drop accept=".pdf,application/pdf" multiple onFiles={conf.addBankFiles} title="Arraste os PDFs do extrato ou clique para escolher" hint="Pode soltar vários de uma vez" />
        ) : null}

        {banks.map(b => {
          const res = bankResults[b.id];
          const warn = res?.warnings.filter(w => w.severity === 'warning').length ?? 0;
          return (
            <div key={b.id} className="flex items-start gap-3 rounded-xl border border-navy-100 bg-navy-50/50 p-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-navy-500" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate text-sm font-semibold text-navy-900">{b.name}</span>
                  {b.size !== undefined && <span className="text-xs text-navy-400">{formatBytes(b.size)}</span>}
                  {b.kind === 'snapshot' && <Pill tone="gold">do histórico</Pill>}
                </div>
                {b.status === 'reading' && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-navy-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Lendo PDF…
                  </p>
                )}
                {res && !res.error && (
                  <p className="mt-1 text-xs text-navy-600">
                    <b className="num text-navy-900">{res.operations.length}</b> operações
                    {res.meta.pages ? <> · {res.meta.pages} pág.</> : null}
                    {res.meta.mode ? <> · lido por {res.meta.mode}</> : null}
                    {warn > 0 && <span className="ml-1.5 font-semibold text-amber-700">· {warn} aviso(s)</span>}
                  </p>
                )}
                {res?.error && <p className="mt-1 text-xs text-rose-700">{res.error}</p>}
              </div>
              <IconButton label={`Remover ${b.name}`} onClick={() => conf.removeBank(b.id)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
          );
        })}

        {mode === 'file' && files.length > 0 && <Drop compact accept=".pdf,application/pdf" multiple onFiles={conf.addBankFiles} title="Adicionar mais PDFs" hint="" />}
        {banks.length > 1 && (
          <p className="text-right text-xs text-navy-500">
            <b className="num text-navy-800">{mergedBankOps.length}</b> operações únicas em {banks.length} fontes
          </p>
        )}
      </div>
    </Card>
  );
}
