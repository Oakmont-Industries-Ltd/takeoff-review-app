import type { DocumentRef } from '../types';

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function normalise(name: string): string {
  return baseName(name).toLowerCase().replace(/\.pdf$/, '').replace(/[^a-z0-9]+/g, '');
}

/** Finds which drawing file in the result a picked PDF belongs to, by its file name. */
export function matchPdf(fileName: string, documents: DocumentRef[]): string | null {
  const exact = documents.find((d) => baseName(d.file).toLowerCase() === baseName(fileName).toLowerCase());
  if (exact) return exact.id;
  const loose = documents.find((d) => normalise(d.file) === normalise(fileName));
  return loose ? loose.id : null;
}

export function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function isJson(file: File): boolean {
  return file.type === 'application/json' || /\.json$/i.test(file.name);
}
