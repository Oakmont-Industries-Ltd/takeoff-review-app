import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BBox, TakeoffResult } from './types';
import { checkResultText } from './lib/schema';
import { matchPdf, isPdf, sortPicked, NO_JSON_MESSAGE, type OpenFailure } from './lib/files';
import {
  PROGRESS_FILE,
  findProgressFile,
  findResultFile,
  folderPermission,
  matchByName,
  matchByPageCount,
  writeProgress,
  type PickedFolder,
} from './lib/folder';
import { EXTRAS_KEY, LAST_JOB_KEY, clearSavedPdfs, idbDelete, idbGet, idbSet, pdfKey, type SavedExtras, type SavedJob } from './lib/idb';
import {
  findSheetIndexFile,
  findSummaryFile,
  parseSheetIndex,
  parseSummary,
  sheetLookup,
  type JobSummary,
  type SheetLookup,
} from './lib/extras';
import { findRunStatusFile, parseRunStatus, type RunStatus } from './lib/runstatus';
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
  restoreChange,
  saveTriage,
  type LiveFlag,
  type ReviewStatus,
  type TriageChange,
  type TriageState,
} from './lib/triage';
import { EMPTY_FILTER, type FlagFilter } from './lib/filters';
import { downloadText } from './lib/excel';

export interface ViewState {
  docId: string | null;
  page: number;
  /** Zoom level in times the fit-to-width size (2, 4, 8...). null means fit to width. */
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
  /** Set with failure "running": what run_status.json says. */
  running?: RunStatus;
}

/** Where Mike's work is saved besides this browser. */
export interface SaveState {
  /** "folder": saved into the job folder by itself. "download": Mike downloads the progress file. */
  mode: 'folder' | 'download';
  folderName: string | null;
  /** The browser needs Mike's OK (one click) before the app can save into the folder. */
  needsPermission: boolean;
  savedAt: string | null;
  error: string | null;
}

interface SavedFolder {
  handle: FileSystemDirectoryHandle;
  jobId: string;
  runId: string;
}
const FOLDER_KEY = 'job-folder';

interface JobContextValue {
  loading: boolean;
  result: TakeoffResult | null;
  resultFileName: string;
  liveFlags: LiveFlag[];
  flagById: Map<string, LiveFlag>;
  pdfFiles: Record<string, File>;
  pdfNotice: string | null;
  unmatchedPdfs: File[];
  triage: TriageState | null;
  /** The building summary (<job>_summary.json), when the job folder has one. */
  summary: JobSummary | null;
  /** Sheet number and title per page (drawings_by_sheet/_index.csv), when the job folder has one. */
  sheetIndex: SheetLookup | null;
  unexported: boolean;
  filter: FlagFilter;
  setFilter: (f: FlagFilter) => void;
  selection: Selection;
  view: ViewState;
  focus: FocusRequest | null;
  openFiles: (files: File[]) => Promise<OpenOutcome>;
  openFolder: (folder: PickedFolder) => Promise<OpenOutcome>;
  save: SaveState;
  allowFolderSave: () => Promise<void>;
  skipped: ReadonlySet<string>;
  markSkipped: (flagId: string) => void;
  resetSkipped: () => void;
  restoreFlag: (flagId: string, previous: TriageChange | undefined) => void;
  addPdfs: (files: File[]) => Promise<string[]>;
  assignPdf: (docId: string, file: File) => Promise<void>;
  closeJob: () => Promise<void>;
  getPdf: (docId: string) => Promise<PDFDocumentProxy> | null;
  selectFlag: (flagId: string | null, opts?: { locIndex?: number; focus?: boolean }) => void;
  showPage: (docId: string, page: number) => void;
  setZoom: (zoom: number | null) => void;
  moveFlag: (flagId: string, status: ReviewStatus, pmAnswer?: string) => void;
  exportChanges: () => void;
  importChanges: (file: File) => Promise<string>;
}

const JobContext = createContext<JobContextValue | null>(null);

const PDF_NOT_KEPT =
  'The browser did not keep the drawing PDF, so pick it again. This happens with large files or when the browser is short on space. Your flags and changes are safe.';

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
  const [folder, setFolder] = useState<{ handle: FileSystemDirectoryHandle; permission: PermissionState } | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [summary, setSummary] = useState<JobSummary | null>(null);
  const [sheetIndex, setSheetIndex] = useState<SheetLookup | null>(null);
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
      setFolder(null);
      setSavedAt(null);
      setSaveError(null);
      setSkipped(new Set());
      setSummary(null);
      setSheetIndex(null);
    },
    [resetDocs, setTriage],
  );

  /** Reads the optional summary and sheet index. A broken one is left out with a note, and the job opens as before. */
  const applyExtras = useCallback((r: TakeoffResult, summaryText: string | null, indexText: string | null): string[] => {
    const notes: string[] = [];
    let s: JobSummary | null = null;
    let idx: SheetLookup | null = null;
    if (summaryText !== null) {
      const parsed = parseSummary(summaryText);
      if (parsed.ok) s = parsed.value;
      else notes.push(`The building summary file was not loaded, so the Building tab is not shown. ${parsed.problem}`);
    }
    if (indexText !== null) {
      const parsed = parseSheetIndex(indexText);
      if (parsed.ok) {
        const lookup = sheetLookup(parsed.value, r.documents);
        idx = lookup.size ? lookup : null;
      } else notes.push(`The sheet index was not loaded, so pages show their numbers only. ${parsed.problem}`);
    }
    setSummary(s);
    setSheetIndex(idx);
    return notes;
  }, []);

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
        const extras = await idbGet<SavedExtras>(EXTRAS_KEY).catch(() => undefined);
        if (extras && extras.jobId === checked.result.job.id && extras.runId === checked.result.run.id) {
          applyExtras(checked.result, extras.summaryText, extras.sheetIndexText);
        }
        const savedFolder = await idbGet<SavedFolder>(FOLDER_KEY).catch(() => undefined);
        if (savedFolder && savedFolder.jobId === checked.result.job.id && savedFolder.runId === checked.result.run.id) {
          setFolder({ handle: savedFolder.handle, permission: await folderPermission(savedFolder.handle, false) });
        }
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
  }, [startJob, applyExtras]);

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
        ? 'The browser could not keep a copy of the drawing PDF, probably because it is large. It works now. After a refresh, pick the PDF again.'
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
      await idbDelete(FOLDER_KEY).catch(() => {});
      await idbDelete(EXTRAS_KEY).catch(() => {});
      try {
        await idbSet(LAST_JOB_KEY, { text, fileName: jsons[0].name, savedAt: new Date().toISOString() } satisfies SavedJob);
      } catch {
        notes.push('The browser could not keep this job for next time. It works now. After a refresh, open it again.');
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

  const openFolder = useCallback(
    async (picked: PickedFolder): Promise<OpenOutcome> => {
      const where = picked.name ? `the folder "${picked.name}"` : 'this folder';
      const resultItem = findResultFile(picked.items);
      if (!resultItem) {
        // No result yet, but the takeoff tools say a run is going: show how far it has got.
        const statusItem = findRunStatusFile(picked.items);
        if (statusItem) {
          const parsed = parseRunStatus(await statusItem.file.text());
          if (parsed.ok) return { ok: false, problems: [], notes: [], failure: 'running', running: parsed.status };
        }
        return {
          ok: false,
          problems: [`There is no takeoff result file (result.json) in ${where}. Pick the job's folder, the one that holds result.json. If the job has no result.json yet, the takeoff agents have not run on it. Ask whoever runs them.`],
          notes: [],
          failure: 'no-json',
        };
      }
      const notes: string[] = [];
      const text = await resultItem.file.text();
      const checked = checkResultText(text);
      if (!checked.ok) return { ok: false, problems: checked.problems, notes, failure: checked.reason === 'schema' ? 'format' : 'error' };
      const r = checked.result;
      await clearSavedPdfs().catch(() => {});
      setPdfNotice(null);
      startJob(r, resultItem.path);
      try {
        await idbSet(LAST_JOB_KEY, { text, fileName: resultItem.path, savedAt: new Date().toISOString() } satisfies SavedJob);
      } catch {
        notes.push('The browser could not keep this job for next time. It works now. After a refresh, open it again.');
      }

      // Optional files from the takeoff tools. Without them the job opens exactly as before.
      const summaryItem = findSummaryFile(picked.items, r.job.id);
      const indexItem = findSheetIndexFile(picked.items);
      const summaryText = summaryItem ? await summaryItem.file.text().catch(() => null) : null;
      const indexText = indexItem ? await indexItem.file.text().catch(() => null) : null;
      notes.push(...applyExtras(r, summaryText, indexText));
      if (summaryText !== null || indexText !== null) {
        await idbSet(EXTRAS_KEY, { jobId: r.job.id, runId: r.run.id, summaryText, sheetIndexText: indexText } satisfies SavedExtras).catch(() => {});
      } else {
        await idbDelete(EXTRAS_KEY).catch(() => {});
      }

      // Drawings: by name first, then by page count. Ask Mike only when two PDFs could both be the one.
      const byName = matchByName(r.documents, picked.items);
      const found: Record<string, File> = {};
      for (const [id, item] of Object.entries(byName.matched)) found[id] = item.file;
      let unsure: File[] = [];
      if (byName.missing.length && byName.spare.length) {
        const counted: { item: (typeof byName.spare)[number]; pages: number }[] = [];
        for (const item of byName.spare.slice(0, 40)) {
          try {
            const doc = await openPdf(item.file);
            counted.push({ item, pages: doc.numPages });
            doc.loadingTask.destroy();
          } catch {
            // Not a readable PDF. Leave it out.
          }
        }
        const byPages = matchByPageCount(byName.missing, counted);
        for (const [id, item] of Object.entries(byPages.matched)) found[id] = item.file;
        unsure = Array.from(new Set(Object.values(byPages.unsure).flat().map((i) => i.file)));
      }
      setPdfFiles(found);
      setUnmatchedPdfs(unsure);
      if (Object.keys(found).length) await keepPdfs(found);
      if (unsure.length) notes.push('Some drawings could not be told apart. Choose which file is which below.');

      // Saved progress in the folder.
      const progress = findProgressFile(picked.items);
      if (progress) {
        const parsed = parseImport(await progress.file.text(), r.job.id, r.run.id, new Set(r.flags.map((f) => f.id)));
        if (parsed.ok) {
          const t = triageRef.current;
          if (t) {
            const merged = mergeImport(t, parsed.changes);
            const next = { ...merged, last_exported_at: merged.last_changed_at };
            setTriage(next);
            const st = storage();
            if (st) {
              try {
                saveTriage(st, next);
              } catch {
                // Storage full. The progress is still on screen.
              }
            }
          }
          notes.push(`Picked up your saved progress from ${progress.path} (${parsed.count} flag${parsed.count === 1 ? '' : 's'} already reviewed).`);
        } else {
          notes.push(`The progress file ${progress.path} was not loaded. ${parsed.problem}`);
        }
      }

      // Saving into the folder (Chrome and Edge).
      if (picked.handle) {
        const permission = await folderPermission(picked.handle, true);
        setFolder({ handle: picked.handle, permission });
        await idbSet(FOLDER_KEY, { handle: picked.handle, jobId: r.job.id, runId: r.run.id } satisfies SavedFolder).catch(() => {});
      } else {
        await idbDelete(FOLDER_KEY).catch(() => {});
      }
      return { ok: true, problems: [], notes };
    },
    [startJob, keepPdfs, setTriage, applyExtras],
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
    setFolder(null);
    await idbDelete(LAST_JOB_KEY).catch(() => {});
    await idbDelete(FOLDER_KEY).catch(() => {});
    await idbDelete(EXTRAS_KEY).catch(() => {});
    setSummary(null);
    setSheetIndex(null);
    await clearSavedPdfs().catch(() => {});
  }, [resetDocs, setTriage]);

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
    (flagId: string, status: ReviewStatus, pmAnswer?: string) => {
      updateTriage((t) => moveFlagPure(t, flagId, status, pmAnswer));
    },
    [updateTriage],
  );

  const restoreFlag = useCallback(
    (flagId: string, previous: TriageChange | undefined) => updateTriage((t) => restoreChange(t, flagId, previous)),
    [updateTriage],
  );

  const markSkipped = useCallback((flagId: string) => setSkipped((prev) => new Set(prev).add(flagId)), []);
  const resetSkipped = useCallback(() => setSkipped(new Set()), []);

  /** The progress file is named review_progress.json, so it loads by itself when it sits in the job folder. */
  const exportChanges = useCallback(() => {
    if (!triage || !result) return;
    const { file } = buildExport(triage);
    downloadText(PROGRESS_FILE, JSON.stringify(file, null, 2));
    updateTriage((t) => ({ ...t, last_exported_at: file.exported_at }));
    setSavedAt(file.exported_at);
  }, [triage, result, updateTriage]);

  // Save into the job folder after every change, when the browser allows it.
  const saving = useRef(false);
  const [saveTick, setSaveTick] = useState(0);
  useEffect(() => {
    if (!folder || folder.permission !== 'granted' || !triage || !hasUnexported(triage) || saving.current) return;
    const timer = setTimeout(async () => {
      const t = triageRef.current;
      if (!t) return;
      saving.current = true;
      try {
        const { file } = buildExport(t);
        await writeProgress(folder.handle, JSON.stringify(file, null, 2));
        setSaveError(null);
        setSavedAt(file.exported_at);
        // Only mark it saved if nothing changed while writing. Otherwise this runs again.
        if (triageRef.current === t) {
          const next = { ...t, last_exported_at: file.exported_at };
          setTriage(next);
          const st = storage();
          if (st) {
            try {
              saveTriage(st, next);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        setSaveError(
          'Your work could not be saved into the job folder. The folder may have been moved, renamed or opened somewhere else. Your work is safe in this browser.',
        );
        setFolder((f) => (f ? { ...f, permission: 'denied' } : f));
      } finally {
        saving.current = false;
        // Run again in case Mike changed something while it was writing.
        setSaveTick((n) => n + 1);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [folder, triage, setTriage, saveTick]);

  const allowFolderSave = useCallback(async () => {
    if (!folder) return;
    const permission = await folderPermission(folder.handle, true);
    setFolder({ ...folder, permission });
    if (permission === 'granted') setSaveError(null);
    else setSaveError('Saving into the job folder was not allowed. Your work is safe in this browser. To save it there by itself, open the job folder again and choose Allow when the browser asks.');
  }, [folder]);

  const save: SaveState = {
    mode: folder && folder.permission !== 'denied' ? 'folder' : 'download',
    folderName: folder?.handle.name ?? null,
    needsPermission: !!folder && folder.permission === 'prompt',
    savedAt,
    error: saveError,
  };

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
    summary,
    sheetIndex,
    unexported: hasUnexported(triage),
    filter,
    setFilter,
    selection,
    view,
    focus,
    openFiles,
    openFolder,
    save,
    allowFolderSave,
    skipped,
    markSkipped,
    resetSkipped,
    restoreFlag,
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
