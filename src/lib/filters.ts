import type { FlagCategory, Scope, Severity } from '../types';
import type { LiveFlag, ReviewStatus } from './triage';

export interface FlagFilter {
  severity: Severity | '';
  category: FlagCategory | '';
  scope: Scope | '';
  status: ReviewStatus | '';
  search: string;
}

export const EMPTY_FILTER: FlagFilter = { severity: '', category: '', scope: '', status: '', search: '' };

export function filterFlags<T extends LiveFlag>(flags: T[], f: FlagFilter): T[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return flags.filter((flag) => {
    if (f.severity && flag.severity !== f.severity) return false;
    if (f.category && flag.category !== f.category) return false;
    if (f.scope && flag.scope !== f.scope) return false;
    if (f.status && flag.status !== f.status) return false;
    if (words.length) {
      const text = `${flag.title} ${flag.detail ?? ''}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
    }
    return true;
  });
}

export function hasPosition(flag: Pick<LiveFlag, 'locations'>): boolean {
  return (flag.locations ?? []).some((l) => Array.isArray(l.bbox) && l.bbox.length === 4);
}

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

/** The order Mike reviews flags in: high severity first, then medium, then low, each by flag number. */
export function reviewOrder<T extends LiveFlag>(flags: T[]): T[] {
  return [...flags].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.number - b.number);
}

/**
 * The next flag to review after the one at index "from" in the review order: the next open flag
 * that was not skipped, going round to the start once. null when none is left.
 */
export function nextToReview<T extends LiveFlag>(ordered: T[], from: number, skipped: ReadonlySet<string>): T | null {
  const n = ordered.length;
  for (let step = 1; step <= n; step++) {
    const f = ordered[(((from + step) % n) + n) % n];
    if (f.status === 'open' && !skipped.has(f.id)) return f;
  }
  return null;
}
