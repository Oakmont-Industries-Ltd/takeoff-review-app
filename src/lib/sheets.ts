import type { Sheet, TakeoffResult } from '../types';

export const SHEET_TITLE_MAX = 40;

/** Cuts a title to about max characters, at a space if one is close, and adds "…". */
export function shortTitle(title: string | undefined, max = SHEET_TITLE_MAX): string {
  const t = (title ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space >= max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:/\-]+$/, '')}…`;
}

/** The sheet number, or "Page N" when the sheet has no number. */
export function sheetName(sheet: Pick<Sheet, 'sheet_number' | 'page'> | undefined, page: number): string {
  const n = sheet?.sheet_number?.trim();
  return n ? n : `Page ${sheet?.page ?? page}`;
}

/** Short label for lists ("A3.5 FLOOR PLAN LEVEL 3") and the full title for hover. */
export function sheetLabel(sheet: Pick<Sheet, 'sheet_number' | 'page' | 'title'> | undefined, page: number): { text: string; full: string } {
  const name = sheetName(sheet, page);
  const full = (sheet?.title ?? '').replace(/\s+/g, ' ').trim();
  return { text: full ? `${name}  ${shortTitle(full)}` : name, full: full ? `${name}  ${full}` : name };
}

export function findSheet(result: TakeoffResult, documentId: string, page: number): Sheet | undefined {
  return (result.sheets ?? []).find((s) => s.document_id === documentId && s.page === page);
}
