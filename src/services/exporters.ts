import { formatNumber, toPlainBR } from '../lib/money';
import { adjustmentText, instruction, STATUS_LABEL } from './reconcile';
import type { ParseWarning, ReconciliationRow, ReconciliationSummary, Settings } from '../types';

export interface ExportContext {
  summary: ReconciliationSummary;
  settings: Settings;
  totvsName: string;
  bankNames: string[];
  checks: Set<string>;
  warnings: { source: string; warning: ParseWarning }[];
  generatedAt: Date;
}

const stamp = (d: Date) => d.toISOString().slice(0, 10);
const when = (d: Date) => d.toLocaleString('pt-BR');
const fileBase = (ctx: ExportContext) => `conferencia-aplicacoes_${stamp(ctx.generatedAt)}`;
const adjustments = (ctx: ExportContext): ReconciliationRow[] => ctx.summary.rows.filter(r => r.needsAdjustment);
const launched = (ctx: ExportContext, r: ReconciliationRow) => (r.needsAdjustment ? (ctx.checks.has(r.key) ? 'Sim' : 'Não') : '');

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Lista para colar em planilha/e-mail: "Operação<TAB>Ajuste<TAB>Instrução". */
export function adjustmentsTsv(ctx: ExportContext): string {
  const lines = adjustments(ctx).map(r => `${r.operationId}\t${r.difference.toFixed(2).replace('.', ',')}\t${instruction(r)}`);
  return ['Operação\tAjuste (R$)\tInstrução', ...lines].join('\n');
}

export function exportCsv(ctx: ExportContext) {
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = ['Operação', 'C/C Padrão', 'Valor Banco', 'Valor TOTVS', 'Ajuste TOTVS', 'Instrução', 'Situação', 'Lançado', 'Origem'];
  const rows = ctx.summary.rows.map(r => [
    r.operationId,
    r.account ?? '',
    r.bankValue ? toPlainBR(r.bankValue) : '',
    r.totvsValue ? toPlainBR(r.totvsValue) : '',
    r.needsAdjustment ? toPlainBR(r.difference) : '0,00',
    instruction(r),
    STATUS_LABEL[r.status],
    launched(ctx, r),
    r.origin ?? '',
  ]);
  const csv = [head, ...rows].map(line => line.map(esc).join(';')).join('\r\n');
  downloadBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${fileBase(ctx)}.csv`);
}

export async function exportXlsx(ctx: ExportContext) {
  const XLSX = await import('xlsx');
  const { summary: s, settings } = ctx;
  const money = '#,##0.00;[Red]-#,##0.00';
  const num = (d: { toNumber(): number } | null) => (d ? d.toNumber() : null);

  const applyFormat = (ws: import('xlsx').WorkSheet, cols: number[], widths: number[]) => {
    const ref = ws['!ref'];
    if (!ref) return;
    const range = XLSX.utils.decode_range(ref);
    for (let r = 1; r <= range.e.r; r++) {
      for (const c of cols) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell && cell.t === 'n') cell.z = money;
      }
    }
    ws['!cols'] = widths.map(wch => ({ wch }));
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    ws['!autofilter'] = { ref };
  };

  const wb = XLSX.utils.book_new();

  // Resumo
  const total = s.rows.length;
  const done = adjustments(ctx).filter(r => ctx.checks.has(r.key)).length;
  const resumo: (string | number)[][] = [
    ['Conferência de Aplicações Financeiras'],
    ['Gerado em', when(ctx.generatedAt)],
    ['TOTVS', ctx.totvsName],
    ['Extratos', ctx.bankNames.join(', ')],
    [],
    ['Indicador', 'Valor'],
    ['Operações analisadas', total],
    ['Conciliadas', s.counts.ok],
    ['Divergentes (somar/subtrair no TOTVS)', s.counts.divergent],
    ['Faltando no TOTVS (incluir)', s.counts.missing_totvs],
    ['Desconsideradas (aplicação anexada)', s.counts.ignored],
    ['Tratadas como BTG', s.counts.btg],
    ['Contas Banestes sem par no extrato (verificar)', s.suspects],
    [],
    ['Ajuste líquido a lançar no TOTVS (R$)', s.adjustmentNet.toNumber()],
    ['  Soma dos ajustes positivos (R$)', s.adjustmentPositive.toNumber()],
    ['  Soma dos ajustes negativos (R$)', s.adjustmentNegative.toNumber()],
    ['Ajustes já lançados', `${done} de ${s.needsAdjustment}`],
    [],
    ['Regras aplicadas'],
    ['Fonte da verdade', 'Extrato do banco (ajuste = extrato − TOTVS)'],
    ['Contas desconsideradas', settings.ignoredAccounts.join(', ')],
    ['Tolerância (R$)', Number(settings.tolerance)],
    ['Demais operações só no TOTVS', 'Tratadas como BTG (sem PDF para conferir)'],
  ];
  const wsResumo = XLSX.utils.aoa_to_sheet(resumo);
  wsResumo['!cols'] = [{ wch: 48 }, { wch: 60 }];
  [14, 15, 16, 22].forEach(r => {
    const c = wsResumo[XLSX.utils.encode_cell({ r, c: 1 })];
    if (c && c.t === 'n') c.z = money;
  });
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');

  // Ajustes
  const head = ['Operação', 'C/C Padrão', 'Valor Banco', 'Valor TOTVS', 'Ajuste TOTVS', 'Instrução', 'Situação', 'Lançado', 'Origem'];
  const toRow = (r: ReconciliationRow) => [r.operationId, r.account ?? '', num(r.bankValue), num(r.totvsValue), r.needsAdjustment ? r.difference.toNumber() : 0, instruction(r), STATUS_LABEL[r.status], launched(ctx, r), r.origin ?? ''];
  const wsAdj = XLSX.utils.aoa_to_sheet([head, ...adjustments(ctx).map(toRow)]);
  applyFormat(wsAdj, [2, 3, 4], [16, 16, 16, 16, 16, 34, 18, 10, 34]);
  XLSX.utils.book_append_sheet(wb, wsAdj, 'Ajustes a fazer');

  const wsAll = XLSX.utils.aoa_to_sheet([head, ...s.rows.map(toRow)]);
  applyFormat(wsAll, [2, 3, 4], [16, 16, 16, 16, 16, 34, 18, 10, 34]);
  XLSX.utils.book_append_sheet(wb, wsAll, 'Todas as operações');

  const wsAcc = XLSX.utils.aoa_to_sheet([
    ['C/C Padrão', 'Operações', 'Total Banco', 'Total TOTVS', 'Ajuste líquido', 'Ajustes pendentes'],
    ...s.byAccount.map(a => [a.account, a.operations, a.bankTotal.toNumber(), a.totvsTotal.toNumber(), a.adjustment.toNumber(), a.pending]),
  ]);
  applyFormat(wsAcc, [2, 3, 4], [22, 12, 18, 18, 18, 18]);
  XLSX.utils.book_append_sheet(wb, wsAcc, 'Por conta');

  if (ctx.warnings.length) {
    const rows = ctx.warnings.flatMap(({ source, warning }) => [[warning.severity === 'warning' ? 'Atenção' : 'Info', source, warning.message, (warning.details ?? []).join(' | ')]]);
    const wsW = XLSX.utils.aoa_to_sheet([['Tipo', 'Fonte', 'Mensagem', 'Detalhes'], ...rows]);
    wsW['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 80 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsW, 'Avisos de leitura');
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileBase(ctx)}.xlsx`);
}

export async function exportPdf(ctx: ExportContext) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const { summary: s } = ctx;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const NAVY: [number, number, number] = [14, 31, 59];
  const GOLD: [number, number, number] = [212, 167, 44];

  // faixa de título
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 64, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 64, W, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Conferência de Aplicações Financeiras', 36, 31);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(200, 213, 234);
  doc.text(`TOTVS x Extrato bancário  |  Gerado em ${when(ctx.generatedAt)}`, 36, 49);

  // indicadores
  doc.setTextColor(...NAVY);
  const kpis: [string, string][] = [
    ['Ajuste líquido no TOTVS', adjustmentText({ status: 'divergent', difference: s.adjustmentNet } as ReconciliationRow)],
    ['Conciliadas', String(s.counts.ok)],
    ['Divergentes', String(s.counts.divergent)],
    ['Faltando no TOTVS', String(s.counts.missing_totvs)],
    ['Desconsideradas', String(s.counts.ignored)],
    ['BTG', String(s.counts.btg)],
  ];
  const boxW = (W - 72 - 5 * 8) / 6;
  kpis.forEach(([label, value], i) => {
    const x = 36 + i * (boxW + 8);
    doc.setFillColor(243, 246, 251);
    doc.roundedRect(x, 82, boxW, 46, 5, 5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(70, 107, 166);
    doc.text(label.toUpperCase(), x + 8, 96);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(i === 0 ? 11 : 15);
    doc.setTextColor(...NAVY);
    doc.text(value, x + 8, 117);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 100, 120);
  doc.text(
    `TOTVS: ${ctx.totvsName}  |  Extratos: ${ctx.bankNames.join(', ') || '-'}  |  Contas desconsideradas: ${ctx.settings.ignoredAccounts.join(', ') || '-'}  |  Regra: extrato do banco é a fonte da verdade (ajuste = extrato - TOTVS)`,
    36,
    143,
    { maxWidth: W - 72 },
  );

  const fmt = (v: { toNumber(): number } | null) => (v ? formatNumber(v.toNumber()) : '-');
  const rows = [...adjustments(ctx), ...s.rows.filter(r => !r.needsAdjustment)];
  autoTable(doc, {
    startY: 162,
    margin: { left: 36, right: 36, bottom: 40 },
    head: [['Operação', 'C/C Padrão', 'Banco (R$)', 'TOTVS (R$)', 'Ajuste TOTVS', 'Instrução', 'Lançado', 'Origem']],
    body: rows.map(r => [r.operationId, r.account ?? '-', fmt(r.bankValue), fmt(r.totvsValue), r.needsAdjustment ? adjustmentText(r) : '-', instruction(r), launched(ctx, r) || '-', r.origin ?? '-']),
    styles: { fontSize: 8, cellPadding: 4, textColor: NAVY, lineColor: [228, 235, 245], lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [249, 251, 254] },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' }, 6: { halign: 'center' } },
    didParseCell: data => {
      if (data.section === 'body' && data.column.index === 4) {
        const t = String(data.cell.raw);
        if (t.startsWith('+')) data.cell.styles.textColor = [4, 120, 87];
        else if (t.startsWith('-') && t !== '-') data.cell.styles.textColor = [190, 18, 60];
      }
    },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 150);
    doc.text(`Página ${i} de ${pages}`, W - 36, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
    doc.text('Rede Gazeta - Controladoria e Tesouraria', 36, doc.internal.pageSize.getHeight() - 20);
  }
  doc.save(`${fileBase(ctx)}.pdf`);
}
