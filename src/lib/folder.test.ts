import { describe, expect, it } from 'vitest';
import { findProgressFile, findResultFile, foundDetail, foundLine, fromInputFiles, matchByName, matchByPageCount, type FolderItem } from './folder';
import { nextToReview, reviewOrder } from './filters';
import { emptyTriage, moveFlag, restoreChange } from './triage';
import { demoJob } from './testdata';
import type { DocumentRef } from '../types';

// Invented names only.
const item = (path: string, lastModified = 0): FolderItem => ({ path, file: new File(['x'], path.split('/').pop()!, { lastModified }) });
const doc = (id: string, file: string, page_count = 10): DocumentRef => ({ id, file, page_count });

describe('finding the files in a job folder', () => {
  it('takes the newest result file, preferring the top of the folder', () => {
    const items = [item('result.json', 100), item('result_run2.json', 300), item('agent_output/result.json', 900), item('notes.pdf')];
    expect(findResultFile(items)?.path).toBe('result_run2.json');
    expect(findResultFile([item('out/result_a.json', 1), item('out/result_b.json', 2)])?.path).toBe('out/result_b.json');
    expect(findResultFile([item('drawings.pdf')])).toBeNull();
  });

  it('finds the progress file only at the top of the folder', () => {
    expect(findProgressFile([item('review_progress.json', 1), item('review_progress (1).json', 5)])?.path).toBe('review_progress (1).json');
    expect(findProgressFile([item('old/review_progress.json')])).toBeNull();
  });

  it('reads paths from a folder upload without the folder name', () => {
    const f = new File(['x'], 'plan.pdf');
    Object.defineProperty(f, 'webkitRelativePath', { value: 'Demo Job/1_pdfs/plan.pdf' });
    const r = new File(['{}'], 'result.json');
    Object.defineProperty(r, 'webkitRelativePath', { value: 'Demo Job/result.json' });
    const notes = new File(['x'], 'notes.txt');
    Object.defineProperty(notes, 'webkitRelativePath', { value: 'Demo Job/notes.txt' });
    const picked = fromInputFiles([f, r, notes]);
    expect(picked.name).toBe('Demo Job');
    expect(picked.items.map((i) => i.path)).toEqual(['1_pdfs/plan.pdf', 'result.json']);
  });
});

describe('matching drawings to PDFs', () => {
  it('matches by path, then by file name, then loosely', () => {
    const docs = [doc('a', 'pdfs/arch_set.pdf'), doc('b', 'pdfs/Interior Set.pdf'), doc('c', 'pdfs/spec-book.pdf')];
    const items = [item('pdfs/arch_set.pdf'), item('pdfs_clean/arch_set.pdf'), item('elsewhere/interior set.PDF'), item('Spec Book.pdf'), item('extra.pdf')];
    const m = matchByName(docs, items);
    expect(m.matched.a.path).toBe('pdfs/arch_set.pdf');
    expect(m.matched.b.path).toBe('elsewhere/interior set.PDF');
    expect(m.matched.c.path).toBe('Spec Book.pdf');
    expect(m.missing).toEqual([]);
    expect(m.spare.map((s) => s.path).sort()).toEqual(['extra.pdf', 'pdfs_clean/arch_set.pdf']);
  });

  it('prefers the copy in the folder the result file names', () => {
    const m = matchByName([doc('a', 'input/plan.pdf')], [item('input_clean/plan.pdf'), item('input/plan.pdf')]);
    expect(m.matched.a.path).toBe('input/plan.pdf');
  });

  it('falls back to page count only when one PDF has it', () => {
    const docs = [doc('a', 'arch.pdf', 108), doc('b', 'id.pdf', 66), doc('c', 'spec.pdf', 28)];
    const x = item('renamed.pdf');
    const y = item('other-a.pdf');
    const z = item('other-b.pdf');
    const r = matchByPageCount(docs, [
      { item: x, pages: 108 },
      { item: y, pages: 66 },
      { item: z, pages: 66 },
    ]);
    expect(r.matched.a).toBe(x);
    expect(r.matched.b).toBeUndefined();
    expect(r.unsure.b).toEqual([y, z]);
    expect(r.matched.c).toBeUndefined();
  });

  it('says what was found in one plain line', () => {
    expect(foundLine('Demo Tower', 9, 1, 1)).toBe('Demo Tower: 9 flags, 1 drawing set found');
    expect(foundLine('Demo Tower', 1, 2, 3)).toBe('Demo Tower: 1 flag, 2 drawing sets found. 1 other is not in this folder');
    expect(foundDetail(9, 1, 1)).toBe('9 flags, 1 drawing set found');
    expect(foundLine('Demo Tower', 4, 0, 2)).toBe('Demo Tower: 4 flags. None of its 2 drawing sets are in this folder');
  });
});

describe('review order', () => {
  const flags = demoJob().flags;

  it('puts high severity first, then by number', () => {
    const order = reviewOrder(flags);
    const rank = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < order.length; i++) {
      const a = order[i - 1];
      const b = order[i];
      expect(rank[a.severity] < rank[b.severity] || (a.severity === b.severity && a.number < b.number)).toBe(true);
    }
  });

  it('moves to the next open flag, skips skipped ones and goes round once', () => {
    const order = reviewOrder(flags);
    const open = order.filter((f) => f.status === 'open');
    expect(nextToReview(order, -1, new Set())?.id).toBe(open[0].id);
    const at = order.indexOf(open[0]);
    expect(nextToReview(order, at, new Set([open[1].id]))?.id).toBe(open[2]?.id ?? open[0].id);
    expect(nextToReview(order, at, new Set(open.map((f) => f.id)))).toBeNull();
  });

  it('undo puts a flag back the way it was', () => {
    let s = emptyTriage('a', 'b');
    s = moveFlag(s, 'F001', 'answered_by_pm', 'Yes');
    const before = s.changes.F001;
    s = moveFlag(s, 'F001', 'needs_rfi');
    expect(restoreChange(s, 'F001', before).changes.F001).toEqual(before);
    expect(restoreChange(s, 'F002', undefined).changes.F002).toBeUndefined();
    expect(restoreChange(s, 'F001', undefined).changes.F001).toBeUndefined();
  });
});
