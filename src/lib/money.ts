import Decimal from './decimal';

/**
 * Converte o conteúdo de uma célula (número do Excel ou texto de CSV/PDF) em Decimal.
 * Aceita: "1.234,56" · "1234,56" · "1,234.56" · "1234.56" · "R$ 1.234,56" · "(1.234,56)" · "1.234,56-" · "-1.234,56"
 * Retorna null quando não for um valor monetário válido.
 */
export function parseMoney(raw: unknown): Decimal | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    // toDecimalPlaces elimina ruído binário (25054.609999999997 -> 25054.61)
    return new Decimal(raw).toDecimalPlaces(6);
  }

  let s = String(raw)
    .replace(/[   ]/g, ' ')
    .trim();
  if (!s) return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/R\$|BRL/gi, '').replace(/\s+/g, '');
  if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  // D/C (débito/crédito) no final: "100,00D" -> negativo
  if (/[DC]$/i.test(s)) {
    if (/D$/i.test(s)) negative = !negative;
    s = s.slice(0, -1);
  }
  if (!s || !/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let normalized: string;

  if (lastDot !== -1 && lastComma !== -1) {
    // Os dois separadores: o que aparece por último é o decimal.
    if (lastComma > lastDot) normalized = s.replace(/\./g, '').replace(',', '.');
    else normalized = s.replace(/,/g, '');
  } else if (lastComma !== -1) {
    // Só vírgula: formato brasileiro (decimal). Mais de uma vírgula = milhar americano.
    normalized = (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot !== -1) {
    const dots = (s.match(/\./g) || []).length;
    const afterLast = s.length - lastDot - 1;
    const beforeFirst = s.indexOf('.');
    // "1.234" ou "1.234.567" -> milhar (contexto brasileiro). "1234.56" -> decimal.
    if (dots > 1 || (afterLast === 3 && beforeFirst >= 1 && beforeFirst <= 3)) normalized = s.replace(/\./g, '');
    else normalized = s;
  } else {
    normalized = s;
  }

  try {
    const d = new Decimal(normalized);
    if (d.isNaN()) return null;
    return negative ? d.negated() : d;
  } catch {
    return null;
  }
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatBRL = (v: Decimal | number | string): string => brl.format(new Decimal(v).toNumber());
export const formatNumber = (v: Decimal | number | string): string => num.format(new Decimal(v).toNumber());

/** "+ R$ 1.234,56" / "- R$ 1.234,56" / "R$ 0,00" */
export function formatAdjustment(v: Decimal): string {
  if (v.abs().lessThan(0.005)) return 'R$ 0,00';
  const body = formatBRL(v.abs());
  return v.greaterThan(0) ? `+ ${body}` : `- ${body}`;
}

/** Valor para colar no TOTVS / Excel brasileiro: "1234,56" (sem milhar, vírgula decimal). */
export const toPlainBR = (v: Decimal): string => v.toFixed(2).replace('.', ',');
