import type { BBox } from '../types';

export interface CssBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Turns a bbox from the result file into pixel positions on the rendered page.
 * The bbox is [x0, y0, x1, y1] in PDF points with the origin at the TOP-LEFT of the page
 * (the way PyMuPDF reports it), so no flip is needed. We only scale by
 * rendered page width in pixels / page width in points.
 */
export function bboxToCss(bbox: BBox, pageWidthPts: number, renderedWidthPx: number): CssBox {
  const scale = renderedWidthPx / pageWidthPts;
  const x0 = Math.min(bbox[0], bbox[2]);
  const x1 = Math.max(bbox[0], bbox[2]);
  const y0 = Math.min(bbox[1], bbox[3]);
  const y1 = Math.max(bbox[1], bbox[3]);
  return {
    left: x0 * scale,
    top: y0 * scale,
    width: (x1 - x0) * scale,
    height: (y1 - y0) * scale,
  };
}

/** Zoom level (pixels per PDF point) that makes a box fill a part of the viewer, within limits. */
export function zoomForBox(
  bbox: BBox,
  viewerWidthPx: number,
  viewerHeightPx: number,
  minZoom: number,
  maxZoom: number,
  share = 0.2,
): number {
  const w = Math.max(Math.abs(bbox[2] - bbox[0]), 1);
  const h = Math.max(Math.abs(bbox[3] - bbox[1]), 1);
  const z = Math.min((viewerWidthPx * share) / w, (viewerHeightPx * share) / h);
  return Math.max(minZoom, Math.min(maxZoom, z));
}

/**
 * The boxes under a point (in PDF points), one per flag, with the box drawn on top first.
 * Boxes later in the list are drawn on top. tolerance widens each box a little,
 * because very small boxes are drawn a few pixels bigger than they are.
 */
export function boxesAtPoint<T extends { flagId: string; bbox: BBox }>(boxes: T[], x: number, y: number, tolerance = 0): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i];
    const x0 = Math.min(b.bbox[0], b.bbox[2]) - tolerance;
    const x1 = Math.max(b.bbox[0], b.bbox[2]) + tolerance;
    const y0 = Math.min(b.bbox[1], b.bbox[3]) - tolerance;
    const y1 = Math.max(b.bbox[1], b.bbox[3]) + tolerance;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !seen.has(b.flagId)) {
      seen.add(b.flagId);
      out.push(b);
    }
  }
  return out;
}
