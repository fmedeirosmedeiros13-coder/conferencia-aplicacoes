import { describe, expect, it } from 'vitest';
import Papa from 'papaparse';
import { decodeBytes } from './decode';
import { parseTotvsRows, findHeader } from './parseTotvs';
import { mergeBankResults, parseBankPages, parseBankText } from './parseBank';
import { DEFAULT_SETTINGS, reconcile } from './reconcile';
import { pdfPagesInNode, readFixtureBytes, readFixtureText } from '../test/helpers';
import type { ParseResult } from '../types';

function totvsFromCsvFixture(name: string, policy: 'sum' | 'last' | 'first' = 'sum'): ParseResult {
  const { text, encoding } = readFixtureText(name);
  const rows = Papa.parse<string[]>(text, { skipEmptyLines: true, delimiter: ';' }).data;
  return parseTotvsRows(rows, name, { duplicatePolicy: policy }, encoding);
}

describe('decode', () => {
  it('lê CSV do TOTVS em Windows-1252 sem corromper "Operação"', () => {
    const r = decodeBytes(readFixtureBytes('totvs_aplicacoes.csv'));
    expect(r.encoding).toBe('Windows-1252');
    expect(r.text).toContain('Operação');
    expect(r.text).toContain('Sdo Operação');
  });
  it('reconhece UTF-8 com BOM', () => {
    const r = decodeBytes(readFixtureBytes('totvs_aplicacoes_utf8.csv'));
    expect(r.encoding).toBe('UTF-8');
    expect(r.text.startsWith('Rede')).toBe(true);
  });
});

describe('parseTotvsRows', () => {
  it('acha o cabeçalho com títulos acima e lê as colunas certas', () => {
    const res = totvsFromCsvFixture('totvs_aplicacoes.csv');
    expect(res.error).toBeUndefined();
    expect(res.meta.columns).toEqual({ operation: 'Operação', balance: 'Sdo Operação', account: 'C/C Padrão' });
    expect(res.meta.headerRow).toBe(5);
    expect(res.operations).toHaveLength(9); // 10 linhas - 1 duplicada colapsada
    expect(res.meta.accounts).toContain('BTG-ITAU');
  });
  it('soma duplicatas por padrão e avisa', () => {
    const res = totvsFromCsvFixture('totvs_aplicacoes.csv', 'sum');
    const dup = res.operations.find(o => o.key === '19716419')!;
    expect(dup.value.toFixed(2)).toBe('2500.00');
    expect(res.warnings.some(w => /mais de uma vez/.test(w.message))).toBe(true);
  });
  it('respeita a política "última linha"', () => {
    const dup = totvsFromCsvFixture('totvs_aplicacoes.csv', 'last').operations.find(o => o.key === '19716419')!;
    expect(dup.value.toFixed(2)).toBe('500.00');
  });
  it('ignora a linha de total e não a trata como operação', () => {
    const res = totvsFromCsvFixture('totvs_aplicacoes.csv');
    expect(res.operations.some(o => /total/i.test(o.id))).toBe(false);
  });
  it('aceita números nativos do Excel e id numérico', () => {
    const rows = [['Operação', 'C/C Padrão', 'Sdo Operação'], [19716412, 'BANES-01', 25054.609999999997]];
    const res = parseTotvsRows(rows, 'x.xlsx');
    expect(res.operations[0].id).toBe('19716412');
    expect(res.operations[0].value.toFixed(2)).toBe('25054.61');
  });
  it('erra com mensagem clara quando falta cabeçalho', () => {
    const res = parseTotvsRows([['a', 'b'], ['1', '2']], 'x.csv');
    expect(res.error).toMatch(/cabeçalho/);
  });
  it('avisa sobre valor ilegível sem derrubar o resto', () => {
    const rows = [['Operação', 'C/C Padrão', 'Sdo Operação'], ['111', 'A', 'xx'], ['222', 'A', '1,00']];
    const res = parseTotvsRows(rows, 'x.csv');
    expect(res.operations).toHaveLength(1);
    expect(res.warnings.some(w => /ilegível/.test(w.message))).toBe(true);
  });
  it('findHeader prefere C/C Padrão a outras colunas de conta', () => {
    const h = findHeader([['Banco', 'Operação', 'Conta Contábil', 'C/C Padrão', 'Sdo Operação']]);
    expect(h?.account).toBe(3);
  });
});

describe('parseBank', () => {
  it('lê o formato "OPERAÇÃO n" com saldo na página seguinte', async () => {
    const res = parseBankPages(await pdfPagesInNode('extrato_banestes_1.pdf'), 'extrato_banestes_1.pdf');
    expect(res.error).toBeUndefined();
    const byId = Object.fromEntries(res.operations.map(o => [o.id, o.value.toFixed(2)]));
    expect(byId).toEqual({
      '19716412': '25054.61',
      '19716413': '10000.00',
      '19716414': '1250600.00',
      '19716415': '4800.00',
    });
    expect(res.meta.mode).toContain('rótulo');
  });
  it('não deixa "data + número" solto roubar o saldo de outra operação', async () => {
    const res = parseBankPages(await pdfPagesInNode('extrato_banestes_1.pdf'), 'f.pdf');
    expect(res.operations.some(o => o.id === '9999999')).toBe(false);
    // no modo completo (comportamento do protótipo) o problema reaparece — por isso o padrão é "auto"
    const legacy = parseBankPages(await pdfPagesInNode('extrato_banestes_1.pdf'), 'f.pdf', { mode: 'both' });
    expect(legacy.operations.some(o => o.id === '9999999')).toBe(true);
  });
  it('lê o formato "data + número"', async () => {
    const res = parseBankPages(await pdfPagesInNode('extrato_banestes_2.pdf'), 'extrato_banestes_2.pdf');
    expect(res.operations.map(o => o.id).sort()).toEqual(['19716415', '19716419', '30000001']);
    expect(res.meta.mode).toContain('data');
  });
  it('não corta valor sem separador de milhar (bug do protótipo: 1250546,61 virava 546,61)', () => {
    const res = parseBankText('OPERAÇÃO 123456 SALDO BRUTO ATUAL 1250546,61');
    expect(res.operations[0].value.toFixed(2)).toBe('1250546.61');
  });
  it('funciona com acento decomposto (NFD) e minúsculas', () => {
    const text = 'Operação: 555666 saldo bruto atual 1.000,00'.normalize('NFD');
    const res = parseBankText(text);
    expect(res.operations[0]).toMatchObject({ id: '555666' });
  });
  it('avisa quando a operação não tem saldo legível', () => {
    const res = parseBankText('OPERAÇÃO 111111 sem saldo aqui OPERAÇÃO 222222 SALDO BRUTO ATUAL 5,00');
    expect(res.operations.map(o => o.id)).toEqual(['222222']);
    expect(res.warnings[0].details).toContain('111111');
  });
  it('PDF sem texto devolve erro explicativo', async () => {
    const res = parseBankPages(await pdfPagesInNode('extrato_digitalizado.pdf'), 'scan.pdf');
    expect(res.error).toMatch(/imagem|digitalizado/);
  });
  it('mescla PDFs: repetição igual é ignorada, conflito é avisado', () => {
    const a = parseBankText('OPERAÇÃO 111111 SALDO BRUTO ATUAL 10,00 OPERAÇÃO 222222 SALDO BRUTO ATUAL 20,00', 'a.pdf');
    const b = parseBankText('OPERAÇÃO 111111 SALDO BRUTO ATUAL 10,00 OPERAÇÃO 222222 SALDO BRUTO ATUAL 25,00', 'b.pdf');
    const m = mergeBankResults([a, b]);
    expect(m.operations).toHaveLength(2);
    expect(m.operations.find(o => o.id === '222222')!.value.toFixed(2)).toBe('25.00');
    expect(m.warnings.some(w => /saldos diferentes/.test(w.message))).toBe(true);
  });
});

describe('reconcile — cenário completo (dados sintéticos)', () => {
  it('aplica as regras de negócio do protótipo', async () => {
    const totvs = totvsFromCsvFixture('totvs_aplicacoes.csv').operations;
    const bank = mergeBankResults([
      parseBankPages(await pdfPagesInNode('extrato_banestes_1.pdf'), 'p1.pdf'),
      parseBankPages(await pdfPagesInNode('extrato_banestes_2.pdf'), 'p2.pdf'),
    ]).operations;

    const s = reconcile(totvs, bank, DEFAULT_SETTINGS);
    const row = (id: string) => s.rows.find(r => r.operationId === id)!;

    expect(row('19716412').status).toBe('ok');
    expect(row('19716413').status).toBe('ok');
    expect(row('19716419').status).toBe('ok'); // 2.000 + 500 somados = 2.500
    expect(row('19716414')).toMatchObject({ status: 'divergent' });
    expect(row('19716414').difference.toFixed(2)).toBe('53.39');
    expect(row('19716415').difference.toFixed(2)).toBe('-200.00');
    expect(row('30000001')).toMatchObject({ status: 'missing_totvs' });
    expect(row('30000001').difference.toFixed(2)).toBe('8888.88');

    expect(row('19716416').status).toBe('ignored');
    expect(row('19716417').status).toBe('ignored');
    expect(row('20000001').status).toBe('btg');
    expect(row('20000001').suspect).toBeFalsy();
    expect(row('19716418')).toMatchObject({ status: 'btg', suspect: true }); // conta Banestes sem par

    expect(s.counts).toEqual({ ok: 3, divergent: 2, missing_totvs: 1, ignored: 2, btg: 2 });
    expect(s.needsAdjustment).toBe(3);
    expect(s.adjustmentNet.toFixed(2)).toBe('8742.27'); // 53,39 − 200,00 + 8.888,88
    expect(s.adjustmentPositive.toFixed(2)).toBe('8942.27');
    expect(s.adjustmentNegative.toFixed(2)).toBe('-200.00');
    expect(s.suspects).toBe(1);
  });

  it('chave ignora zeros à esquerda e sufixo .0', () => {
    const totvs = parseTotvsRows([['Operação', 'C/C Padrão', 'Sdo Operação'], ['00123456.0', 'X', '100,00']], 't').operations;
    const bank = parseBankText('OPERAÇÃO 123456 SALDO BRUTO ATUAL 100,00').operations;
    expect(reconcile(totvs, bank).rows).toHaveLength(1);
    expect(reconcile(totvs, bank).rows[0].status).toBe('ok');
  });

  it('tolerância configurável', () => {
    const totvs = parseTotvsRows([['Operação', 'C/C Padrão', 'Sdo Operação'], ['111111', 'X', '100,00']], 't').operations;
    const bank = parseBankText('OPERAÇÃO 111111 SALDO BRUTO ATUAL 100,04').operations;
    expect(reconcile(totvs, bank, { ...DEFAULT_SETTINGS, tolerance: '0.01' }).rows[0].status).toBe('divergent');
    expect(reconcile(totvs, bank, { ...DEFAULT_SETTINGS, tolerance: '0.05' }).rows[0].status).toBe('ok');
  });

  it('lista de contas desconsideradas ignora espaços e caixa', () => {
    const totvs = parseTotvsRows([['Operação', 'C/C Padrão', 'Sdo Operação'], ['111111', 'banes - temp', '100,00']], 't').operations;
    const s = reconcile(totvs, [], { ...DEFAULT_SETTINGS, ignoredAccounts: ['BANES-TEMP'] });
    expect(s.rows[0].status).toBe('ignored');
  });
});
