import type { FlagCategory, FlagStatus, LineStatus, Scope, Severity } from '../types';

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
  common_div10: 'Common area Div 10',
  suite_frames_doors: 'Suite frames and doors',
  suite_door_hardware: 'Suite door hardware',
  suite_entry_hardware: 'Suite entry hardware',
  suite_bath: 'Suite bath accessories',
};

export const SEVERITIES: Severity[] = ['high', 'medium', 'low'];
export const SEVERITY_LABEL: Record<Severity, string> = { high: 'High', medium: 'Medium', low: 'Low' };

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
  discrepancy: 'Plan and schedule disagree',
  missing_info: 'Missing info',
  scope_question: 'Scope question',
  code_requirement: 'Code requirement',
  assumption: 'Assumption',
  revision: 'Revision',
  duplicate_risk: 'Might be counted twice',
};

export const STATUSES: FlagStatus[] = ['open', 'answered_by_pm', 'rfi_sent', 'resolved'];
export const STATUS_LABEL: Record<FlagStatus, string> = {
  open: 'Open',
  answered_by_pm: 'Answered by PM',
  rfi_sent: 'RFI sent',
  resolved: 'Resolved',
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
