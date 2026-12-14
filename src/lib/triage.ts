import type { Flag, FlagStatus } from '../types';
import { STATUSES } from './labels';

/** A flag's status in the review. Adds "needs_rfi" (marked for the RFI log) to the result file's statuses. */
export type ReviewStatus = FlagStatus | 'needs_rfi';

/** A flag with Mike's changes applied. */
export type LiveFlag = Omit<Flag, 'status'> & { status: ReviewStatus };

/** Saved in browser storage. The result file itself is never changed. */
export interface TriageChange {
  status: ReviewStatus;
  pm_answer?: string;
  changed_at: string;
}

export interface TriageState {
  job_id: string;
  run_id: string;
  changes: Record<string, TriageChange>;
  last_changed_at?: string;
  last_exported_at?: string;
}

/** The file Mike downloads with "Export changes". */
export interface TriageExportFile {
  kind: 'oakmont-triage-changes';
  version: 1;
  job_id: string;
  run_id: string;
  exported_at: string;
  changes: Record<string, TriageChange>;
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function storageKey(jobId: string, runId: string): string {
  return `oakmont-triage:${jobId}:${runId}`;
}

export function emptyTriage(jobId: string, runId: string): TriageState {
  return { job_id: jobId, run_id: runId, changes: {} };
}

export function loadTriage(storage: KeyValueStorage, jobId: string, runId: string): TriageState {
  const raw = storage.getItem(storageKey(jobId, runId));
  if (!raw) return emptyTriage(jobId, runId);
  try {
    const parsed = JSON.parse(raw) as TriageState;
    if (parsed && parsed.job_id === jobId && parsed.run_id === runId && parsed.changes) return parsed;
  } catch {
    // Broken entry: start fresh rather than show a blank page.
  }
  return emptyTriage(jobId, runId);
}

export function saveTriage(storage: KeyValueStorage, state: TriageState): void {
  storage.setItem(storageKey(state.job_id, state.run_id), JSON.stringify(state));
}

/** Returns the flags with saved changes applied. The input flags are not changed. */
export function applyTriage(flags: Flag[], state: TriageState | null): LiveFlag[] {
  if (!state) return flags;
  return flags.map((f) => {
    const c = state.changes[f.id];
    if (!c) return f;
    const next: LiveFlag = { ...f, status: c.status };
    if (c.pm_answer !== undefined) next.pm_answer = c.pm_answer;
    return next;
  });
}

export function moveFlag(
  state: TriageState,
  flagId: string,
  status: ReviewStatus,
  pmAnswer?: string,
  now: Date = new Date(),
): TriageState {
  const prev = state.changes[flagId];
  const change: TriageChange = { status, changed_at: now.toISOString() };
  const answer = pmAnswer ?? prev?.pm_answer;
  if (answer !== undefined) change.pm_answer = answer;
  return {
    ...state,
    changes: { ...state.changes, [flagId]: change },
    last_changed_at: change.changed_at,
  };
}

/** Puts a flag's change back the way it was (for Undo). No change means back to the result file's status. */
export function restoreChange(state: TriageState, flagId: string, previous: TriageChange | undefined, now: Date = new Date()): TriageState {
  const changes = { ...state.changes };
  if (previous) changes[flagId] = previous;
  else delete changes[flagId];
  return { ...state, changes, last_changed_at: now.toISOString() };
}

export function hasUnexported(state: TriageState | null): boolean {
  if (!state || !state.last_changed_at) return false;
  if (!state.last_exported_at) return true;
  return state.last_changed_at > state.last_exported_at;
}

export function buildExport(state: TriageState, now: Date = new Date()): { file: TriageExportFile; state: TriageState } {
  const exported_at = now.toISOString();
  return {
    file: {
      kind: 'oakmont-triage-changes',
      version: 1,
      job_id: state.job_id,
      run_id: state.run_id,
      exported_at,
      changes: state.changes,
    },
    state: { ...state, last_exported_at: exported_at },
  };
}

export type ImportResult =
  | { ok: true; changes: Record<string, TriageChange>; count: number }
  | { ok: false; problem: string };

export function parseImport(text: string, jobId: string, runId: string, knownFlagIds: Set<string>): ImportResult {
  let data: TriageExportFile;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'This file could not be read. It may be damaged or cut short. Pick a review_progress.json file saved by this site.' };
  }
  if (!data || data.kind !== 'oakmont-triage-changes' || typeof data.changes !== 'object' || !data.changes) {
    return { ok: false, problem: 'This is not a progress file. Pick a review_progress.json file saved by this site.' };
  }
  if (data.job_id !== jobId || data.run_id !== runId) {
    return {
      ok: false,
      problem: `These changes belong to job "${data.job_id}", run "${data.run_id}". The open job is "${jobId}", run "${runId}". Open the matching job first.`,
    };
  }
  const changes: Record<string, TriageChange> = {};
  for (const [id, c] of Object.entries(data.changes)) {
    if (!knownFlagIds.has(id)) continue;
    if (!c || !STATUSES.includes(c.status) || typeof c.changed_at !== 'string') continue;
    changes[id] = { status: c.status, changed_at: c.changed_at, ...(typeof c.pm_answer === 'string' ? { pm_answer: c.pm_answer } : {}) };
  }
  return { ok: true, changes, count: Object.keys(changes).length };
}

/** Adds imported changes. When both sides changed the same flag, the newer change wins. */
export function mergeImport(state: TriageState, imported: Record<string, TriageChange>): TriageState {
  const changes = { ...state.changes };
  let latest = state.last_changed_at ?? '';
  for (const [id, c] of Object.entries(imported)) {
    const mine = changes[id];
    if (!mine || c.changed_at > mine.changed_at) changes[id] = c;
    if (c.changed_at > latest) latest = c.changed_at;
  }
  return { ...state, changes, last_changed_at: latest || state.last_changed_at };
}
