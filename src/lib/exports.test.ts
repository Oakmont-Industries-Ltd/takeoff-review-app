import { describe, expect, it } from 'vitest';
import { RFI_HEADER, TAKEOFF_HEADER, carriedTotals, hasDraftedQuestion, localDate, rfiCandidates, rfiRows, takeoffRows } from './exports';
import { applyTriage, emptyTriage, moveFlag } from './triage';
import { demoJob } from './testdata';

describe('Excel takeoff rows', () => {
  const job = demoJob();
  const rows = takeoffRows(job);

  it('has a header and one row per line', () => {
    expect(rows[0]).toEqual(TAKEOFF_HEADER);
    expect(rows).toHaveLength(job.takeoff_lines.length + 1);
  });

  it('writes the line fields in plain words, with flag numbers', () => {
    const l002 = rows.find((r) => r[1] === 'Pressed steel frame, single')!;
    expect(l002).toEqual([
      'Common area frames and doors',
      'Pressed steel frame, single',
      'frame',
      '3\'-0" x 7\'-0"',
      '45 min',
      2,
      'ea',
      'Carried',
      'D203, D204',
      'A-601',
      2,
      '2, 6',
    ]);
  });

  it('groups lines by scope in the standard scope order', () => {
    const scopes = rows.slice(1).map((r) => r[0]);
    const firstHardware = scopes.indexOf('Common area hardware');
    expect(scopes.lastIndexOf('Common area frames and doors')).toBeLessThan(firstHardware);
    expect(scopes.indexOf('Suite entry hardware')).toBeGreaterThan(scopes.lastIndexOf('Common area hardware'));
  });

  it('totals only carried lines, per unit', () => {
    const hw = job.takeoff_lines.filter((l) => l.scope === 'common_hardware');
    expect(carriedTotals(hw)).toEqual({ ea: 16 });
  });
});

describe('RFI log rows', () => {
  const job = demoJob();

  it('lists flags with a suggested RFI that are not resolved', () => {
    const ids = rfiCandidates(job.flags).map((f) => f.id);
    expect(ids).toEqual(['F001', 'F002', 'F003', 'F004', 'F006', 'F008', 'F009']);
    // F005 is resolved and F007 has no suggested RFI.
    expect(ids).not.toContain('F005');
    expect(ids).not.toContain('F007');
  });

  it('uses the live status from the triage board', () => {
    const s = moveFlag(emptyTriage(job.job.id, job.run.id), 'F001', 'resolved');
    const ids = rfiCandidates(applyTriage(job.flags, s)).map((f) => f.id);
    expect(ids).not.toContain('F001');
  });

  it('keeps a flag with no drafted question listed after it moves to RFI sent', () => {
    // Reproduces the bug: a flag with no suggested RFI is marked Needs RFI, then the log is built.
    let s = moveFlag(emptyTriage(job.job.id, job.run.id), 'F007', 'needs_rfi');
    expect(rfiCandidates(applyTriage(job.flags, s)).map((f) => f.id)).toContain('F007');
    s = moveFlag(s, 'F007', 'rfi_sent');
    expect(rfiCandidates(applyTriage(job.flags, s)).map((f) => f.id)).toContain('F007');
  });

  it('never drops a flag marked Needs RFI or RFI sent', () => {
    let s = emptyTriage(job.job.id, job.run.id);
    job.flags.forEach((f, i) => {
      s = moveFlag(s, f.id, i % 2 ? 'needs_rfi' : 'rfi_sent');
    });
    expect(rfiCandidates(applyTriage(job.flags, s))).toHaveLength(job.flags.length);
  });

  it('uses the title as the Excel question when no question was drafted', () => {
    const f7 = job.flags.find((f) => f.id === 'F007')!;
    expect(hasDraftedQuestion(f7)).toBe(false);
    expect(rfiRows([f7])[1][4]).toBe(f7.title);
  });

  it('builds the columns with a blank RFI number', () => {
    const picked = job.flags.filter((f) => ['F006', 'F004'].includes(f.id));
    const rows = rfiRows(picked);
    expect(rows[0]).toEqual(RFI_HEADER);
    expect(rows[0]).toEqual(['RFI number', 'Flag number', 'Sheet number', 'Openings', 'Question', 'Status']);
    expect(rows[1]).toEqual(['', 4, 'A-201', 'D201, D202, D207', 'Please confirm one viewer per suite entry door.', 'Open']);
    expect(rows[2]).toEqual([
      '',
      6,
      'A-201, A-601',
      'D204',
      'Please confirm the size of door D204 (Garbage 204). Plan and schedule disagree.',
      'Open',
    ]);
  });
});

describe('dates in file names', () => {
  it('uses the local date, not UTC', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'America/Vancouver';
    try {
      // 8:30 pm on Dec 10 in Vancouver is already Dec 11 in UTC.
      const evening = new Date('2026-12-11T04:30:00Z');
      expect(evening.toISOString().slice(0, 10)).toBe('2026-12-11');
      expect(localDate(evening)).toBe('2026-12-10');
      expect(localDate(new Date(2024, 0, 5, 23, 59))).toBe('2024-01-05');
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});
