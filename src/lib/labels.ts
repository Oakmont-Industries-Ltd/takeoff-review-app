import type { FlagCategory, LineStatus, Scope, Severity } from '../types';
import type { ReviewStatus } from './triage';

export const SCOPES: Scope[] = [
  'parkade_frames_doors',
  'parkade_hardware',
  'common_frames_doors',
  'common_hardware',
  'common_div10',
  'suite_frames_doors',
  'suite_door_hardware',
  'suite_entry_hardware',
  'suite_bath',
];

export const SCOPE_LABEL: Record<Scope, string> = {
  parkade_frames_doors: 'Parkade frames and doors',
  parkade_hardware: 'Parkade hardware',
  common_frames_doors: 'Common area frames and doors',
  common_hardware: 'Common area hardware',
  common_div10: 'Common area Division 10 specialties',
  suite_frames_doors: 'Suite frames and doors',
  suite_door_hardware: 'Suite door hardware',
  suite_entry_hardware: 'Suite entry hardware',
  suite_bath: 'Suite bath accessories',
};

export const SEVERITIES: Severity[] = ['high', 'medium', 'low'];
export const SEVERITY_LABEL: Record<Severity, string> = { high: 'High', medium: 'Medium', low: 'Low' };
/** What each severity means, shown when the pointer rests on a severity label. */
export const SEVERITY_HINT: Record<Severity, string> = {
  high: 'Could change the price, ask before pricing',
  medium: 'Changes a detail, worth checking',
  low: 'Small mismatch, glance at it',
};

export const CATEGORIES: FlagCategory[] = [
  'discrepancy',
  'missing_info',
  'scope_question',
  'code_requirement',
  'assumption',
  'revision',
  'duplicate_risk',
];
export const CATEGORY_LABEL: Record<FlagCategory, string> = {
  discrepancy: "Two documents don't match",
  missing_info: 'Something is missing from the documents',
  scope_question: "Not sure it is Oakmont's scope",
  code_requirement: 'The building code may need more',
  assumption: 'We had to assume something',
  revision: 'A drawing revision changed it',
  duplicate_risk: 'It might be counted twice',
};

/**
 * The statuses Mike sees, in order. "Needs RFI" is kept only in this app (in the progress file),
 * never in the result file. The result file's codes are kept underneath so old progress files still load.
 */
export const STATUSES: ReviewStatus[] = ['open', 'answered_by_pm', 'needs_rfi', 'rfi_sent', 'resolved'];
export const STATUS_LABEL: Record<ReviewStatus, string> = {
  open: 'Open',
  answered_by_pm: 'Answered',
  needs_rfi: 'Needs RFI',
  rfi_sent: 'RFI sent',
  resolved: 'Done',
};

export const LINE_STATUS_LABEL: Record<LineStatus, string> = {
  carried: 'Carried',
  by_others: 'By others',
  scope_tbc: 'To be confirmed',
};

/** Turns a code word like "scope_tbc" or "door" into plain words in sentence case. */
export function plainWords(code: string | undefined | null): string {
  const t = String(code ?? '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const words = t.replace(/\btbc\b/gi, 'to be confirmed').replace(/\bpm\b/gi, 'PM').replace(/\brfi\b/gi, 'RFI');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function scopeLabel(s: string): string {
  return (SCOPE_LABEL as Record<string, string>)[s] ?? plainWords(s);
}
