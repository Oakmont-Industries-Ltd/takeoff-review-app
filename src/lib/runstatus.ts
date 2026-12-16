// run_status.json: written by the takeoff tools while a run is going, before result.json exists.
// When a folder has it and no result file, the app shows how far the run has got and checks again.
import type { FolderItem } from './folder';

export const RUN_STATUS_FILE = 'run_status.json';
export const RECHECK_SECONDS = 30;

export const isRunStatusName = (name: string) => (name.split(/[\\/]/).pop() ?? name).toLowerCase() === RUN_STATUS_FILE;

export type RunState = 'setting_up' | 'running' | 'exporting' | 'done' | 'partial' | 'stopped' | 'failed';
export type PartState = 'waiting' | 'running' | 'done' | 'failed';

export interface RunStatus {
  jobName: string;
  state: RunState | string;
  message: string;
  partsTotal: number;
  partsDone: number;
  parts: { label: string; state: PartState | string; note: string }[];
  warnings: string[];
  updatedAt: string;
}

/** run_status.json at the top of the folder. */
export function findRunStatusFile(items: FolderItem[]): FolderItem | null {
  return items.find((i) => !i.path.includes('/') && isRunStatusName(i.path)) ?? null;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);

export function parseRunStatus(text: string): { ok: true; status: RunStatus } | { ok: false } {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  if (!d || typeof d !== 'object') return { ok: false };
  const o = d as Record<string, unknown>;
  const total = int(o.parts_total);
  const done = int(o.parts_done);
  if (total === null || done === null || typeof o.state !== 'string') return { ok: false };
  const job = (o.job && typeof o.job === 'object' ? o.job : {}) as Record<string, unknown>;
  const parts = Array.isArray(o.parts) ? o.parts : [];
  const warnings = Array.isArray(o.warnings) ? o.warnings : [];
  return {
    ok: true,
    status: {
      jobName: str(job.name) || str(job.id),
      state: o.state,
      message: str(o.message),
      partsTotal: total,
      partsDone: Math.min(done, total),
      parts: parts
        .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
        .map((p) => ({ label: str(p.label) || str(p.id), state: str(p.state), note: str(p.note) })),
      warnings: warnings
        .map((w) => (w && typeof w === 'object' ? str((w as Record<string, unknown>).text) : str(w)))
        .filter(Boolean),
      updatedAt: str(o.updated_at),
    },
  };
}

/** "4 of 7 parts done" */
export function partsLine(s: RunStatus): string {
  return `${s.partsDone} of ${s.partsTotal} part${s.partsTotal === 1 ? '' : 's'} done`;
}

/** The heading for the progress screen, in plain words. */
export function runHeading(s: RunStatus): string {
  if (s.state === 'failed' || s.state === 'stopped') return 'The takeoff run stopped before it finished';
  if (s.state === 'done' || s.state === 'partial') return 'The takeoff run has finished. Waiting for its results';
  return 'The takeoff is still running';
}

/** "Dec 16, 2:05 PM" in the computer's own time zone, or the text as given when it is not a date. */
export function updatedText(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const RUN_STOPPED = (s: RunStatus) => s.state === 'failed' || s.state === 'stopped';

export const PART_STATE_LABEL: Record<string, string> = {
  waiting: 'Waiting',
  running: 'Running',
  done: 'Done',
  failed: 'Did not finish',
};
