import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRACT_VERSION, checkResultData, checkResultText } from './schema';
import { demoJob, demoText } from './testdata';
import publicSchema from '../contract/takeoff_result.schema.json';
// @ts-expect-error plain JS helper without types
import { stripDescriptions } from '../../scripts/sync-contract.mjs';

function problemsFor(mutate: (d: ReturnType<typeof demoJob>) => void): string[] {
  const d = demoJob();
  mutate(d);
  const r = checkResultData(d);
  expect(r.ok).toBe(false);
  return r.ok ? [] : r.problems;
}

describe('schema check', () => {
  it('accepts the demo job', () => {
    const r = checkResultText(demoText());
    expect(r.ok).toBe(true);
  });

  it('reads the contract version from the schema', () => {
    expect(CONTRACT_VERSION).toBe('0.1');
  });

  it('explains a file that is not JSON', () => {
    const r = checkResultText('{"job": ');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatch(/not a readable result file/);
  });

  it('names a missing field in plain words', () => {
    const p = problemsFor((d) => delete (d.job as Partial<typeof d.job>).name);
    expect(p).toContain('Job is missing "name".');
  });

  it('names the flag and the allowed values for a wrong severity', () => {
    const p = problemsFor((d) => ((d.flags[2] as { severity: string }).severity = 'urgent'));
    expect(p).toContain('Flag 3 (F003), severity is "urgent", but it must be one of: "high", "medium", "low".');
  });

  it('puts a wrong format version first', () => {
    const p = problemsFor((d) => {
      (d as { schema_version: string }).schema_version = '0.2';
      (d.flags[0] as { severity: string }).severity = 'urgent';
    });
    expect(p[0]).toBe('This file uses format version "0.2", but this app reads version 0.1.');
  });

  it('explains a wrong type', () => {
    const p = problemsFor((d) => ((d.takeoff_lines[0] as { quantity: unknown }).quantity = 'seven'));
    expect(p).toContain('Takeoff line 1 (L001), quantity should be a number, but it is "seven".');
  });

  it('explains a bad date', () => {
    const p = problemsFor((d) => (d.run.started_at = 'last Tuesday'));
    expect(p[0]).toMatch(/^Run, started at is "last Tuesday", which is not a valid date and time/);
  });

  it('explains a bbox with the wrong number of values', () => {
    const p = problemsFor((d) => ((d.flags[0].locations![0] as { bbox: number[] }).bbox = [1, 2, 3]));
    expect(p).toContain('Flag 1 (F001), location 1, bbox must have exactly 4 numbers (left, top, right, bottom), but it has 3.');
  });

  it('caps a long list of problems', () => {
    const d = demoJob();
    for (const f of d.flags) delete (f as Partial<typeof f>).title;
    for (const l of d.takeoff_lines) delete (l as Partial<typeof l>).item;
    const r = checkResultData(d, 5);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems).toHaveLength(6);
      expect(r.problems[5]).toMatch(/^And \d+ more problems\.$/);
    }
  });

  it('messages use plain words with no semicolons or long dashes', () => {
    const p = problemsFor((d) => {
      (d.flags[0] as { category: string }).category = 'other';
      delete (d.run as Partial<typeof d.run>).kit_version;
      (d.sheets![0] as { page: number }).page = 0;
    });
    for (const m of p) expect(m).not.toMatch(/[;\u2014\u2013]/);
  });
});

const fullSchemaPath = resolve(__dirname, '../../contract/schema/takeoff_result.schema.json');
describe.skipIf(!existsSync(fullSchemaPath))('contract copy', () => {
  it('src/contract has the same rules as the contract (only descriptions removed)', () => {
    const full = JSON.parse(readFileSync(fullSchemaPath, 'utf8'));
    expect(publicSchema).toEqual(stripDescriptions(full));
  });
});
