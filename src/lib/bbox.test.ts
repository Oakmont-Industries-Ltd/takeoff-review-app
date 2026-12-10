import { describe, expect, it } from 'vitest';
import { bboxToCss, zoomForBox } from './bbox';

describe('bboxToCss', () => {
  it('scales by rendered width / page width, with the origin at the top-left', () => {
    // A 1000 x 500 point page drawn 2000 px wide is a scale of 2.
    expect(bboxToCss([100, 50, 150, 70], 1000, 2000)).toEqual({ left: 200, top: 100, width: 100, height: 40 });
  });

  it('does not flip y (top-left origin, as PyMuPDF reports)', () => {
    const box = bboxToCss([0, 0, 10, 10], 1000, 1000);
    expect(box.top).toBe(0);
  });

  it('keeps the box on the same spot of the drawing at any zoom', () => {
    const page = 2592;
    const bbox: [number, number, number, number] = [1214.9, 867.1, 1231.9, 877.7];
    for (const width of [800, 1296, 2592, 10368]) {
      const css = bboxToCss(bbox, page, width);
      expect(css.left / width).toBeCloseTo(1214.9 / page, 10);
      expect(css.top / width).toBeCloseTo(867.1 / page, 10);
      expect(css.width / width).toBeCloseTo(17 / page, 10);
    }
  });

  it('handles a bbox written with the corners swapped', () => {
    expect(bboxToCss([150, 70, 100, 50], 1000, 1000)).toEqual({ left: 100, top: 50, width: 50, height: 20 });
  });
});

describe('zoomForBox', () => {
  it('zooms so the box fills part of the viewer', () => {
    expect(zoomForBox([0, 0, 20, 10], 1000, 800, 0.1, 10, 0.2)).toBe(10); // capped at max
    expect(zoomForBox([0, 0, 200, 100], 1000, 800, 0.1, 10, 0.2)).toBeCloseTo(1, 5);
  });
  it('never zooms out past the minimum', () => {
    expect(zoomForBox([0, 0, 5000, 5000], 1000, 800, 0.5, 10)).toBe(0.5);
  });
});
