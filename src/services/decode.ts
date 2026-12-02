export interface DecodedText {
  text: string;
  encoding: string;
}

/**
 * Exportações do TOTVS/Datasul costumam sair em ISO-8859-1 / Windows-1252.
 * Ler isso como UTF-8 corrompe "Operação" e o cabeçalho deixa de ser reconhecido,
 * então tentamos UTF-8 estrito e caímos para Windows-1252.
 */
export function decodeBytes(input: ArrayBuffer | Uint8Array): DecodedText {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16' };
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: text.replace(/^﻿/, ''), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'Windows-1252' };
  }
}

export async function readFileText(file: Blob): Promise<DecodedText> {
  return decodeBytes(await file.arrayBuffer());
}
