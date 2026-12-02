/** minúsculas, sem acento, sem pontuação — para comparar cabeçalhos de planilha. */
export const normalizeHeader = (value: unknown): string =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Chave canônica de uma operação: remove espaços, sufixo ".0" que o Excel/CSV costuma deixar
 * e zeros à esquerda (mesma regra que o DFC usa para códigos de empresa).
 */
export function opKey(raw: unknown): string {
  let s = String(raw ?? '').trim();
  s = s.replace(/\.0+$/, '').replace(/\s+/g, '');
  if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, '');
  return s.toUpperCase();
}

/** Nome de conta comparável: sem espaços e em maiúsculas. */
export const accountKey = (v: string | undefined): string => (v ?? '').replace(/\s+/g, '').toUpperCase();

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Hash curto e estável (FNV-1a) — usado para identificar uma conferência pelos dados. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
