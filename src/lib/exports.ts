import type { Flag, TakeoffLine, TakeoffResult } from '../types';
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

export function sheetNumbersOf(flag: Flag): string {
  const seen: string[] = [];
  for (const loc of flag.locations ?? []) {
    const s = loc.sheet_number ?? `page ${loc.page}`;
    if (!seen.includes(s)) seen.push(s);
  }
  return seen.join(', ');
}

/** Flags that can go on an RFI log: they have a suggested RFI and are not resolved. */
export function rfiCandidates(flags: Flag[]): Flag[] {
  return flags.filter((f) => (f.suggested_rfi ?? '').trim() !== '' && f.status !== 'resolved');
}

/** Rows for the RFI log. The RFI number is left blank for the PM to fill in. */
export function rfiRows(flags: Flag[]): Cell[][] {
  const rows: Cell[][] = [RFI_HEADER];
  for (const f of [...flags].sort((a, b) => a.number - b.number)) {
    rows.push(['', f.number, sheetNumbersOf(f), (f.openings ?? []).join(', '), f.suggested_rfi ?? '', STATUS_LABEL[f.status]]);
  }
  return rows;
}

export function safeFileName(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'job';
}
