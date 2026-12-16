import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function asset(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}pdfjs/${path}`, window.location.href).href;
}

/**
 * Lets pdf.js read a local file piece by piece, so a 188 MB drawing set
 * is never read into memory all at once.
 */
class FileRangeTransport extends pdfjs.PDFDataRangeTransport {
  private file: File;
  constructor(file: File) {
    super(file.size, null);
    this.file = file;
  }
  requestDataRange(begin: number, end: number): void {
    this.file
      .slice(begin, end)
      .arrayBuffer()
      .then((buf) => this.onDataRange(begin, new Uint8Array(buf)));
  }
}

export function openPdf(file: File): Promise<PDFDocumentProxy> {
  return pdfjs.getDocument({
    range: new FileRangeTransport(file),
    disableAutoFetch: true,
    disableStream: true,
    rangeChunkSize: 1 << 20,
    cMapUrl: asset('cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts/'),
    wasmUrl: asset('wasm/'),
    iccUrl: asset('iccs/'),
  }).promise;
}

export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

/** Render options: undefined draws the PDF's own marks as pdf.js always has. hide leaves them out. */
export function annotationOptions(hide: boolean): { annotationMode?: number } {
  return hide ? { annotationMode: pdfjs.AnnotationMode.DISABLE } : {};
}
