import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BBox, Flag, FlagStatus, TakeoffResult } from './types';
import { checkResultText } from './lib/schema';
import { matchPdf, isPdf, sortPicked, NO_JSON_MESSAGE, type OpenFailure } from './lib/files';
import { LAST_JOB_KEY, clearSavedPdfs, idbDelete, idbGet, idbSet, pdfKey, type SavedJob } from './lib/idb';
import { openPdf, type PDFDocumentProxy } from './lib/pdf';
import {
  applyTriage,
  buildExport,
  emptyTriage,
  hasUnexported,
  loadTriage,
  mergeImport,
  moveFlag as moveFlagPure,
  parseImport,
  saveTriage,
  type TriageState,
} from './lib/triage';
import { EMPTY_FILTER, type FlagFilter } from './lib/filters';
import { downloadText } from './lib/excel';
import { safeFileName } from './lib/exports';

export interface ViewState {
  docId: string | null;
  page: number;
  /** Pixels per PDF point. null means fit to width. */
  zoom: number | null;
}

export interface FocusRequest {
  docId: string;
  page: number;
  bbox?: BBox;
  key: number;
}

export interface Selection {
  flagId: string | null;
  locIndex: number;
}

export interface OpenOutcome {
  ok: boolean;
  problems: string[];
  notes: string[];
  /** Set when ok is false. Only "format" means the file failed the schema check. */
  failure?: OpenFailure;
}

interface JobContextValue {
  loading: boolean;
  result: TakeoffResult | null;
  resultFileName: string;
  liveFlags: Flag[];
  flagById: Map<string, Flag>;
  pdfFiles: Record<string, File>;
  pdfNotice: string | null;
  unmatchedPdfs: File[];
  triage: TriageState | null;
  unexported: boolean;
  filter: FlagFilter;
  setFilter: (f: FlagFilter) => void;
  selection: Selection;
  view: ViewState;
  focus: FocusRequest | null;
  openFiles: (files: File[]) => Promise<OpenOutcome>;
  addPdfs: (files: File[]) => Promise<string[]>;
  assignPdf: (docId: string, file: File) => Promise<void>;
  closeJob: () => Promise<void>;
  getPdf: (docId: string) => Promise<PDFDocumentProxy> | null;
  selectFlag: (flagId: string | null, opts?: { locIndex?: number; focus?: boolean }) => void;
  showPage: (docId: string, page: number) => void;
  setZoom: (zoom: number | null) => void;
  moveFlag: (flagId: string, status: FlagStatus, pmAnswer?: string) => void;
  exportChanges: () => void;
  importChanges: (file: File) => Promise<string>;
}

const JobContext = createContext<JobContextValue | null>(null);

const PDF_NOT_KEPT =
  'The browser did not keep the drawing PDF, so please pick it again. This happens when the file is large or the browser is short on space. Your flags and changes are safe.';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function JobProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<TakeoffResult | null>(null);
  const [resultFileName, setResultFileName] = useState('');
  const [pdfFiles, setPdfFiles] = useState<Record<string, File>>({});
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [unmatchedPdfs, setUnmatchedPdfs] = useState<File[]>([]);
  const [triage, setTriageState] = useState<TriageState | null>(null);
  // The latest triage state, so several moves in a row all count.
  const triageRef = useRef<TriageState | null>(null);
  const setTriage = useCallback((t: TriageState | null) => {
    triageRef.current = t;
    setTriageState(t);
  }, []);
  const [filter, setFilter] = useState<FlagFilter>(EMPTY_FILTER);
  const [selection, setSelection] = useState<Selection>({ flagId: null, locIndex: 0 });
  const [view, setView] = useState<ViewState>({ docId: null, page: 1, zoom: null });
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const pdfCache = useRef(new Map<string, { file: File; promise: Promise<PDFDocumentProxy> }>());
  const focusKey = useRef(0);

  const resetDocs = useCallback(() => {
    for (const { promise } of pdfCache.current.values()) promise.then((d) => d.loadingTask.destroy()).catch(() => {});
    pdfCache.current.clear();
  }, []);

  const startJob = useCallback(
    (r: TakeoffResult, fileName: string) => {
      resetDocs();
      setResult(r);
      setResultFileName(fileName);
      const st = storage();
      setTriage(st ? loadTriage(st, r.job.id, r.run.id) : emptyTriage(r.job.id, r.run.id));
      setSelection({ flagId: null, locIndex: 0 });
      setFilter(EMPTY_FILTER);
      const firstSheet = r.sheets?.[0];
      setView({ docId: firstSheet?.document_id ?? r.documents[0]?.id ?? null, page: firstSheet?.page ?? 1, zoom: null });
      setFocus(null);
    },
    [resetDocs, setTriage],
  );

  // Bring back the last job after a refresh.
  useEffect(() => {
    (async () => {
      try {
        const saved = await idbGet<SavedJob>(LAST_JOB_KEY);
        if (!saved) return;
        const checked = checkResultText(saved.text);
        if (!checked.ok) return;
        startJob(checked.result, saved.fileName);
        const files: Record<string, File> = {};
        let missing = 0;
        for (const d of checked.result.documents) {
          const f = await idbGet<File>(pdfKey(d.id)).catch(() => undefined);
          if (f) files[d.id] = f;
          else missing++;
        }
        setPdfFiles(files);
        if (missing > 0 && Object.keys(files).length < checked.result.documents.length) {
          const hadAny = localStorage.getItem('oakmont-pdfs-picked') === '1';
          if (hadAny) setPdfNotice(PDF_NOT_KEPT);
        }
      } catch {
        // Browser storage is not available. The start screen still works.
      } finally {
        setLoading(false);
      }
    })();
  }, [startJob]);

  const keepPdfs = useCallback(async (files: Record<string, File>) => {
    let failed = false;
    for (const [docId, file] of Object.entries(files)) {
      try {
        await idbSet(pdfKey(docId), file);
      } catch {
        failed = true;
      }
    }
    try {
      localStorage.setItem('oakmont-pdfs-picked', '1');
    } catch {
      // ignore
    }
    setPdfNotice(
      failed
        ? 'The browser could not keep a copy of the drawing PDF, probably because it is large. It works now, but after a refresh you will need to pick the PDF again.'
        : null,
    );
  }, []);

  const placePdfs = useCallback(
    async (r: TakeoffResult, pdfs: File[], existing: Record<string, File>) => {
      const next = { ...existing };
      const unmatched: File[] = [];
      for (const f of pdfs) {
        const id = matchPdf(f.name, r.documents);
        if (id) next[id] = f;
        else unmatched.push(f);
      }
      // One drawing file in the job and one PDF picked: they must belong together.
      if (unmatched.length === 1 && r.documents.length === 1 && !next[r.documents[0].id]) {
        next[r.documents[0].id] = unmatched.pop()!;
      }
      const added: Record<string, File> = {};
      for (const [id, f] of Object.entries(next)) if (existing[id] !== f) added[id] = f;
      for (const id of Object.keys(added)) {
        const cached = pdfCache.current.get(id);
        if (cached) {
          cached.promise.then((d) => d.loadingTask.destroy()).catch(() => {});
          pdfCache.current.delete(id);
        }
      }
      setPdfFiles(next);
      setUnmatchedPdfs(unmatched);
      if (Object.keys(added).length) await keepPdfs(added);
      return { next, unmatched };
    },
    [keepPdfs],
  );

  const addPdfs = useCallback(
    async (files: File[]): Promise<string[]> => {
      if (!result) return ['Open a result file first.'];
      const { unmatched } = await placePdfs(result, files.filter(isPdf), pdfFiles);
      return unmatched.length ? [`Could not tell which drawing ${unmatched.map((f) => f.name).join(', ')} is. Choose it below.`] : [];
    },
    [result, pdfFiles, placePdfs],
  );

  const openFiles = useCallback(
    async (files: File[]): Promise<OpenOutcome> => {
      const { jsons, pdfs, others } = sortPicked(files);
      const notes: string[] = [];
      if (others.length) notes.push(`Skipped ${others.map((f) => f.name).join(', ')} because it is not a result file or a PDF.`);
      if (jsons.length === 0) {
        if (pdfs.length && result) {
          const names = await addPdfs(pdfs);
          return { ok: true, problems: [], notes: [...notes, ...names] };
        }
        return { ok: false, problems: [NO_JSON_MESSAGE], notes, failure: 'no-json' };
      }
      if (jsons.length > 1) notes.push(`More than one result file was picked. Opened ${jsons[0].name}.`);
      const text = await jsons[0].text();
      const checked = checkResultText(text);
      if (!checked.ok) return { ok: false, problems: checked.problems, notes, failure: checked.reason === 'schema' ? 'format' : 'error' };
      const r = checked.result;
      const sameRun = result && result.job.id === r.job.id && result.run.id === r.run.id;
      const keep = sameRun ? pdfFiles : {};
      if (!sameRun) {
        await clearSavedPdfs().catch(() => {});
        setPdfNotice(null);
      }
      startJob(r, jsons[0].name);
      try {
        await idbSet(LAST_JOB_KEY, { text, fileName: jsons[0].name, savedAt: new Date().toISOString() } satisfies SavedJob);
      } catch {
        notes.push('The browser could not keep this job for next time. It works now, but after a refresh you will need to open it again.');
      }
      const { next, unmatched } = await placePdfs(r, pdfs, keep);
      if (unmatched.length) {
        notes.push(`Could not tell which drawing ${unmatched.map((f) => f.name).join(', ')} is. Choose it below.`);
      }
      const missing = r.documents.filter((d) => !next[d.id]);
      if (missing.length) {
        notes.push(`Drawing files not picked yet: ${missing.map((d) => d.file.split('/').pop()).join(', ')}. Flags and takeoff work without them.`);
      }
      return { ok: true, problems: [], notes };
    },
    [result, pdfFiles, startJob, placePdfs, addPdfs],
  );

  const assignPdf = useCallback(
    async (docId: string, file: File) => {
      const cached = pdfCache.current.get(docId);
      if (cached) {
        cached.promise.then((d) => d.loadingTask.destroy()).catch(() => {});
        pdfCache.current.delete(docId);
      }
      setPdfFiles((prev) => ({ ...prev, [docId]: file }));
      setUnmatchedPdfs((prev) => prev.filter((f) => f !== file));
      await keepPdfs({ [docId]: file });
    },
    [keepPdfs],
  );

  const closeJob = useCallback(async () => {
    resetDocs();
    setResult(null);
    setTriage(null);
    setPdfFiles({});
    setUnmatchedPdfs([]);
    setPdfNotice(null);
    await idbDelete(LAST_JOB_KEY).catch(() => {});
    await clearSavedPdfs().catch(() => {});
  }, [resetDocs]);

  const getPdf = useCallback(
    (docId: string) => {
      const file = pdfFiles[docId];
      if (!file) return null;
      const cached = pdfCache.current.get(docId);
      if (cached && cached.file === file) return cached.promise;
      const promise = openPdf(file);
      pdfCache.current.set(docId, { file, promise });
      return promise;
    },
    [pdfFiles],
  );

  const liveFlags = useMemo(() => (result ? applyTriage(result.flags, triage) : []), [result, triage]);
  const flagById = useMemo(() => new Map(liveFlags.map((f) => [f.id, f])), [liveFlags]);

  const selectFlag = useCallback(
    (flagId: string | null, opts?: { locIndex?: number; focus?: boolean }) => {
      const locIndex = opts?.locIndex ?? 0;
      setSelection({ flagId, locIndex });
      if (!flagId || opts?.focus === false) return;
      const flag = flagById.get(flagId);
      const loc = flag?.locations?.[locIndex];
      if (!loc) return;
      focusKey.current += 1;
      setView((v) => ({ ...v, docId: loc.document_id, page: loc.page }));
      setFocus({ docId: loc.document_id, page: loc.page, bbox: loc.bbox, key: focusKey.current });
    },
    [flagById],
  );

  const showPage = useCallback((docId: string, page: number) => {
    setView((v) => ({ ...v, docId, page }));
    setFocus(null);
  }, []);

  const setZoom = useCallback((zoom: number | null) => setView((v) => ({ ...v, zoom })), []);

  const updateTriage = useCallback((change: (current: TriageState) => TriageState) => {
    if (!triageRef.current) return;
    const next = change(triageRef.current);
    setTriage(next);
    const st = storage();
    if (st) {
      try {
        saveTriage(st, next);
      } catch {
        // Storage full. Changes stay on screen and can still be exported.
      }
    }
  }, [setTriage]);

  const moveFlag = useCallback(
    (flagId: string, status: FlagStatus, pmAnswer?: string) => {
      updateTriage((t) => moveFlagPure(t, flagId, status, pmAnswer));
    },
    [updateTriage],
  );

  const exportChanges = useCallback(() => {
    if (!triage || !result) return;
    const { file } = buildExport(triage);
    const date = file.exported_at.slice(0, 10);
    downloadText(`triage-changes_${safeFileName(result.job.id)}_${safeFileName(result.run.id)}_${date}.json`, JSON.stringify(file, null, 2));
    updateTriage((t) => ({ ...t, last_exported_at: file.exported_at }));
  }, [triage, result, updateTriage]);

  const importChanges = useCallback(
    async (file: File) => {
      if (!triage || !result) return 'Open a job first.';
      const parsed = parseImport(await file.text(), result.job.id, result.run.id, new Set(result.flags.map((f) => f.id)));
      if (!parsed.ok) return parsed.problem;
      updateTriage((t) => mergeImport(t, parsed.changes));
      return `Imported ${parsed.count} change${parsed.count === 1 ? '' : 's'}.`;
    },
    [triage, result, updateTriage],
  );

  const value: JobContextValue = {
    loading,
    result,
    resultFileName,
    liveFlags,
    flagById,
    pdfFiles,
    pdfNotice,
    unmatchedPdfs,
    triage,
    unexported: hasUnexported(triage),
    filter,
    setFilter,
    selection,
    view,
    focus,
    openFiles,
    addPdfs,
    assignPdf,
    closeJob,
    getPdf,
    selectFlag,
    showPage,
    setZoom,
    moveFlag,
    exportChanges,
    importChanges,
  };

  return <JobContext.Provider value={value}>{children}</JobContext.Provider>;
}

export function useJob(): JobContextValue {
  const ctx = useContext(JobContext);
  if (!ctx) throw new Error('useJob must be used inside JobProvider');
  return ctx;
}
