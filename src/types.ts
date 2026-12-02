import Decimal from './lib/decimal';

export interface OperationData {
  /** Número da operação como veio no arquivo (para exibir). */
  id: string;
  /** Chave canônica (sem zeros à esquerda etc.) — usada no cruzamento. */
  key: string;
  value: Decimal;
  /** Arquivo/Fonte de onde veio. */
  origin?: string;
  /** C/C Padrão (somente TOTVS). */
  account?: string;
  /** Página do PDF (somente banco). */
  page?: number;
}

export type Severity = 'info' | 'warning' | 'error';

export interface ParseWarning {
  severity: Severity;
  message: string;
  /** Detalhes curtos (ex.: números de operação) para exibir em lista. */
  details?: string[];
}

export interface ParseMeta {
  source: string;
  rowsScanned?: number;
  pages?: number;
  encoding?: string;
  accounts?: string[];
  headerRow?: number;
  columns?: { operation: string; balance: string; account?: string };
  /** Modo usado para ler o extrato (rótulo OPERAÇÃO ou data + número). */
  mode?: string;
}

export interface ParseResult {
  operations: OperationData[];
  warnings: ParseWarning[];
  meta: ParseMeta;
  /** Mensagem fatal: nada foi lido. */
  error?: string;
}

export type DuplicatePolicy = 'sum' | 'last' | 'first';
export type BankParseMode = 'auto' | 'label' | 'date' | 'both';

export interface Settings {
  /** Contas do TOTVS que são "aplicação anexada" e devem ser desconsideradas. */
  ignoredAccounts: string[];
  /** Diferenças abaixo deste valor (R$) são consideradas conciliadas. */
  tolerance: string;
  /** O que fazer quando a mesma operação aparece mais de uma vez no TOTVS. */
  duplicatePolicy: DuplicatePolicy;
  /** Mínimo de dígitos do nº da operação no modo "data + número" do PDF. */
  minOpDigits: number;
  /** Como localizar as operações no texto do extrato. */
  bankParseMode: BankParseMode;
  /** Texto que identifica contas Banestes (para alertar contas sem par no extrato). */
  bankAccountHint: string;
}

export type RowStatus = 'ok' | 'divergent' | 'missing_totvs' | 'ignored' | 'btg';

export interface ReconciliationRow {
  key: string;
  operationId: string;
  bankValue: Decimal | null;
  totvsValue: Decimal | null;
  /** Ajuste a fazer no TOTVS (extrato − TOTVS). Zero quando não há ajuste. */
  difference: Decimal;
  status: RowStatus;
  account?: string;
  origin?: string;
  /** TOTVS sem par, conta parece Banestes e não está na lista de desconsideradas. */
  suspect?: boolean;
  /** Linha exige ajuste no TOTVS. */
  needsAdjustment: boolean;
}

export interface AccountSummary {
  account: string;
  operations: number;
  bankTotal: Decimal;
  totvsTotal: Decimal;
  adjustment: Decimal;
  pending: number;
}

export interface ReconciliationSummary {
  rows: ReconciliationRow[];
  counts: Record<RowStatus, number>;
  needsAdjustment: number;
  adjustmentNet: Decimal;
  adjustmentPositive: Decimal;
  adjustmentNegative: Decimal;
  bankTotal: Decimal;
  totvsTotal: Decimal;
  accounts: string[];
  byAccount: AccountSummary[];
  suspects: number;
}
