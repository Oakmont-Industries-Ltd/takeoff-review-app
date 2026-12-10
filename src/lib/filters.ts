import type { Flag, FlagCategory, FlagStatus, Scope, Severity } from '../types';

export interface FlagFilter {
  severity: Severity | '';
  category: FlagCategory | '';
  scope: Scope | '';
  status: FlagStatus | '';
  search: string;
}

export const EMPTY_FILTER: FlagFilter = { severity: '', category: '', scope: '', status: '', search: '' };

export function filterFlags(flags: Flag[], f: FlagFilter): Flag[] {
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

export function hasPosition(flag: Flag): boolean {
  return (flag.locations ?? []).some((l) => Array.isArray(l.bbox) && l.bbox.length === 4);
}
