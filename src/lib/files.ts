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

export const NO_JSON_MESSAGE = "No result.json was picked. Pick the job's result.json together with its drawing PDFs.";

/** Why a job could not be opened. Only "format" means the result file failed the schema check. */
/** Why a job could not be opened. "running": no result file yet, but run_status.json says a run is going. */
export type OpenFailure = 'no-json' | 'format' | 'error' | 'running';

/** Heading and first line shown above the list of problems. */
export function failureText(kind: OpenFailure | undefined): { heading: string; intro: string | null } {
  switch (kind) {
    case 'format':
      return { heading: "This file can't be opened", intro: 'The result file does not match the expected format. Here is what is wrong:' };
    case 'no-json':
      return { heading: 'Nothing to open yet', intro: null };
    default:
      return { heading: "The job can't be opened", intro: null };
  }
}

/** Splits picked files into result files, PDFs and anything else. */
export function sortPicked<T extends { name: string; type: string }>(files: T[]) {
  const json = (f: T) => f.type === 'application/json' || /\.json$/i.test(f.name);
  const pdf = (f: T) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  return {
    jsons: files.filter(json),
    pdfs: files.filter(pdf),
    others: files.filter((f) => !json(f) && !pdf(f)),
  };
}
