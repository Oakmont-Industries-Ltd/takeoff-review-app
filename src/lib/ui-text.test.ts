import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as labels from './labels';

// Fails if an em dash, en dash or emoji gets into anything Mike reads:
// the app source (every string and JSX text), index.html, the demo job, README.md and docs/.
const ROOT = join(import.meta.dirname, '..', '..');
const BAD = /[–—]|\p{Extended_Pictographic}|\p{Regional_Indicator}|️/u;

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(tsx?|css|html|md|json)$/.test(name)) out.push(p);
  }
  return out;
}

function findBad(path: string): string[] {
  const found: string[] = [];
  readFileSync(path, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      const m = line.match(BAD);
      if (m) found.push(`${relative(ROOT, path)}:${i + 1} has "${m[0]}" (U+${m[0].codePointAt(0)!.toString(16).toUpperCase()})`);
    });
  return found;
}

describe('UI text has no long dashes or emoji', () => {
  it('the pattern catches what it should', () => {
    // Only long-established emoji here. Which symbols count as Extended_Pictographic depends on the
    // Unicode data in the running Node version, so borderline ones (such as U+2691) are left out.
    for (const s of ['a — b', 'a – b', 'Done ✅', 'Nice ✨', 'Star ⭐']) expect(s).toMatch(BAD);
    for (const s of ['Plain words, a hyphen-ok and an ellipsis…', 'Page 3 of 9', '3\'-0" x 6\'-8"']) expect(s).not.toMatch(BAD);
  });

  it('app source, page, demo job and docs are clean', () => {
    const targets = [
      ...files(join(ROOT, 'src')).filter((p) => !p.endsWith('ui-text.test.ts')),
      join(ROOT, 'index.html'),
      join(ROOT, 'README.md'),
      ...(existsSync(join(ROOT, 'docs')) ? files(join(ROOT, 'docs')) : []),
      join(ROOT, 'public', 'demo', 'demo-job.json'),
    ];
    const problems = targets.flatMap(findBad);
    expect(problems).toEqual([]);
  });

  it('every label table is clean', () => {
    for (const value of Object.values(labels)) {
      if (value && typeof value === 'object') {
        for (const text of Object.values(value as Record<string, unknown>)) {
          if (typeof text === 'string') expect(text).not.toMatch(BAD);
        }
      }
    }
  });

  it('code words become plain words', () => {
    expect(labels.plainWords('scope_tbc')).toBe('Scope to be confirmed');
    expect(labels.plainWords('by_others')).toBe('By others');
    expect(labels.plainWords('door')).toBe('Door');
    expect(labels.LINE_STATUS_LABEL.scope_tbc).toBe('To be confirmed');
    expect(labels.LINE_STATUS_LABEL.by_others).toBe('By others');
    expect(labels.scopeLabel('some_new_scope')).toBe('Some new scope');
  });
});
