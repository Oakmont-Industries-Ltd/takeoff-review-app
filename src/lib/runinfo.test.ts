import { describe, expect, it } from 'vitest';
import { basisKind, drawingSetText, formatDate, isBlank, scoreTable } from './runinfo';
import type { Score } from '../types';

describe('accuracy table (fix 1)', () => {
  it('shows one row per scope when items and quantity come as separate entries', () => {
    const scores: Score[] = [
      { scope: 'common_frames_doors', basis: 'items', match_pct: 2.2, flagged: 25, missed: 20 },
      { scope: 'common_frames_doors', basis: 'quantity', match_pct: 23.5, flagged: 25, missed: 20 },
      { scope: 'common_hardware', basis: 'items', match_pct: 0, flagged: 16, missed: 0 },
      { scope: 'common_hardware', basis: 'quantity', match_pct: 45.4, flagged: 16, missed: 0 },
    ];
    const t = scoreTable(scores);
    expect(t.rows).toHaveLength(2);
    expect(t.rows[0]).toMatchObject({ scope: 'common_frames_doors', items: 2.2, quantity: 23.5, flagged: 25, missed: 20 });
    expect(t.rows[1]).toMatchObject({ scope: 'common_hardware', items: 0, quantity: 45.4, flagged: 16, missed: 0 });
    expect(t.hasRule).toBe(false);
    expect(t.otherBases).toEqual([]);
  });

  it('handles one entry per scope with either basis and no counts', () => {
    const scores: Score[] = [
      { scope: 'parkade_frames_doors', basis: 'items', match_pct: 78 },
      { scope: 'parkade_hardware', basis: 'quantity', match_pct: 69.3 },
      { scope: 'common_frames_doors', basis: 'items', match_pct: 80.8, flagged: 5, missed: 1 },
    ];
    const t = scoreTable(scores);
    expect(t.rows.map((r) => r.scope)).toEqual(['parkade_frames_doors', 'parkade_hardware', 'common_frames_doors']);
    expect(t.rows[0].items).toBe(78);
    expect(t.rows[0].quantity).toBeUndefined();
    expect(t.rows[0].flagged).toBeUndefined();
    expect(t.rows[1].quantity).toBe(69.3);
    expect(t.rows[1].items).toBeUndefined();
    expect(t.rows[2]).toMatchObject({ flagged: 5, missed: 1 });
  });

  it('adds a rule-adjusted column only when a file has one, and keeps other bases apart', () => {
    const t = scoreTable([
      { scope: 'suite_bath', basis: 'items', match_pct: 40 },
      { scope: 'suite_bath', basis: 'rule_adjusted', match_pct: 55 },
      { scope: 'suite_bath', basis: 'visual', match_pct: 90 },
    ]);
    expect(t.rows).toHaveLength(1);
    expect(t.hasRule).toBe(true);
    expect(t.rows[0].rule).toBe(55);
    expect(t.otherBases).toEqual(['visual']);
    expect(t.rows[0].other.visual).toBe(90);
  });

  it('sorts basis names', () => {
    expect(basisKind('items')).toBe('items');
    expect(basisKind('Quantity')).toBe('quantity');
    expect(basisKind('rules')).toBe('rule');
    expect(basisKind('visual')).toBe('visual');
  });

  it('gives no rows when there are no scores', () => {
    expect(scoreTable(undefined).rows).toEqual([]);
  });
});

describe('run panel text (fix 2)', () => {
  const docs = [{ id: 'a', file: '1_input_pdfs/arch_set.pdf', page_count: 3 }];
  it('has no stray comma when the drawing set name is blank', () => {
    expect(drawingSetText({ issue_date: '2018-11-16' }, docs)).toBe('issued Nov 16, 2018');
    expect(drawingSetText({ name: '', issue_date: '2018-11-16' }, docs)).toBe('issued Nov 16, 2018');
    expect(drawingSetText({ name: '   ', issue_date: '2018-11-16' }, docs)).toBe('issued Nov 16, 2018');
  });
  it('shows the name and date when both are there', () => {
    expect(drawingSetText({ name: 'IFT', issue_date: '2022-10-24' }, docs)).toBe('IFT, issued Oct 24, 2022');
    expect(drawingSetText({ name: 'IFT' }, docs)).toBe('IFT');
  });
  it('falls back to the file name when there is no name or date', () => {
    expect(drawingSetText({}, docs)).toBe('arch_set.pdf');
    expect(drawingSetText(undefined, docs)).toBe('arch_set.pdf');
    expect(drawingSetText({ name: '', issue_date: '' }, [])).toBe('');
  });
  it('treats blank values as missing', () => {
    expect(isBlank(undefined)).toBe(true);
    expect(isBlank('  ')).toBe(true);
    expect(isBlank('x')).toBe(false);
    expect(formatDate('')).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('not a date')).toBe('not a date');
  });
});
