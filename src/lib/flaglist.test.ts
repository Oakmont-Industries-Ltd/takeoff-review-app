import { describe, expect, it } from 'vitest';
import { FLAG_LIST_HEADER, NO_ITEMS, NO_QUESTION, NO_SHEETS, flagListRows } from './exports';
import { filterFlags, EMPTY_FILTER } from './filters';
import type { LiveFlag } from './triage';

// Made-up flags. The same cases as the agents repo's test of tools/high_priority.py, so both give the same rows.
const base = { scope: 'common_hardware', category: 'assumption', status: 'open' } as const;
const FLAGS: LiveFlag[] = [
  {
    ...base,
    id: 'F003',
    number: 3,
    severity: 'high',
    title: 'Frame rating',
    detail: 'Door schedule says 90 min; hardware says 45 min. Carried: 90 min. Where: X101, X102. Sheet Q1 p2.',
    suggested_rfi: 'Confirm the rating; 90 or 45?',
    locations: [
      { document_id: 'd', page: 2, sheet_number: 'Q1' },
      { document_id: 'd', page: 2, sheet_number: 'Q1' },
      { document_id: 'd', page: 7 },
    ],
  },
  {
    ...base,
    id: 'F001',
    number: 1,
    severity: 'high',
    status: 'answered_by_pm',
    title: 'Door only in hardware',
    detail: 'Hardware lists door X900 that no plan shows. Carried: on Scope TBC.',
    openings: ['X900'],
    suggested_rfi: '  ',
  },
  { ...base, id: 'F002', number: 2, severity: 'medium', title: 'Not high', detail: 'x' },
  { ...base, id: 'F010', number: 10, severity: 'high', title: 'Bare flag' },
];

const byNumber = (rows: (string | number)[][]) => new Map(rows.slice(1).map((r) => [r[0], r]));

describe('Flag list export', () => {
  it('has the same columns as the high priority file', () => {
    expect(FLAG_LIST_HEADER).toEqual(['Flag #', 'Problem', 'Doors or items', 'Sheets', 'Question for architect']);
  });

  it('exports exactly the flags given, in that order', () => {
    const shown = filterFlags(FLAGS, { ...EMPTY_FILTER, severity: 'high' }).sort((a, b) => a.number - b.number);
    const rows = flagListRows(shown);
    expect(rows[0]).toEqual(FLAG_LIST_HEADER);
    expect(rows.slice(1).map((r) => r[0])).toEqual([1, 3, 10]);
    expect(flagListRows([])).toEqual([FLAG_LIST_HEADER]);
  });

  it('takes each column from the AI text', () => {
    const r = byNumber(flagListRows(FLAGS));
    expect(r.get(3)).toEqual([
      3,
      'Frame rating\nDoor schedule says 90 min, hardware says 45 min.',
      'X101, X102. Sheet Q1 p2',
      'Q1, page 7',
      'Confirm the rating, 90 or 45?',
    ]);
    expect(r.get(1)![2]).toBe('X900');
    expect(r.get(1)![3]).toBe(NO_SHEETS);
    expect(r.get(10)![1]).toBe('Bare flag');
    expect(r.get(10)![2]).toBe(NO_ITEMS);
  });

  it('never invents a question', () => {
    const r = byNumber(flagListRows(FLAGS));
    expect(NO_QUESTION).toBe('No question from the AI. Decide or ask.');
    expect(r.get(1)![4]).toBe(NO_QUESTION);
    expect(r.get(10)![4]).toBe(NO_QUESTION);
    expect(r.get(2)![4]).toBe(NO_QUESTION);
  });

  it('has no semicolons in any cell', () => {
    const cells = flagListRows(FLAGS).flat().filter((c): c is string => typeof c === 'string');
    expect(cells.filter((c) => c.includes(';'))).toEqual([]);
  });

  it('follows the severity filter the Overview links set', () => {
    for (const s of ['high', 'medium', 'low'] as const) {
      const shown = filterFlags(FLAGS, { ...EMPTY_FILTER, severity: s });
      expect(shown.every((f) => f.severity === s)).toBe(true);
      expect(shown).toHaveLength(FLAGS.filter((f) => f.severity === s).length);
    }
  });
});
