// Optional files the takeoff tools may put in a job folder next to result.json:
//   <job>_summary.json            the building summary from job_summary.py
//   drawings_by_sheet/_index.csv  sheet number and title for every page, from name_sheets.py
// A folder without them opens exactly as before. Nothing here changes the result file.
import type { DocumentRef, TakeoffResult } from '../types';
import type { FolderItem } from './folder';
import { shortTitle } from './sheets';

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const depth = (p: string) => p.split('/').length - 1;

export const SHEET_INDEX_PATH = 'drawings_by_sheet/_index.csv';

export const isSummaryName = (name: string) => /_summary\.json$/i.test(baseName(name));
export const isSheetIndexPath = (path: string) => path.replace(/\\/g, '/').toLowerCase().endsWith(SHEET_INDEX_PATH.toLowerCase());

/** The building summary at the top of the folder. "<job id>_summary.json" wins, then the newest. */
export function findSummaryFile(items: FolderItem[], jobId: string): FolderItem | null {
  const top = items.filter((i) => depth(i.path) === 0 && isSummaryName(i.path));
  if (!top.length) return null;
  const own = top.find((i) => i.path.toLowerCase() === `${jobId}_summary.json`.toLowerCase());
  if (own) return own;
  return [...top].sort((a, b) => b.file.lastModified - a.file.lastModified || a.path.localeCompare(b.path))[0];
}

/** drawings_by_sheet/_index.csv, nearest the top of the folder. */
export function findSheetIndexFile(items: FolderItem[]): FolderItem | null {
  const all = items.filter((i) => isSheetIndexPath(i.path));
  return all.sort((a, b) => depth(a.path) - depth(b.path))[0] ?? null;
}

// ---------------------------------------------------------------------------
// Building summary
// ---------------------------------------------------------------------------
export type Cell = number | string;

export interface LineTags {
  line_ids: string[];
  matched_by?: string | null;
  scope: string;
  kind: 'frame' | 'door';
  part?: string;
  description: string;
  quantity?: Cell;
  tags: string[];
  tag_text: string;
}

export interface JobSummary {
  schema_version: string;
  job: { id: string; name: string };
  made_on: string;
  result_file?: string | null;
  result_run?: string | null;
  building: {
    parts: { part: string; levels: string[]; text: string }[];
    towers?: string[];
    towers_text?: string;
    levels: string[];
    totals: { item: string; parkade: Cell; common: Cell; suite: Cell; total: Cell; note?: string }[];
    suites_by_type?: { unit_type: string; suites: number }[];
    floors: {
      level: string;
      parts: string;
      suites: number;
      door_openings: number;
      plan: string;
      typical: string;
      sheets_disagree: string;
    }[];
  };
  takeoff_line_tags: LineTags[];
  tags_by_level: {
    level: string;
    part: string;
    tag: string;
    door_type: Cell;
    opening_type?: string;
    config?: string;
    scope?: string;
    count: number;
  }[];
  door_types_by_level: {
    levels: string[];
    rows: { part: string; door_type: string; counts: Record<string, number>; total: number }[];
    level_totals: Record<string, number>;
    total: number;
  };
  unit_types: {
    types: string[];
    levels: string[];
    rows: { level: string; counts: Record<string, number>; total: number }[];
    type_totals: Record<string, number>;
    total: number;
    doors_per_unit: {
      unit_type: string;
      as_read?: string;
      suites: Cell;
      by_tag?: string;
      doors_per_unit: Cell;
      doors_in_all_suites: Cell;
    }[];
  };
  check: { passed: number; failed: number; ok: boolean; failures: { area: string; item: string; expected: Cell; counted: Cell }[] };
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isArr = Array.isArray;

/** Reads <job>_summary.json. Only checks what the Building tab and the Takeoff tags need. */
export function parseSummary(text: string): Parsed<JobSummary> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'It is not a readable JSON file.' };
  }
  if (!isObj(data)) return { ok: false, problem: 'It is not a building summary.' };
  if (data.schema_version !== '0.1') return { ok: false, problem: 'It was made for another version of this app.' };
  const b = data.building;
  const d = data.door_types_by_level;
  const u = data.unit_types;
  const c = data.check;
  if (
    !isObj(b) ||
    !isArr(b.parts) ||
    !isArr(b.totals) ||
    !isArr(b.floors) ||
    !isArr(b.levels) ||
    !isArr(data.takeoff_line_tags) ||
    !isArr(data.tags_by_level) ||
    !isObj(d) ||
    !isArr(d.rows) ||
    !isArr(d.levels) ||
    !isObj(u) ||
    !isArr(u.rows) ||
    !isArr(u.types) ||
    !isArr(u.doors_per_unit) ||
    !isObj(c) ||
    typeof c.passed !== 'number' ||
    typeof c.failed !== 'number'
  ) {
    return { ok: false, problem: 'Parts of the building summary are missing.' };
  }
  for (const t of data.takeoff_line_tags as unknown[]) {
    if (!isObj(t) || !isArr(t.line_ids) || !isArr(t.tags)) return { ok: false, problem: 'Parts of the building summary are missing.' };
  }
  return { ok: true, value: data as unknown as JobSummary };
}

/** True when the summary's line ids were taken from the result file that is open. */
export function summaryFitsRun(summary: JobSummary, result: TakeoffResult): boolean {
  return !summary.result_run || summary.result_run === result.run.id;
}

/**
 * Door tags for each takeoff line id: "P101, P102" for frames and doors, "Tag 3" for suite lines.
 * Empty when the summary was made from another run, because its line ids would point at other lines.
 */
export function doorTagsByLine(summary: JobSummary, result: TakeoffResult): Map<string, string> {
  const out = new Map<string, string[]>();
  if (!summaryFitsRun(summary, result)) return new Map();
  for (const t of summary.takeoff_line_tags) {
    const isSuite = t.part === 'Suites' || t.matched_by === 'suite tag in the line';
    const words = isSuite ? t.tags.map((x) => `Tag ${x}`) : t.tags;
    for (const id of t.line_ids) {
      const list = out.get(id) ?? [];
      for (const w of words) if (!list.includes(w)) list.push(w);
      out.set(id, list);
    }
  }
  return new Map(Array.from(out.entries()).map(([id, list]) => [id, list.join(', ')]));
}

// ---------------------------------------------------------------------------
// Sheet index
// ---------------------------------------------------------------------------
export interface SheetIndexEntry {
  file: string;
  page: number;
  sheetNumber: string;
  title: string;
  unknown: boolean;
}

/** Splits CSV text into rows. Handles quotes, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/**
 * Reads drawings_by_sheet/_index.csv by column name. The sheet_number and title columns are blank for
 * an Unknown page. An index written before those columns existed falls back to what was read, for
 * pages not marked Unknown.
 */
export function parseSheetIndex(text: string): Parsed<SheetIndexEntry[]> {
  const rows = parseCsv(text);
  if (!rows.length) return { ok: false, problem: 'The sheet index is empty.' };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  const fileCol = col('source_file');
  const pageCol = col('source_page');
  if (fileCol < 0 || pageCol < 0) return { ok: false, problem: 'The sheet index has no source_file or source_page column.' };
  const snCol = col('sheet_number');
  const tiCol = col('title');
  const unCol = col('unknown');
  const snRead = col('sheet_number_read');
  const tiRead = col('title_read');
  const out: SheetIndexEntry[] = [];
  for (const r of rows.slice(1)) {
    const page = Number(r[pageCol]);
    if (!r[fileCol] || !Number.isInteger(page) || page < 1) continue;
    const unknown = unCol >= 0 && (r[unCol] ?? '').trim().toLowerCase() === 'yes';
    let sheetNumber = snCol >= 0 ? (r[snCol] ?? '').trim() : '';
    let title = tiCol >= 0 ? (r[tiCol] ?? '').trim() : '';
    if (snCol < 0 && !unknown) {
      sheetNumber = snRead >= 0 ? (r[snRead] ?? '').trim() : '';
      title = tiRead >= 0 ? (r[tiRead] ?? '').trim() : '';
    }
    if (unknown) {
      sheetNumber = '';
      title = '';
    }
    out.push({ file: r[fileCol].trim(), page, sheetNumber, title, unknown: unknown || !sheetNumber });
  }
  return { ok: true, value: out };
}

/** Drawing file id, then page, to its index entry. A PDF is matched by its file name. */
export type SheetLookup = Map<string, Map<number, SheetIndexEntry>>;

export function sheetLookup(entries: SheetIndexEntry[], documents: DocumentRef[]): SheetLookup {
  const byFile = new Map<string, SheetIndexEntry[]>();
  for (const e of entries) {
    const k = baseName(e.file).toLowerCase();
    if (!byFile.has(k)) byFile.set(k, []);
    byFile.get(k)!.push(e);
  }
  const out: SheetLookup = new Map();
  for (const d of documents) {
    const list = byFile.get(baseName(d.file).toLowerCase());
    if (!list) continue;
    const pages = new Map<number, SheetIndexEntry>();
    for (const e of list) if (!pages.has(e.page)) pages.set(e.page, e);
    out.set(d.id, pages);
  }
  return out;
}

/** "A2.01 LEVEL 2 FLOOR PLAN" (title cut to about 40 characters), "Sheet not known", or null when the index has no row. */
export function indexSheetText(lookup: SheetLookup | null, docId: string, page: number): { text: string; full: string } | null {
  const e = lookup?.get(docId)?.get(page);
  if (!e) return null;
  if (e.unknown) return { text: 'Sheet not known', full: 'The sheet number and title on this page could not be read for sure' };
  const full = [e.sheetNumber, e.title].filter(Boolean).join('  ');
  return { text: [e.sheetNumber, shortTitle(e.title)].filter(Boolean).join('  '), full };
}

/** "Page 12, A2.01 LEVEL 2 FLOOR PLAN": the page number with the index's sheet next to it. */
export function pageWithSheet(lookup: SheetLookup | null, docId: string, page: number): { text: string; full: string } | null {
  const s = indexSheetText(lookup, docId, page);
  if (!s) return null;
  return { text: `Page ${page}, ${s.text}`, full: `Page ${page}, ${s.full}` };
}
