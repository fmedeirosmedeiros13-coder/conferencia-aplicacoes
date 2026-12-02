import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, Info } from 'lucide-react';
import type { Conference } from '../state/useConference';
import { cn } from '../lib/utils';
import { Card } from './ui';

export function Diagnostics({ conf }: { conf: Conference }) {
  const { warnings } = conf;
  const hasWarning = warnings.some(w => w.warning.severity !== 'info');
  const [open, setOpen] = useState(hasWarning);
  // os avisos chegam depois da leitura: abre sozinho quando surge algo que pede atenção
  useEffect(() => {
    if (hasWarning) setOpen(true);
  }, [hasWarning, warnings.length]);
  if (!warnings.length) return null;
  const nWarn = warnings.filter(w => w.warning.severity !== 'info').length;

  return (
    <Card className={cn('overflow-hidden', hasWarning ? 'border-amber-200' : 'border-navy-100')}>
      <button type="button" onClick={() => setOpen(o => !o)} className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          {hasWarning ? <AlertTriangle className="h-4 w-4 text-amber-600" /> : <Info className="h-4 w-4 text-sky-600" />}
          {hasWarning ? `Pontos de atenção na leitura dos arquivos (${nWarn})` : `Observações da leitura (${warnings.length})`}
        </span>
        <ChevronDown className={cn('h-4 w-4 text-navy-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="space-y-3 border-t border-navy-100 px-5 py-4">
          {warnings.map(({ source, warning }, i) => (
            <li key={i} className="flex gap-3 text-sm">
              {warning.severity === 'info' ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
              <div className="min-w-0">
                <p className="text-navy-800">
                  {warning.message} <span className="text-xs text-navy-400">· {source}</span>
                </p>
                {warning.details && warning.details.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs font-semibold text-navy-500 hover:text-navy-800">Ver {warning.details.length} item(ns)</summary>
                    <ul className="mt-1 max-h-40 overflow-auto rounded-lg bg-navy-50 p-2 font-mono text-[11px] text-navy-700">
                      {warning.details.map((d, j) => (
                        <li key={j}>{d}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
