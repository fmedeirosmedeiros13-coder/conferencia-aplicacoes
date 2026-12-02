import Papa from 'papaparse';
import Decimal from '../lib/decimal';
import { parseMoney, formatNumber } from '../lib/money';
import { normalizeHeader, opKey } from '../lib/text';
import type { DuplicatePolicy, OperationData, ParseResult, ParseWarning } from '../types';
import { readFileText } from './decode';

const OP_HEADERS = new Set(['operacao', 'num operacao', 'numero operacao', 'nr operacao', 'nro operacao', 'n operacao', 'cod operacao']);
const BALANCE_HEADERS = new Set(['sdo operacao', 'saldo operacao', 'saldo da operacao', 'sdo da operacao', 'saldo operacao atual']);

export interface TotvsParseOptions {
  duplicatePolicy?: DuplicatePolicy;
}

interface HeaderMatch {
  rowIndex: number;
  op: number;
  balance: number;
  account: number;
  labels: { operation: string; balance: string; account?: string };
}

/** Pontua a coluna de conta: C/C Padrão é a preferida; "banco"/"conta" são plano B. */
function accountScore(header: string): number {
  const compact = header.replace(/ /g, '');
  if (compact.includes('ccpadrao')) return 5;
  if (compact === 'cc') return 4;
  if (compact.includes('contacorrente')) return 3;
  if (compact.includes('conta') && !compact.includes('contabil')) return 2;
  if (compact.includes('banco')) return 1;
  return 0;
}

export function findHeader(rows: unknown[][]): HeaderMatch | null {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const norm = row.map(normalizeHeader);
    const op = norm.findIndex(c => OP_HEADERS.has(c));
    const balance = norm.findIndex(c => BALANCE_HEADERS.has(c));
    if (op === -1 || balance === -1) continue;

    let account = -1;
    let best = 0;
    norm.forEach((c, idx) => {
      const s = accountScore(c);
      if (s > best) {
        best = s;
        account = idx;
      }
    });

    return {
      rowIndex: i,
      op,
      balance,
      account,
      labels: {
        operation: String(row[op]).trim(),
        balance: String(row[balance]).trim(),
        account: account !== -1 ? String(row[account]).trim() : undefined,
      },
    };
  }
  return null;
}

/** Descobre o delimitador olhando a linha do cabeçalho (títulos acima confundem a autodetecção). */
function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    for (const d of [';', '\t', '|', ',']) {
      const cells = line.split(d).map(normalizeHeader);
      if (cells.some(c => OP_HEADERS.has(c)) && cells.some(c => BALANCE_HEADERS.has(c))) return d;
    }
  }
  return '';
}

/** Núcleo puro (testável): linhas já em matriz -> operações. */
export function parseTotvsRows(rows: unknown[][], source: string, options: TotvsParseOptions = {}, encoding?: string): ParseResult {
  const policy = options.duplicatePolicy ?? 'sum';
  const warnings: ParseWarning[] = [];
  const header = findHeader(rows);

  if (!header) {
    return {
      operations: [],
      warnings,
      meta: { source, rowsScanned: rows.length, encoding },
      error: 'Não encontrei o cabeçalho com as colunas "Operação" e "Sdo Operação". Confira se o relatório do TOTVS foi exportado com essas colunas.',
    };
  }

  const invalid: string[] = [];
  const noNumber: string[] = [];
  const raw: OperationData[] = [];
  let scanned = 0;

  for (let i = header.rowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const idRaw = String(row[header.op] ?? '').trim();
    const valueRaw = row[header.balance];
    const valueEmpty = valueRaw === undefined || valueRaw === null || String(valueRaw).trim() === '';
    if (!idRaw && valueEmpty) continue; // linha em branco
    scanned++;

    if (!idRaw) continue; // totais costumam vir sem nº de operação
    if (!/\d/.test(idRaw) || /^total/i.test(idRaw)) {
      noNumber.push(`linha ~${i + 1}: "${idRaw}"`);
      continue;
    }
    if (valueEmpty) continue;

    const value = parseMoney(valueRaw);
    if (!value) {
      invalid.push(`linha ~${i + 1}: op ${idRaw} → "${String(valueRaw).trim()}"`);
      continue;
    }

    const accountRaw = header.account !== -1 ? String(row[header.account] ?? '').trim() : '';
    raw.push({ id: idRaw.replace(/\.0+$/, ''), key: opKey(idRaw), value, origin: source, account: accountRaw || undefined });
  }

  // Duplicatas
  const grouped = new Map<string, OperationData[]>();
  for (const op of raw) {
    const list = grouped.get(op.key);
    if (list) list.push(op);
    else grouped.set(op.key, [op]);
  }

  const operations: OperationData[] = [];
  const dupDetails: string[] = [];
  for (const [, list] of grouped) {
    if (list.length === 1) {
      operations.push(list[0]);
      continue;
    }
    const values = list.map(o => formatNumber(o.value)).join(' · ');
    dupDetails.push(`${list[0].id} ×${list.length} (${values})`);
    const accounts = Array.from(new Set(list.map(o => o.account).filter((a): a is string => Boolean(a))));
    const account = accounts.length ? accounts.join(' / ') : undefined;
    if (policy === 'sum') {
      operations.push({ ...list[0], value: list.reduce((acc, o) => acc.plus(o.value), new Decimal(0)), account });
    } else if (policy === 'first') {
      operations.push({ ...list[0], account });
    } else {
      operations.push({ ...list[list.length - 1], account });
    }
  }

  if (dupDetails.length) {
    const label = policy === 'sum' ? 'valores somados' : policy === 'first' ? 'mantida a primeira linha' : 'mantida a última linha';
    warnings.push({
      severity: 'warning',
      message: `${dupDetails.length} operação(ões) aparecem mais de uma vez no TOTVS (${label}). Confira se não é linha repetida; a regra pode ser trocada em Configurações.`,
      details: dupDetails.slice(0, 30),
    });
  }
  if (invalid.length) {
    warnings.push({ severity: 'warning', message: `${invalid.length} linha(s) com "Sdo Operação" ilegível foram ignoradas.`, details: invalid.slice(0, 30) });
  }
  if (noNumber.length) {
    warnings.push({ severity: 'info', message: `${noNumber.length} linha(s) sem número de operação válido foram ignoradas (totais/títulos).`, details: noNumber.slice(0, 30) });
  }
  if (header.account === -1) {
    warnings.push({
      severity: 'warning',
      message: 'Não encontrei a coluna "C/C Padrão". Sem ela não dá para separar contas desconsideradas de BTG.',
    });
  }
  if (!operations.length) {
    return { operations, warnings, meta: { source, rowsScanned: scanned, encoding }, error: 'Cabeçalho encontrado, mas nenhuma linha de operação com saldo foi lida.' };
  }

  const accounts = Array.from(new Set(operations.flatMap(o => (o.account ? o.account.split(' / ') : []))));
  return {
    operations,
    warnings,
    meta: { source, rowsScanned: scanned, encoding, accounts, headerRow: header.rowIndex + 1, columns: header.labels },
  };
}

export function rowsFromText(text: string): unknown[][] {
  const delimiter = detectDelimiter(text);
  const parsed = Papa.parse<string[]>(text, { header: false, skipEmptyLines: true, delimiter });
  return parsed.data as unknown[][];
}

export interface LoadedTotvs {
  rows: unknown[][];
  encoding: string;
  /** Observação informativa (ex.: aba usada). */
  note?: string;
  error?: string;
}

/** Lê o arquivo para uma matriz de linhas (a interpretação das colunas é feita em parseTotvsRows). */
export async function loadTotvsFile(file: File): Promise<LoadedTotvs> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm') {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      if (!wb.SheetNames.length) return { rows: [], encoding: 'Excel', error: 'Planilha Excel vazia.' };

      // O relatório nem sempre está na primeira aba: usa a primeira que tiver o cabeçalho.
      let fallback: unknown[][] | null = null;
      for (const sheetName of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: '', raw: true });
        if (!rows.length) continue;
        if (!fallback) fallback = rows;
        if (findHeader(rows)) {
          return { rows, encoding: 'Excel', note: wb.SheetNames.length > 1 ? `Dados lidos da aba "${sheetName}".` : undefined };
        }
      }
      if (!fallback) return { rows: [], encoding: 'Excel', error: 'Planilha Excel vazia.' };
      return { rows: fallback, encoding: 'Excel' };
    }

    if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
      const { text, encoding } = await readFileText(file);
      const rows = rowsFromText(text);
      if (!rows.length) return { rows: [], encoding, error: 'Arquivo vazio.' };
      return { rows, encoding };
    }

    return { rows: [], encoding: '', error: 'Formato não suportado. Envie CSV, TXT, XLS ou XLSX.' };
  } catch (err) {
    console.error(err);
    return { rows: [], encoding: '', error: 'Não consegui abrir o arquivo. Ele pode estar corrompido ou protegido por senha.' };
  }
}

export async function parseTotvsFile(file: File, options: TotvsParseOptions = {}): Promise<ParseResult> {
  const loaded = await loadTotvsFile(file);
  if (loaded.error) return { operations: [], warnings: [], meta: { source: file.name, encoding: loaded.encoding }, error: loaded.error };
  const res = parseTotvsRows(loaded.rows, file.name, options, loaded.encoding);
  if (loaded.note) res.warnings.unshift({ severity: 'info', message: loaded.note });
  return res;
}

export function parseTotvsText(text: string, options: TotvsParseOptions = {}): ParseResult {
  const rows = rowsFromText(text);
  if (!rows.length) return { operations: [], warnings: [], meta: { source: 'Texto colado' }, error: 'Texto vazio.' };
  return parseTotvsRows(rows, 'Texto colado', options, 'texto');
}
