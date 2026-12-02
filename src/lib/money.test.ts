import { describe, expect, it } from 'vitest';
import { formatAdjustment, parseMoney, toPlainBR } from './money';
import Decimal from './decimal';

const p = (v: unknown) => parseMoney(v)?.toFixed(2) ?? null;

describe('parseMoney', () => {
  it('lê formatos brasileiros', () => {
    expect(p('25.054,61')).toBe('25054.61');
    expect(p('1250546,61')).toBe('1250546.61');
    expect(p('R$ 1.234,56')).toBe('1234.56');
    expect(p('0,5')).toBe('0.50');
    expect(p('1.234.567')).toBe('1234567.00');
  });
  it('lê formatos americanos e números do Excel', () => {
    expect(p('1,234.56')).toBe('1234.56');
    expect(p('1234.56')).toBe('1234.56');
    expect(p(25054.609999999997)).toBe('25054.61');
    expect(p(10)).toBe('10.00');
  });
  it('lê negativos de várias formas', () => {
    expect(p('-1.234,56')).toBe('-1234.56');
    expect(p('(1.234,56)')).toBe('-1234.56');
    expect(p('1.234,56-')).toBe('-1234.56');
    expect(p('100,00D')).toBe('-100.00');
  });
  it('rejeita lixo', () => {
    expect(p('')).toBeNull();
    expect(p('abc')).toBeNull();
    expect(p('Sdo Operação')).toBeNull();
    expect(p(null)).toBeNull();
    expect(p(NaN)).toBeNull();
  });
  it('formata ajustes com sinal', () => {
    expect(formatAdjustment(new Decimal('1234.5'))).toMatch(/^\+ R\$\s1\.234,50$/);
    expect(formatAdjustment(new Decimal('-200'))).toMatch(/^- R\$\s200,00$/);
    expect(formatAdjustment(new Decimal('0.001'))).toBe('R$ 0,00');
    expect(toPlainBR(new Decimal('1234.5'))).toBe('1234,50');
  });
});
