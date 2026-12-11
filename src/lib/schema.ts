import Ajv2020, { type ErrorObject } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from '../contract/takeoff_result.schema.json';
import type { TakeoffResult } from '../types';

export const CONTRACT_VERSION: string = schema.properties.schema_version.const;

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validateFn = ajv.compile<TakeoffResult>(schema);

export type CheckResult =
  | { ok: true; result: TakeoffResult }
  | { ok: false; problems: string[]; reason: 'unreadable' | 'schema' };

const SECTION_NAMES: Record<string, string> = {
  job: 'Job',
  run: 'Run',
  documents: 'Drawing file',
  sheets: 'Sheet',
  takeoff_lines: 'Takeoff line',
  flags: 'Flag',
  scores: 'Score',
  locations: 'location',
  source: 'source',
  drawing_set: 'drawing set',
};

/** "/flags/2/locations/0/bbox" becomes "Flag 3 (F003), location 1, bbox". */
export function describePath(path: string, data: unknown): string {
  if (!path) return 'The file';
  const parts = path.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  const words: string[] = [];
  let node: unknown = data;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const next = parts[i + 1];
    const child = node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined;
    if (next !== undefined && /^\d+$/.test(next) && Array.isArray(child)) {
      const item = child[Number(next)] as Record<string, unknown> | undefined;
      const id = item && typeof item === 'object' && typeof item.id === 'string' ? ` (${item.id})` : '';
      words.push(`${SECTION_NAMES[part] ?? part.replace(/_/g, ' ')} ${Number(next) + 1}${id}`);
      node = item;
      i++;
      continue;
    }
    words.push(SECTION_NAMES[part] && i === 0 ? SECTION_NAMES[part] : part.replace(/_/g, ' '));
    node = child;
  }
  return words.join(', ');
}

function show(value: unknown): string {
  if (typeof value === 'string') return `"${value}"`;
  return JSON.stringify(value);
}

function valueAt(path: string, data: unknown): unknown {
  let node = data;
  for (const p of path.split('/').slice(1)) {
    if (node && typeof node === 'object') node = (node as Record<string, unknown>)[p];
    else return undefined;
  }
  return node;
}

const TYPE_WORDS: Record<string, string> = {
  string: 'text',
  number: 'a number',
  integer: 'a whole number',
  array: 'a list',
  object: 'a group of fields',
  boolean: 'yes or no',
};

/** Turns one schema error into a sentence a PM can read. */
export function explainError(err: ErrorObject, data: unknown): string {
  const where = describePath(err.instancePath, data);
  const value = valueAt(err.instancePath, data);
  switch (err.keyword) {
    case 'required': {
      const missing = (err.params as { missingProperty: string }).missingProperty;
      return `${where} is missing "${missing.replace(/_/g, ' ')}".`;
    }
    case 'enum': {
      const allowed = (err.params as { allowedValues: unknown[] }).allowedValues.map(show).join(', ');
      return `${where} is ${show(value)}, but it must be one of: ${allowed}.`;
    }
    case 'const':
      if (err.instancePath === '/schema_version') {
        return `This file uses format version ${show(value)}, but this app reads version ${CONTRACT_VERSION}.`;
      }
      return `${where} must be ${show((err.params as { allowedValue: unknown }).allowedValue)}.`;
    case 'type': {
      const t = (err.params as { type: string }).type;
      return `${where} should be ${TYPE_WORDS[t] ?? t}, but it is ${show(value)}.`;
    }
    case 'format': {
      const f = (err.params as { format: string }).format;
      const example = f === 'date' ? '2024-05-31' : f === 'date-time' ? '2024-05-31T14:30:00-07:00' : '';
      return `${where} is ${show(value)}, which is not a valid ${f.replace('-', ' and ')}${example ? ` (for example ${example})` : ''}.`;
    }
    case 'minimum':
      return `${where} is ${show(value)}, but it must be at least ${(err.params as { limit: number }).limit}.`;
    case 'minItems':
    case 'maxItems':
      return `${where} must have exactly 4 numbers (left, top, right, bottom), but it has ${Array.isArray(value) ? value.length : 0}.`;
    default:
      return `${where}: ${err.message ?? 'is not right'}.`;
  }
}

/** Reads the text of a result file and checks it against the contract schema. */
export function checkResultText(text: string, maxProblems = 25): CheckResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      ok: false,
      problems: ['This is not a readable result file. It may be damaged, cut short, or not a JSON file at all.'],
      reason: 'unreadable',
    };
  }
  return checkResultData(data, maxProblems);
}

export function checkResultData(data: unknown, maxProblems = 25): CheckResult {
  if (validateFn(data)) return { ok: true, result: data };
  const errors = validateFn.errors ?? [];
  // A wrong format version explains everything else, so say that first.
  const versionErr = errors.find((e) => e.instancePath === '/schema_version' && e.keyword === 'const');
  const sentences = Array.from(new Set(errors.map((e) => explainError(e, data))));
  if (versionErr) {
    const v = explainError(versionErr, data);
    sentences.splice(sentences.indexOf(v), 1);
    sentences.unshift(v);
  }
  const problems = sentences.slice(0, maxProblems);
  if (sentences.length > maxProblems) problems.push(`And ${sentences.length - maxProblems} more problems.`);
  return { ok: false, problems, reason: 'schema' };
}
