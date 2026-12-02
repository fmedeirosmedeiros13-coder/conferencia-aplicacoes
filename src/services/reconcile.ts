import Decimal from '../lib/decimal';
import { formatAdjustment } from '../lib/money';
import { accountKey } from '../lib/text';
import type { AccountSummary, OperationData, ReconciliationRow, ReconciliationSummary, RowStatus, Settings } from '../types';

export const DEFAULT_SETTINGS: Settings = {
  ignoredAccounts: ['BANES-TEMP', 'BANES-PF', 'BANESAMALF'],
  tolerance: '0.01',
  duplicatePolicy: 'sum',
  minOpDigits: 6,
  bankParseMode: 'auto',
  bankAccountHint: 'BANES',
};

export const NO_ACCOUNT = '(sem conta)';

/**
 * Regra de negócio (herdada do protótipo, agora configurável):
 *  - O EXTRATO DO BANCO é a fonte da verdade.
 *  - Ajuste no TOTVS = saldo do extrato − saldo do TOTVS.
 *  - Operação só no extrato  -> incluir no TOTVS (ajuste = saldo do extrato).
 *  - Operação só no TOTVS    -> se a conta está na lista de desconsideradas: ignorar;
 *                               senão: tratar como BTG (não há PDF para conferir, sem ajuste).
 */
export function reconcile(totvsOps: OperationData[], bankOps: OperationData[], settings: Settings = DEFAULT_SETTINGS): ReconciliationSummary {
  const tolerance = new Decimal(settings.tolerance || '0.01');
  const ignored = new Set(settings.ignoredAccounts.map(accountKey));
  const hint = (settings.bankAccountHint || '').trim().toUpperCase();

  const totvsByKey = new Map<string, OperationData>();
  for (const op of totvsOps) totvsByKey.set(op.key, op);

  const rows: ReconciliationRow[] = [];
  const matched = new Set<string>();

  for (const bank of bankOps) {
    const totvs = totvsByKey.get(bank.key);
    if (totvs) {
      matched.add(bank.key);
      const diff = bank.value.minus(totvs.value);
      const within = diff.abs().lessThan(tolerance);
      rows.push({
        key: bank.key,
        operationId: bank.id,
        bankValue: bank.value,
        totvsValue: totvs.value,
        difference: within ? new Decimal(0) : diff,
        status: within ? 'ok' : 'divergent',
        account: totvs.account,
        origin: bank.origin,
        needsAdjustment: !within,
      });
    } else {
      rows.push({
        key: bank.key,
        operationId: bank.id,
        bankValue: bank.value,
        totvsValue: null,
        difference: bank.value,
        status: 'missing_totvs',
        origin: bank.origin,
        needsAdjustment: !bank.value.isZero(),
      });
    }
  }

  for (const totvs of totvsOps) {
    if (matched.has(totvs.key)) continue;
    const isIgnored = ignored.has(accountKey(totvs.account));
    const status: RowStatus = isIgnored ? 'ignored' : 'btg';
    rows.push({
      key: totvs.key,
      operationId: totvs.id,
      bankValue: null,
      totvsValue: totvs.value,
      difference: new Decimal(0),
      status,
      account: totvs.account,
      origin: totvs.account ? `C/C ${totvs.account}${isIgnored ? ' (desconsiderada)' : ' (BTG)'}` : isIgnored ? 'Desconsiderada' : 'Sem PDF Banestes',
      suspect: !isIgnored && !!hint && (totvs.account ?? '').toUpperCase().includes(hint),
      needsAdjustment: false,
    });
  }

  const counts: Record<RowStatus, number> = { ok: 0, divergent: 0, missing_totvs: 0, ignored: 0, btg: 0 };
  let adjustmentNet = new Decimal(0);
  let adjustmentPositive = new Decimal(0);
  let adjustmentNegative = new Decimal(0);
  let needsAdjustment = 0;
  let suspects = 0;
  let bankTotal = new Decimal(0);
  let totvsTotal = new Decimal(0);

  const accountMap = new Map<string, AccountSummary>();
  const touch = (acc: string): AccountSummary => {
    let s = accountMap.get(acc);
    if (!s) {
      s = { account: acc, operations: 0, bankTotal: new Decimal(0), totvsTotal: new Decimal(0), adjustment: new Decimal(0), pending: 0 };
      accountMap.set(acc, s);
    }
    return s;
  };

  for (const r of rows) {
    counts[r.status]++;
    if (r.suspect) suspects++;
    const s = touch(r.account || NO_ACCOUNT);
    s.operations++;
    if (r.bankValue) {
      bankTotal = bankTotal.plus(r.bankValue);
      s.bankTotal = s.bankTotal.plus(r.bankValue);
    }
    if (r.totvsValue) {
      totvsTotal = totvsTotal.plus(r.totvsValue);
      s.totvsTotal = s.totvsTotal.plus(r.totvsValue);
    }
    if (r.needsAdjustment) {
      needsAdjustment++;
      s.pending++;
      s.adjustment = s.adjustment.plus(r.difference);
      adjustmentNet = adjustmentNet.plus(r.difference);
      if (r.difference.greaterThan(0)) adjustmentPositive = adjustmentPositive.plus(r.difference);
      else adjustmentNegative = adjustmentNegative.plus(r.difference);
    }
  }

  const accounts = Array.from(new Set(rows.map(r => r.account).filter((a): a is string => Boolean(a)))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const byAccount = Array.from(accountMap.values()).sort((a, b) => {
    if (a.account === NO_ACCOUNT) return 1;
    if (b.account === NO_ACCOUNT) return -1;
    return a.account.localeCompare(b.account, 'pt-BR');
  });

  return { rows, counts, needsAdjustment, adjustmentNet, adjustmentPositive, adjustmentNegative, bankTotal, totvsTotal, accounts, byAccount, suspects };
}

export const adjustmentText = (r: ReconciliationRow): string => (r.status === 'ok' ? 'R$ 0,00' : formatAdjustment(r.difference));

/** Texto do que fazer no TOTVS para cada linha. */
export function instruction(r: ReconciliationRow): string {
  switch (r.status) {
    case 'ok':
      return 'Correto (sem ajuste)';
    case 'divergent':
      return r.difference.greaterThan(0) ? 'Somar no TOTVS' : 'Subtrair no TOTVS';
    case 'missing_totvs':
      return 'Incluir lançamento no TOTVS';
    case 'ignored':
      return 'Desconsiderada (aplicação anexada)';
    case 'btg':
      return r.suspect ? 'Conta Banestes sem par no extrato — verificar' : 'Tratada como BTG';
  }
}

export const STATUS_LABEL: Record<RowStatus, string> = {
  ok: 'Conciliada',
  divergent: 'Divergente',
  missing_totvs: 'Faltando no TOTVS',
  ignored: 'Desconsiderada',
  btg: 'BTG',
};
