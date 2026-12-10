import { describe, expect, it } from 'vitest';
import {
  applyTriage,
  buildExport,
  emptyTriage,
  hasUnexported,
  loadTriage,
  mergeImport,
  moveFlag,
  parseImport,
  saveTriage,
  storageKey,
} from './triage';
import { demoJob } from './testdata';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const t1 = new Date('2024-03-01T10:00:00Z');
const t2 = new Date('2024-03-01T11:00:00Z');
const t3 = new Date('2024-03-01T12:00:00Z');

describe('triage save', () => {
  it('saves under the job id and run id and loads it back', () => {
    const st = memoryStorage();
    let s = emptyTriage('demo-tower', 'demo-run-1');
    s = moveFlag(s, 'F001', 'rfi_sent', undefined, t1);
    saveTriage(st, s);
    expect(st.m.has(storageKey('demo-tower', 'demo-run-1'))).toBe(true);
    expect(loadTriage(st, 'demo-tower', 'demo-run-1')).toEqual(s);
    // Another run of the same job starts clean.
    expect(loadTriage(st, 'demo-tower', 'demo-run-2').changes).toEqual({});
  });

  it('starts clean if the saved entry is broken', () => {
    const st = memoryStorage();
    st.setItem(storageKey('a', 'b'), '{not json');
    expect(loadTriage(st, 'a', 'b')).toEqual(emptyTriage('a', 'b'));
  });

  it('applies changes on load without touching the result file', () => {
    const job = demoJob();
    const before = JSON.stringify(job.flags);
    let s = emptyTriage(job.job.id, job.run.id);
    s = moveFlag(s, 'F001', 'answered_by_pm', 'We carry it as a 3 ft HM door.', t1);
    const live = applyTriage(job.flags, s);
    const f1 = live.find((f) => f.id === 'F001')!;
    expect(f1.status).toBe('answered_by_pm');
    expect(f1.pm_answer).toBe('We carry it as a 3 ft HM door.');
    expect(JSON.stringify(job.flags)).toBe(before);
  });

  it('keeps the PM answer when the card moves on', () => {
    let s = emptyTriage('a', 'b');
    s = moveFlag(s, 'F001', 'answered_by_pm', 'Yes', t1);
    s = moveFlag(s, 'F001', 'resolved', undefined, t2);
    expect(s.changes.F001).toEqual({ status: 'resolved', pm_answer: 'Yes', changed_at: t2.toISOString() });
  });

  it('knows when there are changes that were not exported', () => {
    let s = emptyTriage('a', 'b');
    expect(hasUnexported(s)).toBe(false);
    s = moveFlag(s, 'F001', 'resolved', undefined, t1);
    expect(hasUnexported(s)).toBe(true);
    s = { ...s, last_exported_at: t2.toISOString() };
    expect(hasUnexported(s)).toBe(false);
    s = moveFlag(s, 'F002', 'resolved', undefined, t3);
    expect(hasUnexported(s)).toBe(true);
  });
});

describe('export and import', () => {
  const job = demoJob();
  const ids = new Set(job.flags.map((f) => f.id));

  it('round trips through an export file', () => {
    let s = emptyTriage(job.job.id, job.run.id);
    s = moveFlag(s, 'F001', 'rfi_sent', undefined, t1);
    s = moveFlag(s, 'F003', 'answered_by_pm', 'By storefront.', t2);
    const { file, state } = buildExport(s, t3);
    expect(file.kind).toBe('oakmont-triage-changes');
    expect(file.exported_at).toBe(t3.toISOString());
    expect(hasUnexported(state)).toBe(false);

    const parsed = parseImport(JSON.stringify(file), job.job.id, job.run.id, ids);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.count).toBe(2);
    const merged = mergeImport(emptyTriage(job.job.id, job.run.id), parsed.changes);
    expect(merged.changes).toEqual(s.changes);
  });

  it('refuses changes from another job or run', () => {
    const { file } = buildExport(moveFlag(emptyTriage('other-job', 'r1'), 'F001', 'resolved', undefined, t1), t2);
    const r = parseImport(JSON.stringify(file), job.job.id, job.run.id, ids);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problem).toMatch(/belong to job "other-job"/);
  });

  it('refuses a file that is not a changes file', () => {
    expect(parseImport('{"hello":1}', 'a', 'b', ids).ok).toBe(false);
    expect(parseImport('not json', 'a', 'b', ids).ok).toBe(false);
  });

  it('skips unknown flags and bad statuses', () => {
    const file = {
      kind: 'oakmont-triage-changes',
      version: 1,
      job_id: job.job.id,
      run_id: job.run.id,
      exported_at: t1.toISOString(),
      changes: {
        F001: { status: 'resolved', changed_at: t1.toISOString() },
        F999: { status: 'resolved', changed_at: t1.toISOString() },
        F002: { status: 'done', changed_at: t1.toISOString() },
      },
    };
    const r = parseImport(JSON.stringify(file), job.job.id, job.run.id, ids);
    expect(r.ok && Object.keys(r.changes)).toEqual(['F001']);
  });

  it('keeps the newer change when both sides changed a flag', () => {
    let mine = emptyTriage('a', 'b');
    mine = moveFlag(mine, 'F001', 'resolved', undefined, t2);
    mine = moveFlag(mine, 'F002', 'rfi_sent', undefined, t1);
    const merged = mergeImport(mine, {
      F001: { status: 'open', changed_at: t1.toISOString() },
      F002: { status: 'resolved', changed_at: t3.toISOString() },
    });
    expect(merged.changes.F001.status).toBe('resolved');
    expect(merged.changes.F002.status).toBe('resolved');
    expect(merged.last_changed_at).toBe(t3.toISOString());
  });
});
