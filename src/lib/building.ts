// Small pieces of the Building tab that tests can reach.
import type { JobSummary } from './extras';

export type BuildingSection = 'summary' | 'tags' | 'types' | 'units';

export const BUILDING_SECTIONS: [BuildingSection, string][] = [
  ['summary', 'Summary'],
  ['tags', 'Tags by level'],
  ['types', 'Door types by level'],
  ['units', 'Unit types'],
];

/** "Checks: 116 pass, 0 fail" from the summary's own checks. */
export function checkLine(s: JobSummary): string {
  return `Checks: ${s.check.passed} pass, ${s.check.failed} fail`;
}

/** The levels in Tags by level, in the order the summary gives them. */
export function tagLevels(s: JobSummary): string[] {
  const out: string[] = [];
  for (const t of s.tags_by_level) if (!out.includes(t.level)) out.push(t.level);
  return out;
}
