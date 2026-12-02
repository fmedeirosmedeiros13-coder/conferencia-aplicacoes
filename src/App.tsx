import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCheck, FileSearch, FileSpreadsheet, History, Loader2, Presentation, RotateCcw, Settings2, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { useConference } from './state/useConference';
import { BankPanel, TotvsPanel } from './components/SourcePanels';
import { Results } from './components/Results';
import { Diagnostics } from './components/Diagnostics';
import { HistoryDialog, SettingsDialog } from './components/Dialogs';
import { Button, Card } from './components/ui';
import { cn } from './lib/utils';
import { AppIcon } from './components/AppIcon';

const TABULAR = /\.(csv|txt|tsv|xls|xlsx|xlsm)$/i;
const PDF = /\.pdf$/i;

export default function App() {
  const conf = useConference();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const { addBankFiles, loadTotvs, toast } = conf;

  const handleFiles = useCallback(
    (files: File[]) => {
      const pdfs = files.filter(f => PDF.test(f.name));
      const sheets = files.filter(f => TABULAR.test(f.name));
      const rejected = files.length - pdfs.length - sheets.length;
      if (pdfs.length) void addBankFiles(pdfs);
      if (sheets.length) {
        void loadTotvs(sheets[sheets.length - 1]);
        if (sheets.length > 1) toast(`Várias planilhas enviadas: usei a última (${sheets[sheets.length - 1].name})`, 'warn');
      }
      if (rejected) toast(`${rejected} arquivo(s) ignorado(s): envie PDF (banco) ou CSV/Excel (TOTVS)`, 'warn');
    },
    [addBankFiles, loadTotvs, toast],
  );

  // Arrastar e soltar em qualquer lugar da tela: PDF vai para o banco, planilha vai para o TOTVS.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current++;
      setDragging(true);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      handleFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [handleFiles]);

  const hasAny = !!conf.totvs || conf.banks.length > 0;
  const ready = !!conf.summary;
  const needTotvs = conf.banks.length > 0 && !conf.totvs;
  const needBank = !!conf.totvs && conf.banks.length === 0;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b-2 border-gold-500 bg-navy-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <AppIcon size={42} />
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight sm:text-lg">Conferência de Aplicações Financeiras</h1>
              <p className="text-xs text-navy-300">TOTVS × extrato bancário · Controladoria e Tesouraria</p>
            </div>
          </div>
          <nav className="flex items-center gap-1" aria-label="Ações">
            <Button variant="ghost" size="sm" className="!text-navy-200 hover:!bg-white/10" onClick={() => setHistoryOpen(true)}>
              <History className="h-4 w-4" /> <span className="hidden sm:inline">Histórico</span>
              {conf.history.length > 0 && <span className="num rounded-full bg-gold-400 px-1.5 text-[10px] font-bold text-navy-950">{conf.history.length}</span>}
            </Button>
            <Button variant="ghost" size="sm" className="!text-navy-200 hover:!bg-white/10" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="h-4 w-4" /> <span className="hidden sm:inline">Configurações</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="!text-navy-200 hover:!bg-white/10"
              onClick={() => import('./services/presentation').then(m => m.downloadPresentation()).catch(() => toast('Não foi possível gerar a apresentação', 'warn'))}
            >
              <Presentation className="h-4 w-4" /> <span className="hidden md:inline">Apresentação</span>
            </Button>
            {hasAny && (
              <Button variant="primary" size="sm" onClick={conf.resetAll}>
                <RotateCcw className="h-3.5 w-3.5" /> Nova conferência
              </Button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        {!hasAny && (
          <div className="fade-up flex flex-col items-start justify-between gap-4 rounded-2xl border border-gold-200 bg-gold-50 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
              <div>
                <p className="font-bold text-navy-900">Arraste os arquivos para qualquer lugar da tela</p>
                <p className="text-sm text-navy-600">PDFs do extrato vão para o banco; CSV ou Excel vai para o TOTVS. A conferência acontece na hora, sem apertar nada.</p>
              </div>
            </div>
            <Button variant="navy" size="sm" onClick={conf.loadDemo}>
              <FileSearch className="h-4 w-4" /> Ver com dados de exemplo
            </Button>
          </div>
        )}

        {conf.restoredFrom && (
          <div className="fade-up flex items-center gap-2 rounded-xl border border-gold-200 bg-gold-50 px-4 py-2.5 text-sm text-navy-800">
            <History className="h-4 w-4 text-gold-600" /> Conferência reaberta do histórico. As marcas de ajustes lançados foram mantidas.
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <TotvsPanel conf={conf} />
          <BankPanel conf={conf} />
        </div>

        {conf.reading && (
          <p className="flex items-center justify-center gap-2 text-sm text-navy-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Lendo arquivos…
          </p>
        )}
        {(needTotvs || needBank) && !conf.reading && (
          <Card className="p-5 text-center text-sm text-navy-600">
            {needTotvs ? 'Falta o relatório do TOTVS para cruzar com os extratos.' : 'Falta o extrato do banco (PDF) para cruzar com o TOTVS.'}
          </Card>
        )}

        <Diagnostics conf={conf} />
        {ready && <Results conf={conf} />}

        {!hasAny && (
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            {[
              { icon: Upload, t: '1. Carregue', d: 'Relatório do TOTVS (CSV/Excel) e os PDFs do Banestes — um ou vários.' },
              { icon: FileSpreadsheet, t: '2. Confira', d: 'O extrato é a fonte da verdade. O app mostra o ajuste exato, em R$, de cada operação.' },
              { icon: CheckCheck, t: '3. Lance e acompanhe', d: 'Marque o que já foi lançado no TOTVS, exporte o relatório e retome depois pelo histórico.' },
            ].map(({ icon: Icon, t, d }) => (
              <div key={t} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-gold-300">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="mt-3 font-bold text-navy-900">{t}</p>
                <p className="mt-1 text-sm text-navy-600">{d}</p>
              </div>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-navy-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-navy-500 sm:px-6">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Tudo é processado no seu navegador. Nenhum arquivo ou dado sai do seu computador.
          </span>
          <span>Cálculo determinístico, sem IA · Revisão humana antes de lançar no TOTVS · v2.0</span>
        </div>
      </footer>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-navy-950/70 p-6 backdrop-blur-sm">
          <div className="fade-up rounded-3xl border-2 border-dashed border-gold-400 bg-navy-900/90 px-12 py-14 text-center text-white">
            <Upload className="mx-auto h-10 w-10 text-gold-300" />
            <p className="mt-3 text-xl font-bold">Solte os arquivos aqui</p>
            <p className="mt-1 text-sm text-navy-200">PDF → extrato do banco · CSV/Excel → TOTVS</p>
          </div>
        </div>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {conf.toasts.map(t => (
          <div key={t.id} className={cn('fade-up rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xl', t.tone === 'ok' ? 'bg-navy-900 text-white' : 'bg-amber-100 text-amber-950 ring-1 ring-amber-300')}>
            {t.text}
          </div>
        ))}
      </div>

      <SettingsDialog conf={conf} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <HistoryDialog conf={conf} open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </div>
  );
}
