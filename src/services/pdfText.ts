// Navegador apenas. Usa a build "legacy" do pdf.js (funciona em Chrome/Edge corporativos mais antigos)
// e embute o worker no bundle, para o app rodar offline e até por duplo clique (file://).
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline';
import { pageToText, type PositionedItem } from './pdfLayout';

let workerReady = false;
function ensureWorker() {
  if (workerReady) return;
  pdfjsLib.GlobalWorkerOptions.workerPort = new PdfWorker();
  workerReady = true;
}

export async function extractPdfPages(file: Blob): Promise<string[]> {
  ensureWorker();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pages: string[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const items: PositionedItem[] = [];
      for (const raw of content.items) {
        if (!('str' in raw)) continue;
        items.push({ str: raw.str, x: raw.transform[4], y: raw.transform[5], w: raw.width, h: raw.height });
      }
      pages.push(pageToText(items));
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  return pages;
}
