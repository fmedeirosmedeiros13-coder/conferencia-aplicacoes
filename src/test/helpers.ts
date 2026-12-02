import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodeBytes } from '../services/decode';
import { pageToText, type PositionedItem } from '../services/pdfLayout';

export const fixture = (name: string) => resolve(__dirname, '../../fixtures', name);
export const readFixtureBytes = (name: string) => new Uint8Array(readFileSync(fixture(name)));
export const readFixtureText = (name: string) => decodeBytes(readFixtureBytes(name));

/** Extrai o texto de um PDF no Node (mesma lógica de layout usada no navegador). */
export async function pdfPagesInNode(name: string): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: readFixtureBytes(name), useSystemFonts: true, verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      items.push({ str: raw.str, x: raw.transform[4], y: raw.transform[5], w: raw.width, h: raw.height });
    }
    pages.push(pageToText(items));
  }
  await doc.destroy();
  return pages;
}
