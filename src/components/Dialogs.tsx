import { useState } from 'react';
import { Clock, RotateCcw, Trash2, X } from 'lucide-react';
import type { Conference } from '../state/useConference';
import type { BankParseMode, DuplicatePolicy } from '../types';
import { DEFAULT_SETTINGS } from '../services/reconcile';
import { formatAdjustment } from '../lib/money';
import Decimal from '../lib/decimal';
import { cn, formatDateTime } from '../lib/utils';
import { Button, Modal, Pill } from './ui';

function Field({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-sm font-bold text-navy-900">{title}</h3>
      {help && <p className="text-xs leading-relaxed text-navy-500">{help}</p>}
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; help?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5">
      {options.map(o => (
        <label key={o.id} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 text-sm transition-colors', value === o.id ? 'border-gold-400 bg-gold-50' : 'border-navy-100 hover:bg-navy-50')}>
          <input type="radio" checked={value === o.id} onChange={() => onChange(o.id)} className="mt-1 cursor-pointer accent-gold-500" />
          <span>
            <b className="font-semibold text-navy-900">{o.label}</b>
            {o.help && <span className="block text-xs text-navy-500">{o.help}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

export function SettingsDialog({ conf, open, onClose }: { conf: Conference; open: boolean; onClose: () => void }) {
  const { settings, updateSettings } = conf;
  const [draft, setDraft] = useState('');

  const addAccount = () => {
    const v = draft.trim();
    if (!v) return;
    if (!settings.ignoredAccounts.some(a => a.toUpperCase() === v.toUpperCase())) updateSettings({ ignoredAccounts: [...settings.ignoredAccounts, v] });
    setDraft('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Configurações" subtitle="Valem para as próximas conferências e ficam salvas neste navegador." wide>
      <div className="space-y-6">
        <Field title="Contas desconsideradas (aplicação anexada)" help="Operações que estão só no TOTVS e cuja C/C Padrão está nesta lista não entram como BTG nem geram ajuste. Todas as outras que não aparecem no extrato são tratadas como BTG.">
          <div className="flex flex-wrap gap-1.5">
            {settings.ignoredAccounts.map(a => (
              <span key={a} className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-navy-50 py-0.5 pl-3 pr-1 text-xs font-semibold text-navy-800">
                {a}
                <button type="button" aria-label={`Remover ${a}`} onClick={() => updateSettings({ ignoredAccounts: settings.ignoredAccounts.filter(x => x !== a) })} className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-navy-400 hover:bg-navy-200 hover:text-navy-900">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {!settings.ignoredAccounts.length && <span className="text-xs italic text-navy-400">Nenhuma conta desconsiderada</span>}
          </div>
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addAccount()}
              placeholder="Ex.: BANES-TEMP"
              className="h-9 flex-1 rounded-lg border border-navy-200 px-3 text-sm focus:border-gold-400"
            />
            <Button size="sm" variant="navy" onClick={addAccount} className="h-9">
              Adicionar
            </Button>
          </div>
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field title="Tolerância (R$)" help="Diferenças menores que este valor são tratadas como conciliadas. O padrão (0,01) exige igualdade até o centavo.">
            <input
              inputMode="decimal"
              value={settings.tolerance.replace('.', ',')}
              onChange={e => {
                const raw = e.target.value.replace(',', '.');
                if (/^\d*\.?\d{0,2}$/.test(raw)) updateSettings({ tolerance: raw === '' ? '0.01' : raw });
              }}
              className="num h-9 w-32 rounded-lg border border-navy-200 px-3 text-sm focus:border-gold-400"
            />
          </Field>
          <Field title="Alerta de conta Banestes" help="Se uma conta com este texto estiver só no TOTVS (e não estiver desconsiderada), a linha ganha um aviso “verificar” em vez de passar como BTG.">
            <input value={settings.bankAccountHint} onChange={e => updateSettings({ bankAccountHint: e.target.value })} className="h-9 w-40 rounded-lg border border-navy-200 px-3 text-sm uppercase focus:border-gold-400" />
          </Field>
        </div>

        <Field title="Operação repetida no TOTVS" help="O que fazer quando o mesmo número de operação aparece em mais de uma linha do relatório. Sempre há um aviso na tela.">
          <Segmented<DuplicatePolicy>
            value={settings.duplicatePolicy}
            onChange={v => updateSettings({ duplicatePolicy: v })}
            options={[
              { id: 'sum', label: 'Somar as linhas', help: 'Indicado quando o saldo vem dividido (por conta ou empresa).' },
              { id: 'last', label: 'Usar a última linha', help: 'Comportamento do protótipo original.' },
              { id: 'first', label: 'Usar a primeira linha' },
            ]}
          />
        </Field>

        <Field title="Leitura dos extratos em PDF" help="Como localizar cada operação no texto do PDF. O saldo é sempre o primeiro “SALDO BRUTO ATUAL” depois do número.">
          <Segmented<BankParseMode>
            value={settings.bankParseMode}
            onChange={v => updateSettings({ bankParseMode: v })}
            options={[
              { id: 'auto', label: 'Automático (recomendado)', help: 'Usa “OPERAÇÃO nº”; se o arquivo não tiver esse rótulo, usa “data + nº da operação”.' },
              { id: 'label', label: 'Só rótulo “OPERAÇÃO nº”' },
              { id: 'date', label: 'Só “data + nº da operação”' },
              { id: 'both', label: 'Os dois ao mesmo tempo', help: 'Como no protótipo. Pode confundir um número solto depois de uma data com uma operação.' },
            ]}
          />
          <div className="flex items-center gap-2 pt-1 text-sm text-navy-700">
            Mínimo de dígitos no modo “data + nº”:
            <input
              type="number"
              min={1}
              max={20}
              value={settings.minOpDigits}
              onChange={e => updateSettings({ minOpDigits: Math.max(1, Math.min(20, Number(e.target.value) || 6)) })}
              className="num h-8 w-16 rounded-lg border border-navy-200 px-2 text-sm focus:border-gold-400"
            />
          </div>
        </Field>

        <div className="flex justify-end border-t border-navy-100 pt-4">
          <Button size="sm" variant="ghost" onClick={() => updateSettings({ ...DEFAULT_SETTINGS })}>
            <RotateCcw className="h-3.5 w-3.5" /> Restaurar padrões
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function HistoryDialog({ conf, open, onClose }: { conf: Conference; open: boolean; onClose: () => void }) {
  const { history } = conf;
  return (
    <Modal open={open} onClose={onClose} title="Histórico de conferências" subtitle="Cada conferência é salva automaticamente neste navegador (últimas 20), com o andamento dos lançamentos." wide>
      {!history.length ? (
        <div className="py-10 text-center text-sm text-navy-400">
          <Clock className="mx-auto mb-2 h-8 w-8 text-navy-200" />
          Nada salvo ainda. Faça uma conferência e ela aparece aqui.
        </div>
      ) : (
        <>
          <ul className="divide-y divide-navy-100">
            {history.map(h => {
              const net = new Decimal(h.stats.adjustmentNet);
              const current = conf.runId === h.id;
              return (
                <li key={h.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy-900">
                      {formatDateTime(h.createdAt)} {current && <Pill tone="gold">aberta agora</Pill>}
                    </p>
                    <p className="truncate text-xs text-navy-500" title={`${h.totvsName} · ${h.bankNames.join(', ')}`}>
                      {h.totvsName} × {h.bankNames.join(', ') || 'extratos'}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-navy-600">
                      <span><b className="num">{h.stats.operations}</b> operações</span>
                      <span><b className="num">{h.stats.needsAdjustment}</b> ajustes ({h.stats.done} lançados)</span>
                      <span className="num font-semibold">{net.isZero() ? 'R$ 0,00' : formatAdjustment(net)}</span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={current}
                    onClick={() => {
                      conf.restoreSnapshot(h);
                      onClose();
                    }}
                  >
                    Reabrir
                  </Button>
                  <button type="button" aria-label="Excluir do histórico" title="Excluir do histórico" onClick={() => conf.removeSnapshot(h.id)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-navy-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="danger" onClick={() => window.confirm('Apagar todo o histórico salvo neste navegador?') && conf.wipeHistory()}>
              Limpar histórico
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
