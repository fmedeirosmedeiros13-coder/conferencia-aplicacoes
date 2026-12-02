import pptxgen from 'pptxgenjs';
import { DEMO_BANK, DEMO_TOTVS } from '../lib/demo';
import { formatAdjustment, formatBRL } from '../lib/money';
import { parseBankText } from './parseBank';
import { parseTotvsText } from './parseTotvs';
import { DEFAULT_SETTINGS, instruction, reconcile } from './reconcile';

const NAVY = '0E1F3B';
const NAVY2 = '182C4E';
const GOLD = 'E2B52F';
const INK = '1F2A44';
const MUTED = '5B6B8C';
const SOFT = 'F3F6FB';
const FONT = 'Calibri';

/**
 * Apresentação de apoio (16:9, 10" x 5,625"). Texto-base para revisão humana antes de qualquer
 * uso externo: os ganhos de tempo NÃO são preenchidos aqui — devem ser medidos e informados por quem apresenta.
 */
export function downloadPresentation() {
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'Controladoria e Tesouraria — Rede Gazeta';
  pptx.title = 'Conferência de Aplicações Financeiras';

  const base = (title: string, kicker?: string) => {
    const s = pptx.addSlide();
    s.background = { color: 'FFFFFF' };
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.12, fill: { color: NAVY }, line: { color: NAVY } });
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0.12, w: 10, h: 0.04, fill: { color: GOLD }, line: { color: GOLD } });
    if (kicker) s.addText(kicker.toUpperCase(), { x: 0.6, y: 0.42, w: 8.8, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: GOLD, charSpacing: 2 });
    s.addText(title, { x: 0.6, y: 0.7, w: 8.8, h: 0.7, fontFace: FONT, fontSize: 26, bold: true, color: NAVY });
    s.addText('Rede Gazeta · Controladoria e Tesouraria', { x: 0.6, y: 5.2, w: 6, h: 0.3, fontFace: FONT, fontSize: 9, color: MUTED });
    return s;
  };

  // 1 — Capa
  {
    const s = pptx.addSlide();
    s.background = { color: NAVY };
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.25, h: 5.625, fill: { color: GOLD }, line: { color: GOLD } });
    s.addText('CONFERÊNCIA DE\nAPLICAÇÕES FINANCEIRAS', { x: 0.9, y: 1.5, w: 8.4, h: 1.7, fontFace: FONT, fontSize: 38, bold: true, color: 'FFFFFF', valign: 'top' });
    s.addText('TOTVS × extrato bancário, operação por operação', { x: 0.9, y: 3.3, w: 8.4, h: 0.5, fontFace: FONT, fontSize: 18, color: 'C8D5EA' });
    s.addText('Controladoria e Tesouraria · Rede Gazeta', { x: 0.9, y: 4.8, w: 8, h: 0.4, fontFace: FONT, fontSize: 12, color: GOLD });
  }

  // 2 — O que faz
  {
    const s = base('Do cruzamento manual ao ajuste pronto', 'O que resolve');
    const col = (x: number, head: string, items: string[], fill: string, fg: string) => {
      s.addShape(pptx.ShapeType.roundRect, { x, y: 1.6, w: 4.3, h: 3.3, fill: { color: fill }, line: { color: fill }, rectRadius: 0.1 });
      s.addText(head, { x: x + 0.3, y: 1.75, w: 3.7, h: 0.4, fontFace: FONT, fontSize: 15, bold: true, color: fg });
      s.addText(items.map(t => ({ text: t, options: { bullet: true, breakLine: true } })), { x: x + 0.3, y: 2.25, w: 3.7, h: 2.5, fontFace: FONT, fontSize: 13, color: fg, valign: 'top', paraSpaceAfter: 6 });
    };
    col(0.6, 'Conferência manual', ['Comparar saldos de cada operação entre PDFs do banco e o relatório do TOTVS', 'Calcular a diferença e o sinal do ajuste à mão', 'Difícil saber o que já foi lançado'], SOFT, INK);
    col(5.1, 'Com o aplicativo', ['Leitura automática do TOTVS (CSV/Excel) e de vários PDFs de uma vez', 'Ajuste exato em R$, com instrução: somar, subtrair ou incluir', 'Checklist de lançamentos, histórico e relatórios prontos'], NAVY, 'FFFFFF');
  }

  // 3 — Fluxo
  {
    const s = base('Como funciona', 'Fluxo de trabalho');
    const steps = [
      ['1', 'Carregar', 'Arraste o relatório do TOTVS e os PDFs do Banestes para a tela. O app reconhece cada tipo de arquivo.'],
      ['2', 'Conferir', 'O extrato do banco é a fonte da verdade. Cada operação é cruzada pelo número e o ajuste é calculado.'],
      ['3', 'Lançar e registrar', 'Marque o que foi lançado no TOTVS, exporte Excel/PDF e retome depois pelo histórico.'],
    ];
    steps.forEach(([n, t, d], i) => {
      const x = 0.6 + i * 3.05;
      s.addShape(pptx.ShapeType.roundRect, { x, y: 1.7, w: 2.85, h: 3.0, fill: { color: SOFT }, line: { color: 'E4EBF5' }, rectRadius: 0.1 });
      s.addShape(pptx.ShapeType.ellipse, { x: x + 0.25, y: 1.95, w: 0.6, h: 0.6, fill: { color: NAVY }, line: { color: NAVY } });
      s.addText(n, { x: x + 0.25, y: 1.95, w: 0.6, h: 0.6, align: 'center', valign: 'middle', fontFace: FONT, fontSize: 18, bold: true, color: GOLD });
      s.addText(t, { x: x + 0.25, y: 2.75, w: 2.4, h: 0.4, fontFace: FONT, fontSize: 16, bold: true, color: NAVY });
      s.addText(d, { x: x + 0.25, y: 3.2, w: 2.4, h: 1.4, fontFace: FONT, fontSize: 12, color: INK, valign: 'top' });
    });
  }

  // 4 — Regras
  {
    const s = base('Regras de negócio aplicadas', 'Transparência do cálculo');
    const rows: [string, string][] = [
      ['Fonte da verdade', 'Extrato do banco. Ajuste no TOTVS = saldo do extrato − saldo do TOTVS.'],
      ['Só no extrato', 'Operação ausente no TOTVS: incluir lançamento com o saldo do extrato.'],
      ['Só no TOTVS', 'Conta da lista de desconsideradas: sem ajuste. Demais: tratada como BTG (sem PDF para conferir). Conta Banestes sem par recebe alerta “verificar”.'],
      ['Tolerância', 'Diferenças abaixo do valor configurado (padrão R$ 0,01) contam como conciliadas.'],
      ['Operação repetida no TOTVS', 'Aviso na tela; por padrão as linhas são somadas (configurável).'],
    ];
    s.addTable(
      rows.map(([a, b]) => [
        { text: a, options: { bold: true, color: NAVY, fill: { color: SOFT }, fontFace: FONT, fontSize: 12 } },
        { text: b, options: { color: INK, fontFace: FONT, fontSize: 12 } },
      ]),
      { x: 0.6, y: 1.6, w: 8.8, colW: [2.3, 6.5], border: { type: 'solid', color: 'E4EBF5', pt: 1 }, margin: [0.08, 0.12, 0.08, 0.12], valign: 'middle' },
    );
  }

  // 5 — Exemplo calculado com os dados fictícios do próprio app
  {
    const s = base('Exemplo de resultado (dados fictícios)', 'Demonstração');
    const totvs = parseTotvsText(DEMO_TOTVS).operations;
    const bank = parseBankText(DEMO_BANK).operations;
    const sum = reconcile(totvs, bank, DEFAULT_SETTINGS);
    const adj = sum.rows.filter(r => r.needsAdjustment);
    const head = ['Operação', 'Extrato', 'TOTVS', 'Ajuste', 'Instrução'].map(t => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY }, fontFace: FONT, fontSize: 11 } }));
    s.addTable(
      [
        head,
        ...adj.map(r => [
          { text: r.operationId, options: { fontFace: 'Consolas', fontSize: 11, color: INK } },
          { text: r.bankValue ? formatBRL(r.bankValue) : '—', options: { align: 'right' as const, fontFace: FONT, fontSize: 11, color: INK } },
          { text: r.totvsValue ? formatBRL(r.totvsValue) : '—', options: { align: 'right' as const, fontFace: FONT, fontSize: 11, color: INK } },
          { text: formatAdjustment(r.difference), options: { align: 'right' as const, bold: true, fontFace: FONT, fontSize: 11, color: r.difference.greaterThan(0) ? '047857' : 'BE123C' } },
          { text: instruction(r), options: { fontFace: FONT, fontSize: 11, color: INK } },
        ]),
      ],
      { x: 0.6, y: 1.6, w: 8.8, colW: [1.5, 1.7, 1.7, 1.7, 2.2], border: { type: 'solid', color: 'E4EBF5', pt: 1 }, margin: [0.06, 0.1, 0.06, 0.1] },
    );
    s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 3.7, w: 8.8, h: 0.9, fill: { color: NAVY }, line: { color: NAVY }, rectRadius: 0.08 });
    s.addText([
      { text: 'Ajuste líquido a lançar no TOTVS:  ', options: { color: 'C8D5EA', fontSize: 13 } },
      { text: formatAdjustment(sum.adjustmentNet), options: { color: GOLD, bold: true, fontSize: 20 } },
    ], { x: 0.9, y: 3.7, w: 8.2, h: 0.9, fontFace: FONT, valign: 'middle' });
    s.addText(`${sum.counts.ok} conciliadas · ${sum.counts.divergent} divergentes · ${sum.counts.missing_totvs} a incluir · ${sum.counts.ignored} desconsideradas · ${sum.counts.btg} BTG`, { x: 0.6, y: 4.7, w: 8.8, h: 0.3, fontFace: FONT, fontSize: 10, color: MUTED });
  }

  // 6 — Controles
  {
    const s = base('Controles e rastreabilidade', 'Confiança no resultado');
    const items: [string, string][] = [
      ['Avisos de leitura', 'Duplicatas, linhas ilegíveis, operações sem saldo no PDF e conflitos entre arquivos aparecem na tela — nada é descartado em silêncio.'],
      ['Origem de cada linha', 'Cada operação mostra de qual PDF veio, e o histórico guarda a conferência com a data.'],
      ['Checklist de lançamentos', 'Marque o ajuste já lançado no TOTVS; o andamento fica salvo e pode ser retomado.'],
      ['Relatórios', 'Excel (resumo, ajustes, todas, por conta), PDF para anexar ao fechamento e CSV.'],
    ];
    items.forEach(([t, d], i) => {
      const x = 0.6 + (i % 2) * 4.5;
      const y = 1.6 + Math.floor(i / 2) * 1.65;
      s.addShape(pptx.ShapeType.roundRect, { x, y, w: 4.3, h: 1.5, fill: { color: SOFT }, line: { color: 'E4EBF5' }, rectRadius: 0.08 });
      s.addShape(pptx.ShapeType.rect, { x, y: y + 0.15, w: 0.07, h: 1.2, fill: { color: GOLD }, line: { color: GOLD } });
      s.addText(t, { x: x + 0.25, y: y + 0.1, w: 3.9, h: 0.4, fontFace: FONT, fontSize: 14, bold: true, color: NAVY });
      s.addText(d, { x: x + 0.25, y: y + 0.5, w: 3.9, h: 0.95, fontFace: FONT, fontSize: 11, color: INK, valign: 'top' });
    });
  }

  // 7 — Segurança e governança
  {
    const s = base('Segurança e governança', 'LGPD · uso responsável');
    s.addText(
      [
        'Processamento 100% no navegador: arquivos e dados não são enviados a servidores.',
        'O histórico fica salvo apenas no navegador do usuário e pode ser apagado a qualquer momento.',
        'Cálculo determinístico e auditável — o aplicativo não usa inteligência artificial para decidir valores.',
        'Revisão humana: o resultado é um apoio; quem lança no TOTVS é a Controladoria, após conferir os avisos.',
        'Dados minimizados: só número da operação, conta e saldo são usados.',
      ].map(t => ({ text: t, options: { bullet: true, breakLine: true } })),
      { x: 0.6, y: 1.6, w: 8.8, h: 3.2, fontFace: FONT, fontSize: 15, color: INK, valign: 'top', paraSpaceAfter: 10 },
    );
  }

  // 8 — Próximos passos
  {
    const s = base('Próximos passos', 'Validação e medição');
    s.addText(
      [
        'Validar com os extratos e relatórios reais de um fechamento completo.',
        'Estender a leitura a outros bancos (ex.: BTG), hoje tratados como “sem PDF para conferir”.',
        'Registrar o ganho real: tempo do fechamento antes ___ min  ·  depois ___ min (a preencher com medição própria).',
        'Definir responsáveis pela revisão e guarda dos relatórios exportados.',
      ].map(t => ({ text: t, options: { bullet: true, breakLine: true } })),
      { x: 0.6, y: 1.6, w: 8.8, h: 3.2, fontFace: FONT, fontSize: 15, color: INK, valign: 'top', paraSpaceAfter: 12 },
    );
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 5.625 - 0.08, w: 10, h: 0.08, fill: { color: NAVY2 }, line: { color: NAVY2 } });
  }

  return pptx.writeFile({ fileName: 'Apresentacao_Conferencia_Aplicacoes.pptx' });
}
