// Types for a takeoff result file, matching contract/schema/takeoff_result.schema.json
// (schema_version "0.1") field for field. Required fields in the schema are required here.
// The schema allows extra fields, so any object may carry more than listed.
// If the contract changes, change this file and src/contract/ together.

export type Scope =
  | 'parkade_frames_doors'
  | 'parkade_hardware'
  | 'common_frames_doors'
  | 'common_hardware'
  | 'common_div10'
  | 'suite_frames_doors'
  | 'suite_door_hardware'
  | 'suite_entry_hardware'
  | 'suite_bath';

export type FlagCategory =
  | 'discrepancy'
  | 'missing_info'
  | 'scope_question'
  | 'code_requirement'
  | 'assumption'
  | 'revision'
  | 'duplicate_risk';

export type Severity = 'high' | 'medium' | 'low';

export type FlagStatus = 'open' | 'answered_by_pm' | 'rfi_sent' | 'resolved';

export type LineStatus = 'carried' | 'by_others' | 'scope_tbc';

export type Unit = 'ea' | 'pr' | 'set' | 'lf';

export type Discipline = 'architectural' | 'interior_design' | 'spec' | 'other';

/** [x0, y0, x1, y1] in PDF points, origin at the top-left of the page. */
export type BBox = [number, number, number, number];

export interface Location {
  document_id: string;
  /** 1-based PDF page number */
  page: number;
  sheet_number?: string;
  bbox?: BBox;
  label?: string;
}

export interface DrawingSet {
  name?: string;
  /** format: date */
  issue_date?: string;
}

export interface Job {
  id: string;
  name: string;
  client?: string;
  drawing_set?: DrawingSet;
}

export interface Run {
  id: string;
  /** format: date-time */
  started_at: string;
  /** format: date-time */
  finished_at?: string;
  kit_version: string;
  model?: string;
  scopes?: Scope[];
  trace_url?: string;
}

export interface DocumentRef {
  id: string;
  /** Relative path from the job folder */
  file: string;
  title?: string;
  page_count: number;
  issue?: string;
  /** format: date */
  issue_date?: string;
}

export interface Sheet {
  document_id: string;
  /** 1-based PDF page number */
  page: number;
  sheet_number?: string;
  title?: string;
  level?: string;
  discipline?: Discipline;
  page_width?: number;
  page_height?: number;
}

export interface TakeoffLine {
  id: string;
  scope: Scope;
  agent?: string;
  category?: string;
  item: string;
  size?: string;
  rating?: string;
  quantity: number;
  unit: Unit;
  status: LineStatus;
  openings?: string[];
  source?: Location;
  flag_ids?: string[];
}

export interface Flag {
  id: string;
  number: number;
  scope: Scope;
  category: FlagCategory;
  severity: Severity;
  status: FlagStatus;
  title: string;
  detail?: string;
  suggested_rfi?: string;
  openings?: string[];
  locations?: Location[];
  pm_answer?: string;
  source_agent?: string;
}

export interface Score {
  scope: Scope;
  basis: string;
  match_pct: number;
  flagged?: number;
  missed?: number;
  answer_key?: string;
  /** format: date-time */
  marked_at?: string;
}

export interface TakeoffResult {
  schema_version: '0.1';
  job: Job;
  run: Run;
  documents: DocumentRef[];
  sheets?: Sheet[];
  takeoff_lines: TakeoffLine[];
  flags: Flag[];
  scores?: Score[];
}
