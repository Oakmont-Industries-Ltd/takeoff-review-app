import type { TakeoffLine, TakeoffResult } from '../types';
import type { LiveFlag } from './triage';
import { LINE_STATUS_LABEL, SCOPES, STATUS_LABEL, scopeLabel } from './labels';

export type Cell = string | number;

export const TAKEOFF_HEADER = [
  'Scope',
  'Item',
  'Category',
  'Size',
  'Rating',
  'Quantity',
  'Unit',
  'Status',
  'Openings',
  'Source sheet',
  'Source page',
  'Flags',
];

export function sortLinesByScope(lines: TakeoffLine[]): TakeoffLine[] {
  const order = (s: string) => {
    const i = SCOPES.indexOf(s as (typeof SCOPES)[number]);
    return i === -1 ? SCOPES.length : i;
  };
  return lines
    .map((l, i) => ({ l, i }))
    .sort((a, b) => order(a.l.scope) - order(b.l.scope) || a.i - b.i)
    .map((x) => x.l);
}

/** One row per takeoff line, grouped by scope, for the Excel export. */
export function takeoffRows(result: TakeoffResult): Cell[][] {
  const flagNumber = new Map(result.flags.map((f) => [f.id, f.number]));
  const rows: Cell[][] = [TAKEOFF_HEADER];
  for (const l of sortLinesByScope(result.takeoff_lines)) {
    rows.push([
      scopeLabel(l.scope),
      l.item,
      l.category ?? '',
      l.size ?? '',
      l.rating ?? '',
      l.quantity,
      l.unit,
      LINE_STATUS_LABEL[l.status] ?? l.status,
      (l.openings ?? []).join(', '),
      l.source?.sheet_number ?? '',
      l.source?.page ?? '',
      (l.flag_ids ?? []).map((id) => flagNumber.get(id) ?? id).join(', '),
    ]);
  }
  return rows;
}

/** Carried quantity per unit, for the scope totals. */
export function carriedTotals(lines: TakeoffLine[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const l of lines) {
    if (l.status !== 'carried') continue;
    totals[l.unit] = (totals[l.unit] ?? 0) + l.quantity;
  }
  return totals;
}

export const RFI_HEADER = ['RFI number', 'Flag number', 'Sheet number', 'Openings', 'Question', 'Status'];

export function sheetNumbersOf(flag: LiveFlag): string {
  const seen: string[] = [];
  for (const loc of flag.locations ?? []) {
    const s = loc.sheet_number ?? `page ${loc.page}`;
    if (!seen.includes(s)) seen.push(s);
  }
  return seen.join(', ');
}

/**
 * Flags for the RFIs page: every flag marked "Needs RFI" or "RFI sent", plus open flags with a
 * suggested RFI. A flag is never dropped because it has no drafted question.
 */
export function rfiCandidates<T extends LiveFlag>(flags: T[]): T[] {
  return flags.filter(
    (f) => f.status === 'needs_rfi' || f.status === 'rfi_sent' || (f.status !== 'resolved' && hasDraftedQuestion(f)),
  );
}

/** True when the agent drafted a question for the architect. */
export function hasDraftedQuestion(f: LiveFlag): boolean {
  return (f.suggested_rfi ?? '').trim() !== '';
}

/** Rows for the RFI log. The RFI number is left blank for the PM to fill in. */
export function rfiRows(flags: LiveFlag[]): Cell[][] {
  const rows: Cell[][] = [RFI_HEADER];
  for (const f of [...flags].sort((a, b) => a.number - b.number)) {
    rows.push(['', f.number, sheetNumbersOf(f), (f.openings ?? []).join(', '), rfiQuestion(f), STATUS_LABEL[f.status]]);
  }
  return rows;
}

/** The question for the RFI log: the suggested RFI, or the flag's title when no question was drafted. */
export function rfiQuestion(f: LiveFlag): string {
  return hasDraftedQuestion(f) ? f.suggested_rfi!.trim() : f.title;
}

/** Today's date on this computer as YYYY-MM-DD, for file names. Not UTC, so an evening export gets today's date. */
export function localDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function safeFileName(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'job';
}
