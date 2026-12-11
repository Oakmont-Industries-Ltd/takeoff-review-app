import { describe, expect, it } from 'vitest';
import { NO_JSON_MESSAGE, failureText, sortPicked } from './files';
import { checkResultText } from './schema';

const file = (name: string, type = '') => ({ name, type });

describe('open a job messages (fix 3)', () => {
  it('finds when no result.json was picked', () => {
    const picked = sortPicked([file('arch.pdf', 'application/pdf'), file('notes.txt')]);
    expect(picked.jsons).toHaveLength(0);
    expect(picked.pdfs).toHaveLength(1);
    expect(picked.others).toHaveLength(1);
  });

  it('uses the plain message for no result.json, without the format line', () => {
    expect(NO_JSON_MESSAGE).toBe("No result.json was picked. Pick the job's result.json together with its drawing PDFs.");
    const t = failureText('no-json');
    expect(t.intro).toBeNull();
    expect(t.heading).not.toMatch(/format/i);
  });

  it('keeps "does not match the expected format" only for a real schema failure', () => {
    expect(failureText('format').intro).toMatch(/does not match the expected format/);
    expect(failureText('error').intro).toBeNull();
    expect(failureText(undefined).intro).toBeNull();
  });

  it('tells a schema failure apart from a file that is not JSON', () => {
    const bad = checkResultText('{ not json');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toBe('unreadable');
    const wrong = checkResultText(JSON.stringify({ schema_version: '0.1' }));
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.reason).toBe('schema');
  });
});
