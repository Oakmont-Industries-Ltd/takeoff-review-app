import type { DocumentRef, DrawingSet, Score } from '../types';

/** True when a value is missing or only spaces. */
export function isBlank(value: string | null | undefined): value is null | undefined | '' {
  return value == null || String(value).trim() === '';
}

/** "Nov 16, 2018". Gives back the text as it is if it is not a date. */
export function formatDate(value?: string | null): string {
  if (isBlank(value)) return '';
  const v = value.trim();
  const d = new Date(v.length === 10 ? `${v}T12:00:00` : v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/**
 * The text for the "Drawing set" line. Blank parts are left out, so there is never a stray comma.
 * "IFT, issued Oct 24, 2022", or "issued Nov 16, 2018", or the drawing file names if there is no name or date.
 */
export function drawingSetText(set: DrawingSet | undefined, documents: DocumentRef[] = []): string {
  const name = isBlank(set?.name) ? '' : set!.name!.trim();
  const date = formatDate(set?.issue_date);
  const parts = [name, date ? `issued ${date}` : ''].filter(Boolean);
  if (parts.length) return parts.join(', ');
  return documents
    .map((d) => (isBlank(d.file) ? '' : baseName(d.file.trim())))
    .filter(Boolean)
    .join(', ');
}

export type ScoreKind = 'items' | 'quantity' | 'rule';

/** Sorts a score's basis into item, quantity or rule-adjusted. Anything else keeps its own name. */
export function basisKind(basis: string): ScoreKind | string {
  const b = (basis ?? '').trim().toLowerCase();
  if (/rule/.test(b)) return 'rule';
  if (/^items?$|^item[ _-]?count$|^count$/.test(b)) return 'items';
  if (/^quantit(y|ies)$|^qty$/.test(b)) return 'quantity';
  return b || 'other';
}

export interface ScoreRow {
  scope: string;
  items?: number;
  quantity?: number;
  rule?: number;
  /** Any other basis, keyed by its name. */
  other: Record<string, number>;
  flagged?: number;
  missed?: number;
  answerKey?: string;
}

export interface ScoreTable {
  rows: ScoreRow[];
  hasRule: boolean;
  /** Other basis names, in the order they first appear. */
  otherBases: string[];
}

/**
 * One row per scope. Some files give one score per scope,
 * others give one per scope and basis (items and quantity on separate entries).
 */
export function scoreTable(scores: Score[] | undefined): ScoreTable {
  const rows: ScoreRow[] = [];
  const byScope = new Map<string, ScoreRow>();
  const otherBases: string[] = [];
  let hasRule = false;
  for (const sc of scores ?? []) {
    let row = byScope.get(sc.scope);
    if (!row) {
      row = { scope: sc.scope, other: {} };
      byScope.set(sc.scope, row);
      rows.push(row);
    }
    const kind = basisKind(sc.basis);
    if (kind === 'items' || kind === 'quantity' || kind === 'rule') {
      if (row[kind] === undefined) row[kind] = sc.match_pct;
      if (kind === 'rule') hasRule = true;
    } else {
      if (row.other[kind] === undefined) row.other[kind] = sc.match_pct;
      if (!otherBases.includes(kind)) otherBases.push(kind);
    }
    if (row.flagged === undefined && sc.flagged !== undefined) row.flagged = sc.flagged;
    if (row.missed === undefined && sc.missed !== undefined) row.missed = sc.missed;
    if (row.answerKey === undefined && !isBlank(sc.answer_key)) row.answerKey = sc.answer_key;
  }
  return { rows, hasRule, otherBases };
}
