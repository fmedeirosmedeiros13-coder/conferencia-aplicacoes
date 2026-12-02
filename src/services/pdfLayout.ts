// Lógica pura (sem pdf.js) para reconstruir linhas a partir de itens de texto posicionados.
export interface PositionedItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Reconstrói as linhas visuais da página (ordenadas por posição, não pela ordem interna do PDF). */
export function pageToText(items: PositionedItem[]): string {
  const sorted = items.filter(i => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PositionedItem[][] = [];
  for (const item of sorted) {
    const line = lines[lines.length - 1];
    const tol = Math.max(2, (item.h || 8) * 0.5);
    if (line && Math.abs(line[0].y - item.y) <= tol) line.push(item);
    else lines.push([item]);
  }
  return lines
    .map(line => {
      line.sort((a, b) => a.x - b.x);
      let out = '';
      let prevEnd = -Infinity;
      for (const it of line) {
        const gap = it.x - prevEnd;
        out += (out && gap > 1 ? ' ' : '') + it.str.trim();
        prevEnd = it.x + it.w;
      }
      return out.replace(/\s+/g, ' ').trim();
    })
    .join('\n');
}

