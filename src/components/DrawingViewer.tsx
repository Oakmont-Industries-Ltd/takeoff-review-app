import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useJob } from '../store';
import { bboxToCss, boxesAtPoint, zoomForBox } from '../lib/bbox';
import { SeverityBadge } from './Badges';
import { ZoomInIcon, ZoomOutIcon } from './Icons';
import { sheetLabel } from '../lib/sheets';
import { annotationOptions, type PDFDocumentProxy, type PDFPageProxy } from '../lib/pdf';
import { readHideMarkups, writeHideMarkups } from '../lib/markups';
import { indexSheetText } from '../lib/extras';
import type { BBox, Severity } from '../types';
import { PickPdfButton } from './PickPdfButton';

// The low detail copy of the whole page stays under this many pixels.
const BASE_MAX_PIXELS = 4_000_000;
/** Most pixels per PDF point. Past this the drawing only gets blurrier. */
const MAX_ZOOM = 8;
/** Zoom levels, in times the fit-to-width size. Shown as Fit, 2x, 4x and so on. */
const LEVELS = [1, 2, 4, 8, 16, 32];
/** When jumping to a flag, the box takes up about this share of the view, so the room around it shows. */
const BOX_SHARE = 0.15;

export function zoomLabel(level: number): string {
  return level <= 1 ? 'Fit' : `${level}x`;
}

/** The zoom level nearest to a wanted zoom, from the levels that fit under the maximum. */
function nearestLevel(times: number, levels: number[]): number {
  let best = levels[0];
  for (const l of levels) if (Math.abs(Math.log2(l / times)) < Math.abs(Math.log2(best / times))) best = l;
  return best;
}

interface PageBox {
  flagId: string;
  number: number;
  title: string;
  severity: Severity;
  bbox: BBox;
  locIndex: number;
}

type RenderTask = ReturnType<PDFPageProxy['render']>;

export function DrawingViewer() {
  const { result, pdfFiles, getPdf, view, showPage, setZoom, liveFlags, selection, selectFlag, focus, sheetIndex } = useJob();
  // The PDF's own marks (an estimator's highlights and so on). The flag boxes always show.
  const [hideMarkups, setHideMarkups] = useState(readHideMarkups);
  const scrollRef = useRef<HTMLDivElement>(null);
  const baseCanvas = useRef<HTMLCanvasElement>(null);
  const detailCanvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [pageSize, setPageSize] = useState<{ w: number; h: number } | null>(null);
  const [viewerSize, setViewerSize] = useState({ w: 800, h: 600 });
  const [scrollTick, setScrollTick] = useState(0);
  const [flashKey, setFlashKey] = useState<number | null>(null);
  // A spot on the page (in points) to bring to a spot in the viewer once the page is drawn at zoom z.
  const anchor = useRef<{ x: number; y: number; sx: number; sy: number; z: number } | null>(null);
  const renderedZoom = useRef<number | null>(null);
  const handledFocus = useRef<number | null>(null);
  const baseTask = useRef<RenderTask | null>(null);
  const detailTask = useRef<RenderTask | null>(null);

  const docId = view.docId;
  const docRef = result?.documents.find((d) => d.id === docId) ?? null;
  const file = docId ? pdfFiles[docId] : undefined;

  // Watch the viewer size, for fit to width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewerSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setViewerSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [file]);

  // Open the PDF for the chosen drawing file.
  useEffect(() => {
    setPdf(null);
    setPdfError(null);
    if (!docId || !file) return;
    let alive = true;
    getPdf(docId)
      ?.then((d) => alive && setPdf(d))
      .catch(() => alive && setPdfError('This PDF could not be opened. It may be damaged or the wrong file. Pick it again on the Overview page.'));
    return () => {
      alive = false;
    };
  }, [docId, file, getPdf]);

  // Load only the page on screen.
  useEffect(() => {
    setPage(null);
    if (!pdf) return;
    const n = Math.min(Math.max(view.page, 1), pdf.numPages);
    let alive = true;
    let loaded: PDFPageProxy | null = null;
    pdf
      .getPage(n)
      .then((p) => {
        loaded = p;
        if (!alive) return;
        const vp = p.getViewport({ scale: 1 });
        setPageSize({ w: vp.width, h: vp.height });
        setPage(p);
      })
      .catch(() => alive && setPdfError(`Page ${n} could not be read from this PDF. Try another page, or pick the PDF again on the Overview page.`));
    return () => {
      alive = false;
      loaded?.cleanup();
    };
  }, [pdf, view.page]);

  const fitZoom = pageSize ? Math.max((viewerSize.w - 24) / pageSize.w, 0.01) : 1;
  // view.zoom is in times the fit-to-width size. null means fit.
  const levels = LEVELS.filter((l) => l === 1 || fitZoom * l <= MAX_ZOOM);
  const level = view.zoom ?? 1;
  const zoom = fitZoom * level;
  const cssW = pageSize ? pageSize.w * zoom : 0;
  const cssH = pageSize ? pageSize.h * zoom : 0;

  // Zoom to a flag's box when a flag is clicked.
  useEffect(() => {
    if (!focus || !pageSize || !page) return;
    if (handledFocus.current === focus.key) return;
    if (focus.docId !== docId || focus.page !== page.pageNumber) return;
    handledFocus.current = focus.key;
    if (!focus.bbox) {
      setZoom(null);
      return;
    }
    const wanted = zoomForBox(focus.bbox, viewerSize.w, viewerSize.h, fitZoom, MAX_ZOOM, BOX_SHARE);
    const lvl = nearestLevel(wanted / fitZoom, levels);
    const z = fitZoom * lvl;
    const cx = (focus.bbox[0] + focus.bbox[2]) / 2;
    const cy = (focus.bbox[1] + focus.bbox[3]) / 2;
    // sx and sy of -1 mean the middle of the viewer, measured when scrolling.
    anchor.current = { x: cx, y: cy, sx: -1, sy: -1, z };
    setFlashKey(focus.key);
    // If the page is already drawn at this zoom, scroll now. Otherwise scroll after the zoom change.
    if (renderedZoom.current !== null && Math.abs(renderedZoom.current - z) < 1e-9) applyAnchor(z);
    else setZoom(lvl === 1 ? null : lvl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, pageSize, page, docId]);

  const applyAnchor = useCallback((z: number) => {
    const el = scrollRef.current;
    const a = anchor.current;
    if (!el || !a || Math.abs(a.z - z) > 1e-9) return;
    el.scrollLeft = a.x * z + PAD - (a.sx < 0 ? el.clientWidth / 2 : a.sx);
    el.scrollTop = a.y * z + PAD - (a.sy < 0 ? el.clientHeight / 2 : a.sy);
    anchor.current = null;
  }, []);

  // Keep the same spot in view after zooming.
  useLayoutEffect(() => {
    renderedZoom.current = pageSize ? zoom : null;
    if (anchor.current) applyAnchor(zoom);
  }, [zoom, pageSize, applyAnchor]);

  /** next is a zoom level (times fit), or null for fit. */
  const changeZoom = (next: number | null) => {
    const lvl = next === null ? 1 : Math.max(1, Math.min(levels[levels.length - 1], next));
    const el = scrollRef.current;
    if (el && pageSize) {
      const sx = el.clientWidth / 2;
      const sy = el.clientHeight / 2;
      anchor.current = { x: (el.scrollLeft + sx - PAD) / zoom, y: (el.scrollTop + sy - PAD) / zoom, sx, sy, z: fitZoom * lvl };
    }
    setZoom(lvl === 1 ? null : lvl);
  };
  const shownLevel = nearestLevel(level, levels);
  const stepZoom = (dir: 1 | -1) => {
    const i = levels.indexOf(shownLevel);
    changeZoom(levels[Math.max(0, Math.min(levels.length - 1, i + dir))]);
  };

  // Draw a low detail copy of the whole page.
  useEffect(() => {
    const canvas = baseCanvas.current;
    if (!page || !canvas || !pageSize) return;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(zoom * dpr, Math.sqrt(BASE_MAX_PIXELS / (pageSize.w * pageSize.h)));
    const vp = page.getViewport({ scale });
    baseTask.current?.cancel();
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    const task = page.render({ canvas, viewport: vp, ...annotationOptions(hideMarkups) });
    baseTask.current = task;
    task.promise.catch(() => {});
    return () => task.cancel();
  }, [page, pageSize, zoom, hideMarkups]);

  // Draw the part on screen in full detail when zoomed in.
  useEffect(() => {
    const canvas = detailCanvas.current;
    const el = scrollRef.current;
    if (!page || !canvas || !el || !pageSize) return;
    const dpr = window.devicePixelRatio || 1;
    const baseScale = Math.min(zoom * dpr, Math.sqrt(BASE_MAX_PIXELS / (pageSize.w * pageSize.h)));
    if (zoom * dpr <= baseScale * 1.05) {
      canvas.style.display = 'none';
      return;
    }
    const timer = setTimeout(() => {
      const left = Math.max(0, el.scrollLeft - PAD);
      const top = Math.max(0, el.scrollTop - PAD);
      const right = Math.min(cssW, el.scrollLeft - PAD + el.clientWidth);
      const bottom = Math.min(cssH, el.scrollTop - PAD + el.clientHeight);
      const w = right - left;
      const h = bottom - top;
      if (w <= 0 || h <= 0) return;
      const vp = page.getViewport({ scale: zoom * dpr, offsetX: -left * dpr, offsetY: -top * dpr });
      detailTask.current?.cancel();
      const off = document.createElement('canvas');
      off.width = Math.ceil(w * dpr);
      off.height = Math.ceil(h * dpr);
      const task = page.render({ canvas: off, viewport: vp, ...annotationOptions(hideMarkups) });
      detailTask.current = task;
      task.promise
        .then(() => {
          canvas.width = off.width;
          canvas.height = off.height;
          canvas.getContext('2d')?.drawImage(off, 0, 0);
          canvas.style.left = `${left}px`;
          canvas.style.top = `${top}px`;
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
          canvas.style.display = 'block';
        })
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [page, pageSize, zoom, scrollTick, cssW, cssH, hideMarkups]);

  // Hide the sharp copy while the view moves, so it never sits in the wrong place.
  useEffect(() => {
    if (detailCanvas.current) detailCanvas.current.style.display = 'none';
  }, [zoom, page, hideMarkups]);

  // Every flag location on this page.
  const boxes = useMemo(() => {
    const out: PageBox[] = [];
    if (!page) return out;
    for (const f of liveFlags) {
      (f.locations ?? []).forEach((loc, i) => {
        if (loc.document_id === docId && loc.page === page.pageNumber && loc.bbox) {
          out.push({ flagId: f.id, number: f.number, title: f.title, severity: f.severity, bbox: loc.bbox, locIndex: i });
        }
      });
    }
    // Selected flag on top.
    return out.sort((a, b) => Number(a.flagId === selection.flagId) - Number(b.flagId === selection.flagId));
  }, [liveFlags, docId, page, selection.flagId]);

  // When a click lands on more than one flag box, list those flags to pick from.
  const [picker, setPicker] = useState<{ left: number; top: number; boxes: PageBox[] } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  // Keep the list fully inside the visible drawing area, even when the side panel narrows it.
  useLayoutEffect(() => {
    const el = pickerRef.current;
    const area = scrollRef.current;
    if (!picker || !el || !area) return;
    const a = area.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const margin = 8;
    let dx = 0;
    let dy = 0;
    if (r.right > a.right - margin) dx = a.right - margin - r.right;
    if (r.left + dx < a.left + margin) dx = a.left + margin - r.left;
    if (r.bottom > a.bottom - margin) dy = a.bottom - margin - r.bottom;
    if (r.top + dy < a.top + margin) dy = a.top + margin - r.top;
    if (dx || dy) setPicker({ ...picker, left: picker.left + dx, top: picker.top + dy });
  }, [picker]);
  useEffect(() => setPicker(null), [page, zoom, docId]);
  useEffect(() => {
    if (!picker) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicker(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picker]);
  const onBoxClick = (e: React.MouseEvent, b: PageBox) => {
    const pageEl = (e.currentTarget as HTMLElement).closest('.page') as HTMLElement | null;
    // A keyboard press has no pointer position, so open the box that has focus.
    if (!pageEl || !pageSize || e.detail === 0) {
      setPicker(null);
      selectFlag(b.flagId, { locIndex: b.locIndex, focus: false });
      return;
    }
    const rect = pageEl.getBoundingClientRect();
    const scale = cssW / pageSize.w;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hits = boxesAtPoint(boxes, px / scale, py / scale, 3 / scale);
    if (hits.length > 1) {
      setPicker({ left: px + 8, top: py + 8, boxes: hits });
    } else {
      setPicker(null);
      const one = hits[0] ?? b;
      selectFlag(one.flagId, { locIndex: one.locIndex, focus: false });
    }
  };

  // Drag the drawing to move around.
  const drag = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.markup, .box-picker')) return;
    setPicker(null);
    const el = scrollRef.current!;
    drag.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const el = scrollRef.current!;
    el.scrollLeft = d.sl - (e.clientX - d.x);
    el.scrollTop = d.st - (e.clientY - d.y);
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  if (!result) return null;

  const docSheets = (result.sheets ?? []).filter((s) => s.document_id === docId);
  const currentSheet = docSheets.find((s) => s.page === view.page);
  const pageCount = pdf?.numPages ?? docRef?.page_count ?? 1;
  // From drawings_by_sheet/_index.csv when the job folder has it. Otherwise the page number alone, as before.
  const fromIndex = docId ? indexSheetText(sheetIndex, docId, view.page) : null;
  // The sheet picker already names a sheet the result file lists. Show the index's name only when it adds something.
  const indexSheet = fromIndex && !(currentSheet?.sheet_number && fromIndex.full.startsWith(`${currentSheet.sheet_number}  `)) ? fromIndex : null;

  return (
    <div className="viewer">
      <div className="viewer-bar">
        {result.documents.length > 1 && (
          <select
            aria-label="Drawing file"
            value={docId ?? ''}
            onChange={(e) => {
              const first = (result.sheets ?? []).find((s) => s.document_id === e.target.value);
              showPage(e.target.value, first?.page ?? 1);
              setZoom(null);
            }}
          >
            {result.documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title ?? d.file.split('/').pop()}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Sheet"
          className="sheet-select"
          title={currentSheet ? sheetLabel(currentSheet, currentSheet.page).full : undefined}
          value={currentSheet ? String(currentSheet.page) : ''}
          onChange={(e) => {
            if (docId && e.target.value) {
              showPage(docId, Number(e.target.value));
              setZoom(null);
            }
          }}
        >
          {!currentSheet && <option value="">Page {view.page}</option>}
          {docSheets.map((s) => (
            <option key={s.page} value={s.page} title={sheetLabel(s, s.page).full}>
              {sheetLabel(s, s.page).text}
            </option>
          ))}
        </select>
        <span className="page-nav">
          <button
            className="icon-btn"
            disabled={!docId || view.page <= 1}
            onClick={() => docId && showPage(docId, view.page - 1)}
            title="Previous page"
            aria-label="Previous page"
          >
            &lsaquo;
          </button>
          <span>
            Page {view.page} of {pageCount}
          </span>
          <button
            className="icon-btn"
            disabled={!docId || view.page >= pageCount}
            onClick={() => docId && showPage(docId, view.page + 1)}
            title="Next page"
            aria-label="Next page"
          >
            &rsaquo;
          </button>
        </span>
        {indexSheet && (
          <span className="index-sheet" title={indexSheet.full}>
            {indexSheet.text}
          </span>
        )}
        <span className="zoom">
          <button className="icon-btn" onClick={() => stepZoom(-1)} disabled={shownLevel <= 1} title="Zoom out" aria-label="Zoom out">
            <ZoomOutIcon />
          </button>
          <select aria-label="Zoom" className="zoom-select" value={String(shownLevel)} onChange={(e) => changeZoom(Number(e.target.value))}>
            {levels.map((l) => (
              <option key={l} value={l}>
                {zoomLabel(l)}
              </option>
            ))}
          </select>
          <button
            className="icon-btn"
            onClick={() => stepZoom(1)}
            disabled={shownLevel >= levels[levels.length - 1]}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomInIcon />
          </button>
        </span>
        <label className="markups-switch" title="Hide the marks already saved in this PDF, such as an estimator's highlights. Flag boxes still show.">
          <input
            type="checkbox"
            role="switch"
            checked={hideMarkups}
            onChange={(e) => {
              setHideMarkups(e.target.checked);
              writeHideMarkups(e.target.checked);
            }}
          />
          Hide markups
        </label>
      </div>
      {!docId && (
        <div className="viewer-empty">
          <p>This job lists no drawing files, so there is nothing to show here.</p>
          <p>The flags, takeoff and RFI log still work.</p>
        </div>
      )}
      {docId && !file && (
        <div className="viewer-empty">
          <p>
            The drawing <strong>{docRef?.file.split('/').pop()}</strong> was not in the job folder. Pick it from this computer to see the flag boxes.
          </p>
          <PickPdfButton docId={docId} primary />
        </div>
      )}
      {pdfError && <div className="viewer-empty error">{pdfError}</div>}
      {file && !pdfError && (
        <div
          className="viewer-scroll"
          ref={scrollRef}
          onScroll={() => setScrollTick((t) => t + 1)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {!page && <div className="viewer-loading">Loading page…</div>}
          {page && pageSize && (
            <div className="page" style={{ width: cssW, height: cssH, margin: PAD }}>
              <canvas ref={baseCanvas} className="page-base" style={{ width: cssW, height: cssH }} />
              <canvas ref={detailCanvas} className="page-detail" />
              <div className="markups">
                {boxes.map((b) => {
                  const css = bboxToCss(b.bbox, pageSize.w, cssW);
                  const selected = b.flagId === selection.flagId;
                  const current = selected && b.locIndex === selection.locIndex;
                  return (
                    <button
                      key={`${b.flagId}-${b.locIndex}-${flashKey && current ? flashKey : ''}`}
                      className={`markup markup-${b.severity}${selected ? ' selected' : ''}${current && flashKey ? ' flash' : ''}`}
                      style={{
                        left: css.left,
                        top: css.top,
                        width: css.width,
                        height: css.height,
                      }}
                      title={`Flag ${b.number}: ${b.title}`}
                      aria-label={`Flag ${b.number}`}
                      onClick={(e) => onBoxClick(e, b)}
                    >
                      <span className="markup-num">
                        {b.number}
                      </span>
                    </button>
                  );
                })}
              </div>
              {picker && (
                <div ref={pickerRef} className="box-picker" role="dialog" aria-label="Flags here" style={{ left: picker.left, top: picker.top }}>
                  <div className="box-picker-head">
                    <span>{picker.boxes.length} flags here. Pick one.</span>
                    <button className="link" onClick={() => setPicker(null)} aria-label="Close">
                      Close
                    </button>
                  </div>
                  <ul>
                    {picker.boxes.map((b) => (
                      <li key={`${b.flagId}-${b.locIndex}`}>
                        <button
                          onClick={() => {
                            setPicker(null);
                            selectFlag(b.flagId, { locIndex: b.locIndex, focus: false });
                          }}
                        >
                          <strong>Flag {b.number}</strong>
                          <SeverityBadge severity={b.severity} />
                          <span className="box-picker-title">{b.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const PAD = 12;
