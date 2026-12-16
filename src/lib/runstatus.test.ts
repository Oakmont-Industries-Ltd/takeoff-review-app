import { describe, expect, it } from 'vitest';
import { PART_STATE_LABEL, RECHECK_SECONDS, findRunStatusFile, parseRunStatus, partsLine, runHeading } from './runstatus';
import { findResultFile, type FolderItem } from './folder';
import { readHideMarkups, writeHideMarkups, HIDE_MARKUPS_KEY } from './markups';
import { SEVERITIES, SEVERITY_HINT } from './labels';
import { parseImport, mergeImport, emptyTriage, applyTriage } from './triage';
import { demoJob } from './testdata';

// A made-up run status, in the format of the agents' run_status.schema.json.
const STATUS = {
  schema_version: '0.1',
  job: { id: 'sample-job', name: 'Sample Job' },
  state: 'running',
  message: '4 of 7 parts done',
  parts_total: 7,
  parts_done: 4,
  parts: [
    { id: 'a', label: 'Common area frames and doors', state: 'done' },
    { id: 'b', label: 'Suite bath accessories', state: 'running' },
    { id: 'c', label: 'Common area hardware', state: 'failed', note: 'It stopped early' },
  ],
  warnings: [{ scope: null, text: 'Two drawing sets have the same sheet number' }, { scope: 'suite_bath', text: 'No bath plans found' }],
  updated_at: '2026-01-15T10:30:00Z',
};
const item = (path: string, text = 'x'): FolderItem => ({ path, file: new File([text], path.split('/').pop()!) });

describe('run progress', () => {
  it('finds run_status.json only at the top of the folder', () => {
    expect(findRunStatusFile([item('run_status.json'), item('a.pdf')])?.path).toBe('run_status.json');
    expect(findRunStatusFile([item('sub/run_status.json')])).toBeNull();
    // A folder with run_status.json and no result file has nothing for the result finder.
    expect(findResultFile([item('run_status.json')])).toBeNull();
  });

  it('reads parts done, parts and every warning', () => {
    const r = parseRunStatus(JSON.stringify(STATUS));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(partsLine(r.status)).toBe('4 of 7 parts done');
    expect(r.status.warnings).toEqual(['Two drawing sets have the same sheet number', 'No bath plans found']);
    expect(r.status.parts.map((p) => p.state)).toEqual(['done', 'running', 'failed']);
    expect(r.status.parts[2].note).toBe('It stopped early');
    expect(runHeading(r.status)).toBe('The takeoff is still running');
    expect(PART_STATE_LABEL.failed).toBe('Did not finish');
    expect(RECHECK_SECONDS).toBe(30);
  });

  it('says when a run stopped or finished', () => {
    const stopped = parseRunStatus(JSON.stringify({ ...STATUS, state: 'failed' }));
    const done = parseRunStatus(JSON.stringify({ ...STATUS, state: 'done', parts_done: 7 }));
    expect(stopped.ok && runHeading(stopped.status)).toBe('The takeoff run stopped before it finished');
    expect(done.ok && runHeading(done.status)).toBe('The takeoff run has finished. Waiting for its results');
    const one = parseRunStatus(JSON.stringify({ ...STATUS, parts_total: 1, parts_done: 1 }));
    expect(one.ok && partsLine(one.status)).toBe('1 of 1 part done');
  });

  it('refuses a file that is not a run status', () => {
    expect(parseRunStatus('nope').ok).toBe(false);
    expect(parseRunStatus('{"state":"running"}').ok).toBe(false);
    expect(parseRunStatus('[]').ok).toBe(false);
  });
});

describe('hide markups switch', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
  };
  it('is off unless turned on, and remembered', () => {
    const s = mem();
    expect(readHideMarkups(s)).toBe(false);
    writeHideMarkups(true, s);
    expect(s.m.get(HIDE_MARKUPS_KEY)).toBe('1');
    expect(readHideMarkups(s)).toBe(true);
    writeHideMarkups(false, s);
    expect(readHideMarkups(s)).toBe(false);
    expect(readHideMarkups(null)).toBe(false);
  });
});

describe('severity tooltips', () => {
  it('says what each severity means', () => {
    expect(SEVERITIES.map((s) => SEVERITY_HINT[s])).toEqual([
      'Could change the price, ask before pricing',
      'Changes a detail, worth checking',
      'Small mismatch, glance at it',
    ]);
  });
});

describe('a progress file saved by the earlier version', () => {
  it('still loads', () => {
    const job = demoJob();
    // The format the site has written since review_progress.json began (version 1).
    const old = {
      kind: 'oakmont-triage-changes',
      version: 1,
      job_id: job.job.id,
      run_id: job.run.id,
      exported_at: '2026-01-10T17:00:00.000Z',
      changes: {
        [job.flags[0].id]: { status: 'answered_by_pm', pm_answer: 'Carry it as shown.', changed_at: '2026-01-10T16:00:00.000Z' },
        [job.flags[1].id]: { status: 'needs_rfi', changed_at: '2026-01-10T16:05:00.000Z' },
      },
    };
    const parsed = parseImport(JSON.stringify(old), job.job.id, job.run.id, new Set(job.flags.map((f) => f.id)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.count).toBe(2);
    const live = applyTriage(job.flags, mergeImport(emptyTriage(job.job.id, job.run.id), parsed.changes));
    expect(live.find((f) => f.id === job.flags[0].id)?.status).toBe('answered_by_pm');
    expect(live.find((f) => f.id === job.flags[1].id)?.status).toBe('needs_rfi');
  });
});
