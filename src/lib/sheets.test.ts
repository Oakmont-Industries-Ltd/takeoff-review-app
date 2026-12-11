import { describe, expect, it } from 'vitest';
import { sheetLabel, shortTitle } from './sheets';
import { boxesAtPoint } from './bbox';

describe('sheet labels (fix 4)', () => {
  it('cuts long titles to about 40 characters and keeps the full title for hover', () => {
    const title = 'DEMO TOWER - LEVEL 3 TO 9 TYPICAL FLOOR PLAN - NOTES AND REVISION BLOCK';
    const short = shortTitle(title);
    expect(short.length).toBeLessThanOrEqual(41);
    expect(short.endsWith('…')).toBe(true);
    const lab = sheetLabel({ sheet_number: 'A-201', page: 1, title }, 1);
    expect(lab.text.startsWith('A-201')).toBe(true);
    expect(lab.full).toBe(`A-201  ${title}`);
  });
  it('leaves short titles alone and uses the page when there is no sheet number', () => {
    expect(sheetLabel({ sheet_number: 'A1', page: 1, title: 'PLAN' }, 1).text).toBe('A1  PLAN');
    expect(sheetLabel(undefined, 7).text).toBe('Page 7');
  });
});

describe('overlapping boxes (fix 5)', () => {
  const boxes = [
    { flagId: 'F1', bbox: [0, 0, 100, 100] as [number, number, number, number] },
    { flagId: 'F2', bbox: [50, 50, 150, 150] as [number, number, number, number] },
    { flagId: 'F2', bbox: [60, 60, 70, 70] as [number, number, number, number] },
  ];
  it('lists every flag under the click once, top box first', () => {
    expect(boxesAtPoint(boxes, 65, 65).map((b) => b.flagId)).toEqual(['F2', 'F1']);
    expect(boxesAtPoint(boxes, 10, 10).map((b) => b.flagId)).toEqual(['F1']);
    expect(boxesAtPoint(boxes, 300, 300)).toEqual([]);
  });
});
