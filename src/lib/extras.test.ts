import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  doorTagsByLine,
  findSheetIndexFile,
  findSummaryFile,
  indexSheetText,
  pageWithSheet,
  parseCsv,
  parseSheetIndex,
  parseSummary,
  sheetLookup,
  summaryFitsRun,
  type JobSummary,
} from './extras';
import { checkLine, tagLevels, BUILDING_SECTIONS } from './building';
import { fromInputFiles, type FolderItem } from './folder';
import { demoJob } from './testdata';
import type { DocumentRef } from '../types';

// Invented data only. This repo is public.
const item = (path: string, lastModified = 0, text = 'x'): FolderItem => ({
  path,
  file: new File([text], path.split('/').pop()!, { lastModified }),
});

export function madeUpSummary(runId: string | null = 'run-1'): JobSummary {
  return {
    schema_version: '0.1',
    job: { id: 'sample-job', name: 'Sample Job' },
    made_on: '2026-01-15',
    result_file: 'result.json',
    result_run: runId,
    building: {
      parts: [
        { part: 'Parkade', levels: ['P1'], text: 'P1 (1 levels)' },
        { part: 'Suite floors', levels: ['L2', 'L3'], text: 'L2 to L3 (2 levels)' },
      ],
      towers: [],
      towers_text: 'Tower not shown in the drawings read',
      levels: ['P1', 'L2', 'L3'],
      totals: [
        { item: 'Door openings', parkade: 4, common: 0, suite: 12, total: 16, note: '' },
        { item: 'Hardware pieces', parkade: 'TBC', common: 'TBC', suite: 'TBC', total: 'TBC', note: 'No workbook for this' },
      ],
      suites_by_type: [{ unit_type: 'A', suites: 4 }],
      floors: [{ level: 'L2', parts: 'Suites', suites: 2, door_openings: 6, plan: 'sheet X2.2', typical: 'own plan, sheet X2.2', sheets_disagree: 'No' }],
    },
    takeoff_line_tags: [
      { line_ids: ['L001'], matched_by: 'workbook row', scope: 'parkade_frames_doors', kind: 'frame', description: 'CIP', tags: ['X101', 'X102'], tag_text: 'X101, X102' },
      { line_ids: ['L002', 'L005'], matched_by: 'workbook row', scope: 'common_frames_doors', kind: 'door', description: 'HM', tags: ['X201'], tag_text: 'X201' },
      { line_ids: ['L009'], matched_by: 'suite tag in the line', scope: 'suite_frames_doors', kind: 'door', part: 'Suites', description: 'Bedroom', tags: ['3'], tag_text: 'Tag 3' },
      { line_ids: [], matched_by: null, scope: 'parkade_frames_doors', kind: 'door', description: 'Not matched', tags: ['X999'], tag_text: 'X999' },
    ],
    tags_by_level: [
      { level: 'P1', part: 'Parkade', tag: 'X101', door_type: '2', count: 1 },
      { level: 'L2', part: 'Suites', tag: '3', door_type: 'Swing', count: 2 },
      { level: 'P1', part: 'Parkade', tag: 'X102', door_type: '2', count: 1 },
    ],
    door_types_by_level: {
      levels: ['P1', 'L2'],
      rows: [{ part: 'Parkade', door_type: '2', counts: { P1: 2, L2: 0 }, total: 2 }],
      level_totals: { P1: 2, L2: 0 },
      total: 2,
    },
    unit_types: {
      types: ['A'],
      levels: ['L2'],
      rows: [{ level: 'L2', counts: { A: 2 }, total: 2 }],
      type_totals: { A: 2 },
      total: 2,
      doors_per_unit: [{ unit_type: 'A', suites: 2, doors_per_unit: 3, doors_in_all_suites: 6 }],
    },
    check: { passed: 19, failed: 0, ok: true, failures: [] },
  };
}

const INDEX = [
  'folder,file_name,source_file,source_page,sheet_number_read,title_read,confidence,unknown,note,sheet_number,title',
  'Architectural,X2.1 - LEVEL 1 PLAN.pdf,sample_set.pdf,1,X2.1,LEVEL 1 PLAN,0.9,,,X2.1,LEVEL 1 PLAN',
  'Architectural,"X6.1 - DOORS, FRAMES.pdf",sample_set.pdf,2,X6.1,"DOORS, FRAMES AND ""TYPES""",0.9,,,X6.1,"DOORS, FRAMES AND ""TYPES"""',
  'Other,Unknown - sample_set page 3.pdf,sample_set.pdf,3,p3,DRAWN CHECKED SCALE,0.3,yes,title read is title block labels,,',
  'Other,Unknown - other page 1.pdf,other.pdf,1,,,,yes,page not in sheet_register.csv,,',
].join('\r\n');

describe('finding the optional files in a job folder', () => {
  it('finds the summary at the top, the job id one first', () => {
    const items = [item('older_summary.json', 900), item('sample-job_summary.json', 100), item('sub/x_summary.json', 999), item('result.json')];
    expect(findSummaryFile(items, 'sample-job')?.path).toBe('sample-job_summary.json');
    expect(findSummaryFile([item('a_summary.json', 1), item('b_summary.json', 5)], 'zz')?.path).toBe('b_summary.json');
    expect(findSummaryFile([item('sub/a_summary.json')], 'a')).toBeNull();
    expect(findSummaryFile([item('result.json')], 'a')).toBeNull();
  });

  it('finds the sheet index in drawings_by_sheet', () => {
    expect(findSheetIndexFile([item('drawings_by_sheet/_index.csv'), item('result.json')])?.path).toBe('drawings_by_sheet/_index.csv');
    expect(findSheetIndexFile([item('other/_index.csv')])).toBeNull();
    expect(findSheetIndexFile([item('result.json')])).toBeNull();
  });

  it('keeps the optional files when a folder is uploaded, and still skips others', () => {
    const mk = (rel: string) => {
      const f = new File(['x'], rel.split('/').pop()!);
      Object.defineProperty(f, 'webkitRelativePath', { value: `Job/${rel}` });
      return f;
    };
    const got = fromInputFiles(
      ['result.json', 'sample-job_summary.json', 'drawings_by_sheet/_index.csv', 'run_status.json', 'notes.txt', 'book.xlsx'].map(mk),
    ).items.map((i) => i.path);
    expect(got.sort()).toEqual(['drawings_by_sheet/_index.csv', 'result.json', 'run_status.json', 'sample-job_summary.json']);
  });
});

describe('building summary', () => {
  it('reads a summary and refuses a broken one', () => {
    const ok = parseSummary(JSON.stringify(madeUpSummary()));
    expect(ok.ok).toBe(true);
    expect(parseSummary('not json').ok).toBe(false);
    expect(parseSummary('{"schema_version":"0.2"}').ok).toBe(false);
    const broken = { ...madeUpSummary(), takeoff_line_tags: [{ description: 'x' }] };
    expect(parseSummary(JSON.stringify(broken)).ok).toBe(false);
    const noBuilding: Record<string, unknown> = { ...madeUpSummary() };
    delete noBuilding.building;
    expect(parseSummary(JSON.stringify(noBuilding)).ok).toBe(false);
  });

  it('gives door tags per takeoff line id', () => {
    const result = { ...demoJob(), run: { ...demoJob().run, id: 'run-1' } };
    const tags = doorTagsByLine(madeUpSummary('run-1'), result);
    expect(tags.get('L001')).toBe('X101, X102');
    expect(tags.get('L002')).toBe('X201');
    expect(tags.get('L005')).toBe('X201');
    expect(tags.get('L009')).toBe('Tag 3');
    expect(tags.has('L003')).toBe(false);
    expect([...tags.values()].join(' ')).not.toContain('X999');
  });

  it('shows no tags when the summary was made for another run', () => {
    const result = { ...demoJob(), run: { ...demoJob().run, id: 'run-2' } };
    expect(summaryFitsRun(madeUpSummary('run-1'), result)).toBe(false);
    expect(doorTagsByLine(madeUpSummary('run-1'), result).size).toBe(0);
    // A summary that names no run is taken as made for this one.
    expect(summaryFitsRun(madeUpSummary(null), result)).toBe(true);
  });

  it('Building tab pieces', () => {
    expect(checkLine(madeUpSummary())).toBe('Checks: 19 pass, 0 fail');
    expect(tagLevels(madeUpSummary())).toEqual(['P1', 'L2']);
    expect(BUILDING_SECTIONS.map(([, l]) => l)).toEqual(['Summary', 'Tags by level', 'Door types by level', 'Unit types']);
  });

  it('reads the made-up sample from the agents contract, when the local copy has it', () => {
    const sample = join(import.meta.dirname, '..', '..', 'contract', 'samples', 'job_summary.sample.json');
    if (!existsSync(sample)) return;
    expect(parseSummary(readFileSync(sample, 'utf8')).ok).toBe(true);
  });
});

describe('sheet index', () => {
  const docs: DocumentRef[] = [
    { id: 'set', file: '1_input_pdfs/sample_set.pdf', page_count: 3 },
    { id: 'spec', file: '1_input_pdfs/spec.pdf', page_count: 9 },
  ];

  it('reads CSV with quotes, commas and Windows line ends', () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b,c', 'd "e"'],
      ['1', '2', '3'],
    ]);
    expect(parseCsv('\uFEFFa\n"line\nbreak"\n')).toEqual([['a'], ['line\nbreak']]);
  });

  it('gives sheet number and title per page, Unknown marked, matched by file name', () => {
    const parsed = parseSheetIndex(INDEX);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value).toHaveLength(4);
    const look = sheetLookup(parsed.value, docs);
    expect(look.has('spec')).toBe(false);
    expect(indexSheetText(look, 'set', 1)?.text).toBe('X2.1  LEVEL 1 PLAN');
    expect(indexSheetText(look, 'set', 2)?.full).toBe('X6.1  DOORS, FRAMES AND "TYPES"');
    expect(indexSheetText(look, 'set', 3)?.text).toBe('Sheet not known');
    expect(indexSheetText(look, 'set', 4)).toBeNull();
    expect(indexSheetText(look, 'spec', 1)).toBeNull();
    expect(indexSheetText(null, 'set', 1)).toBeNull();
    expect(pageWithSheet(look, 'set', 1)?.text).toBe('Page 1, X2.1  LEVEL 1 PLAN');
    expect(pageWithSheet(look, 'set', 3)?.text).toBe('Page 3, Sheet not known');
    expect(pageWithSheet(null, 'set', 1)).toBeNull();
  });

  it('reads an index made before the sheet_number and title columns', () => {
    const old = INDEX.split('\r\n')
      .map((l) => l.split(',').slice(0, 9).join(','))
      .join('\n');
    // The quoted commas in row 2 make a naive cut wrong, so use rows without them.
    const rows = [old.split('\n')[0], old.split('\n')[1], old.split('\n')[3]].join('\n');
    const parsed = parseSheetIndex(rows);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const look = sheetLookup(parsed.value, docs);
    expect(indexSheetText(look, 'set', 1)?.text).toBe('X2.1  LEVEL 1 PLAN');
    expect(indexSheetText(look, 'set', 3)?.text).toBe('Sheet not known');
  });

  it('refuses a file without the page columns', () => {
    expect(parseSheetIndex('a,b\n1,2').ok).toBe(false);
    expect(parseSheetIndex('').ok).toBe(false);
  });
});
