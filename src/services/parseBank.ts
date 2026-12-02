import Decimal from '../lib/decimal';
import { parseMoney, formatNumber } from '../lib/money';
import { opKey } from '../lib/text';
import type { BankParseMode, OperationData, ParseResult, ParseWarning } from '../types';

export interface BankParseOptions {
  /** Mínimo de dígitos do nº da operação no modo "data + número". */
  minOpDigits?: number;
  mode?: BankParseMode;
}

interface Hit {
  index: number;
  id: string;
  via: 'label' | 'date';
}

// "OPERAÇÃO 123", "Operacao: 123", "OPERAÇÃO Nº 123"
const LABEL_RE = /OPERA(?:C|Ç)(?:A|Ã)O\s*(?:N[ºo°.]{0,2}\s*)?[:.\-]?\s*(\d+)/gi;

// Valor monetário: 25.054,61 | 1250546,61 | -1.234,56   (não começa no meio de outro número)
const MONEY = String.raw`(?<![\d.,])(-?\d{1,3}(?:\.\d{3})+,\d{2}|-?\d+,\d{2})`;
const BALANCE_RE = new RegExp(String.raw`SALDO\s+BRUTO\s+ATUAL[\s\S]{0,400}?` + MONEY, 'i');

const dateRe = (minDigits: number) => new RegExp(String.raw`\b\d{2}/\d{2}/\d{4}\s+(\d{${minDigits},})\b(?![.,]\d)`, 'g');

function collectHits(text: string, mode: BankParseMode, minDigits: number): { hits: Hit[]; used: string } {
  const labelHits: Hit[] = [];
  const dateHits: Hit[] = [];

  if (mode !== 'date') {
    for (const m of text.matchAll(LABEL_RE)) labelHits.push({ index: m.index ?? 0, id: m[1], via: 'label' });
  }
  if (mode !== 'label') {
    for (const m of text.matchAll(dateRe(minDigits))) dateHits.push({ index: m.index ?? 0, id: m[1], via: 'date' });
  }

  let chosen: Hit[];
  let used: string;
  if (mode === 'auto') {
    // Rótulo "OPERAÇÃO" é explícito; datas+números só entram quando não há nenhum rótulo,
    // para um número solto depois de uma data não "roubar" o saldo de outra operação.
    if (labelHits.length) {
      chosen = labelHits;
      used = 'rótulo "OPERAÇÃO"';
    } else {
      chosen = dateHits;
      used = 'data + número';
    }
  } else if (mode === 'label') {
    chosen = labelHits;
    used = 'rótulo "OPERAÇÃO"';
  } else if (mode === 'date') {
    chosen = dateHits;
    used = 'data + número';
  } else {
    chosen = [...labelHits, ...dateHits];
    used = 'rótulo + data (modo completo)';
  }

  chosen.sort((a, b) => a.index - b.index);

  // Mesma operação citada duas vezes em seguida (rótulo e data na mesma linha) = um só bloco.
  const merged: Hit[] = [];
  for (const h of chosen) {
    const prev = merged[merged.length - 1];
    if (prev && opKey(prev.id) === opKey(h.id) && h.index - prev.index < 120) continue;
    merged.push(h);
  }
  return { hits: merged, used };
}

/**
 * Lê as operações de um extrato (texto de PDF ou colado).
 * `pages` mantém a separação por página só para informar de onde cada operação veio.
 */
export function parseBankPages(pages: string[], source: string, options: BankParseOptions = {}): ParseResult {
  const minDigits = Math.max(1, options.minOpDigits ?? 6);
  const mode = options.mode ?? 'auto';

  const normalizedPages = pages.map(p => p.normalize('NFC'));
  const offsets: number[] = [];
  let text = '';
  for (const p of normalizedPages) {
    offsets.push(text.length);
    text += p + '\n';
  }
  const pageOf = (index: number): number => {
    let page = 1;
    for (let i = 0; i < offsets.length; i++) if (index >= offsets[i]) page = i + 1;
    return page;
  };

  const { hits, used } = collectHits(text, mode, minDigits);
  const warnings: ParseWarning[] = [];
  const meta = { source, pages: pages.length, mode: used };

  if (!hits.length) {
    return {
      operations: [],
      warnings,
      meta,
      error: 'Nenhuma operação encontrada. Esperado: "OPERAÇÃO 12345" ou "data + nº da operação", seguido de "SALDO BRUTO ATUAL". Se o PDF for uma imagem (digitalizado), o texto não pode ser lido.',
    };
  }

  const byKey = new Map<string, OperationData>();
  const withoutBalance: string[] = [];
  const conflicts: string[] = [];

  hits.forEach((hit, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].index : text.length;
    const segment = text.slice(hit.index, end);
    const m = segment.match(BALANCE_RE);
    if (!m) {
      withoutBalance.push(hit.id);
      return;
    }
    const value = parseMoney(m[1]);
    if (!value) {
      withoutBalance.push(hit.id);
      return;
    }
    const key = opKey(hit.id);
    const prev = byKey.get(key);
    if (prev && !prev.value.equals(value)) {
      conflicts.push(`${hit.id}: ${formatNumber(prev.value)} → ${formatNumber(value)} (mantido o último)`);
    }
    byKey.set(key, { id: hit.id, key, value, origin: source, page: pageOf(hit.index) });
  });

  const operations = Array.from(byKey.values());

  if (withoutBalance.length) {
    warnings.push({
      severity: 'warning',
      message: `${withoutBalance.length} operação(ões) citadas no extrato sem "SALDO BRUTO ATUAL" legível — não entraram na conferência.`,
      details: Array.from(new Set(withoutBalance)).slice(0, 30),
    });
  }
  if (conflicts.length) {
    warnings.push({ severity: 'warning', message: `${conflicts.length} operação(ões) repetidas no mesmo arquivo com saldos diferentes.`, details: conflicts.slice(0, 30) });
  }
  if (!operations.length) {
    return { operations, warnings, meta, error: 'As operações foram localizadas, mas nenhuma tinha "SALDO BRUTO ATUAL" legível.' };
  }
  return { operations, warnings, meta };
}

export function parseBankText(text: string, source = 'Texto colado', options: BankParseOptions = {}): ParseResult {
  return parseBankPages([text], source, options);
}

/**
 * Junta os extratos de vários arquivos. Mesma operação em arquivos diferentes:
 * valor igual = repetição inofensiva; valor diferente = vale o último arquivo da lista (e avisamos).
 */
export function mergeBankResults(results: ParseResult[]): { operations: OperationData[]; warnings: ParseWarning[] } {
  const byKey = new Map<string, OperationData>();
  const conflicts: string[] = [];
  let repeated = 0;

  for (const res of results) {
    for (const op of res.operations) {
      const prev = byKey.get(op.key);
      if (prev) {
        if (prev.value.equals(op.value)) repeated++;
        else
          conflicts.push(
            `${op.id}: ${prev.origin} (${formatNumber(prev.value)}) × ${op.origin} (${formatNumber(op.value)}) → usado ${op.origin}`,
          );
      }
      byKey.set(op.key, op);
    }
  }

  const warnings: ParseWarning[] = [];
  if (conflicts.length) {
    warnings.push({
      severity: 'warning',
      message: `${conflicts.length} operação(ões) aparecem em mais de um PDF com saldos diferentes. Foi usado o PDF mais abaixo na lista; remova o antigo se não for o caso.`,
      details: conflicts.slice(0, 30),
    });
  }
  if (repeated) warnings.push({ severity: 'info', message: `${repeated} operação(ões) repetidas entre PDFs com o mesmo saldo (contadas uma vez).` });
  return { operations: Array.from(byKey.values()), warnings };
}

export const sumOps = (ops: OperationData[]): Decimal => ops.reduce((acc, o) => acc.plus(o.value), new Decimal(0));
