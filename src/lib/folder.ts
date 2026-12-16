// Opening a job by its folder: find the newest result file, the drawing PDFs it names and the
// review progress file. The matching here is plain functions so it can be tested. The walkers at
// the bottom read a picked or dropped folder in the browser. Nothing is uploaded.
import type { DocumentRef } from '../types';
import { isRunStatusName } from './runstatus';

/** One file in the picked folder. path is relative to the folder, with "/" between parts. */
export interface FolderItem {
  path: string;
  file: File;
}

/** What a folder walk gives back. handle is set when the browser can save into the folder (Chrome, Edge). */
export interface PickedFolder {
  name: string;
  items: FolderItem[];
  handle?: FileSystemDirectoryHandle;
}

export const PROGRESS_FILE = 'review_progress.json';

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const depth = (p: string) => p.split('/').length - 1;
const normalise = (name: string) =>
  baseName(name)
    .toLowerCase()
    .replace(/\.pdf$/, '')
    .replace(/[^a-z0-9]+/g, '');

export const isResultName = (name: string) => /^result[^/]*\.json$/i.test(baseName(name));
export const isProgressName = (name: string) => /^review_progress[^/]*\.json$/i.test(baseName(name));
export const isPdfName = (name: string) => /\.pdf$/i.test(name);

function newest(items: FolderItem[]): FolderItem | null {
  if (!items.length) return null;
  return [...items].sort((a, b) => b.file.lastModified - a.file.lastModified || a.path.localeCompare(b.path))[0];
}

/** The newest result*.json. One at the top of the folder wins over any deeper down. */
export function findResultFile(items: FolderItem[]): FolderItem | null {
  const all = items.filter((i) => isResultName(i.path));
  const top = all.filter((i) => depth(i.path) === 0);
  return newest(top.length ? top : all);
}

/** The newest review_progress*.json at the top of the folder (a downloaded copy may be called "review_progress (1).json"). */
export function findProgressFile(items: FolderItem[]): FolderItem | null {
  return newest(items.filter((i) => depth(i.path) === 0 && isProgressName(i.path)));
}

export interface NameMatch {
  /** Drawing file id to the PDF found for it. */
  matched: Record<string, FolderItem>;
  /** Drawing files with no PDF found by name. */
  missing: DocumentRef[];
  /** PDFs in the folder that no drawing file took. */
  spare: FolderItem[];
}

/**
 * Finds each drawing file's PDF by name: the same path, then the same file name (the one nearest the
 * path in the result file wins), then the same name ignoring case, spaces and punctuation.
 */
export function matchByName(documents: DocumentRef[], items: FolderItem[]): NameMatch {
  const pdfs = items.filter((i) => isPdfName(i.path));
  const used = new Set<FolderItem>();
  const matched: Record<string, FolderItem> = {};
  const take = (docId: string, item: FolderItem | undefined) => {
    if (!item) return false;
    matched[docId] = item;
    used.add(item);
    return true;
  };
  const free = () => pdfs.filter((p) => !used.has(p));
  const byPath = [...pdfs].sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path));
  // Pass 1: exact path. Pass 2: same file name. Pass 3: loose name.
  for (const d of documents) take(d.id, free().find((p) => p.path.toLowerCase() === d.file.replace(/\\/g, '/').toLowerCase()));
  for (const d of documents) {
    if (matched[d.id]) continue;
    const want = baseName(d.file).toLowerCase();
    const dir = d.file.replace(/\\/g, '/').split('/').slice(0, -1).join('/').toLowerCase();
    const same = byPath.filter((p) => !used.has(p) && baseName(p.path).toLowerCase() === want);
    take(d.id, same.find((p) => p.path.toLowerCase().endsWith(`${dir}/${want}`)) ?? same[0]);
  }
  for (const d of documents) {
    if (matched[d.id]) continue;
    take(d.id, byPath.find((p) => !used.has(p) && normalise(p.path) === normalise(d.file)));
  }
  return { matched, missing: documents.filter((d) => !matched[d.id]), spare: free() };
}

export interface PageCountMatch {
  matched: Record<string, FolderItem>;
  /** Drawing files with more than one PDF of the right page count. Mike picks. */
  unsure: Record<string, FolderItem[]>;
}

/** For drawing files not found by name: a spare PDF with the same page count, when only one has it. */
export function matchByPageCount(missing: DocumentRef[], spare: { item: FolderItem; pages: number }[]): PageCountMatch {
  const matched: Record<string, FolderItem> = {};
  const unsure: Record<string, FolderItem[]> = {};
  const used = new Set<FolderItem>();
  for (const d of missing) {
    const same = spare.filter((s) => s.pages === d.page_count && !used.has(s.item)).map((s) => s.item);
    if (same.length === 1) {
      matched[d.id] = same[0];
      used.add(same[0]);
    } else if (same.length > 1) unsure[d.id] = same;
  }
  // Another drawing file may have taken one of the unsure ones.
  for (const [id, list] of Object.entries(unsure)) {
    const left = list.filter((i) => !used.has(i));
    if (left.length === 1) {
      matched[id] = left[0];
      used.add(left[0]);
      delete unsure[id];
    } else unsure[id] = left;
  }
  return { matched, unsure };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The one plain line shown after opening a folder, for example "Demo Tower: 9 flags, 1 drawing set found". */
export function foundLine(jobName: string, flagCount: number, found: number, total: number): string {
  return `${jobName}: ${foundDetail(flagCount, found, total)}`;
}

/** The same line without the job name, for under the job's title: "9 flags, 1 drawing set found". */
export function foundDetail(flagCount: number, found: number, total: number): string {
  const head = plural(flagCount, 'flag');
  if (total === 0) return head;
  if (found === 0) return `${head}. None of its ${plural(total, 'drawing set')} ${total === 1 ? 'is' : 'are'} in this folder`;
  let line = `${head}, ${plural(found, 'drawing set')} found`;
  if (total > found) line += `. ${total - found} other${total - found === 1 ? ' is' : 's are'} not in this folder`;
  return line;
}

// Browser folder walkers. Only result files, progress files and PDFs are kept, plus the optional
// files the takeoff tools may add: the building summary, the sheet index and the run status.
const isExtraName = (name: string) => /_summary\.json$/i.test(name) || name.toLowerCase() === '_index.csv' || isRunStatusName(name);
const KEEP = (name: string) => isPdfName(name) || isResultName(name) || isProgressName(name) || isExtraName(name);
const SKIP_DIR = (name: string) => name.startsWith('.') || name === 'node_modules';
const MAX_DEPTH = 4;

/** Reads a folder the browser gave a handle for (folder picker or drag in Chrome and Edge). */
export async function walkHandle(dir: FileSystemDirectoryHandle): Promise<PickedFolder> {
  const items: FolderItem[] = [];
  const walk = async (d: FileSystemDirectoryHandle, prefix: string, level: number) => {
    for await (const entry of (d as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
      if (entry.kind === 'directory') {
        if (level < MAX_DEPTH && !SKIP_DIR(entry.name)) await walk(entry as FileSystemDirectoryHandle, `${prefix}${entry.name}/`, level + 1);
      } else if (KEEP(entry.name)) {
        items.push({ path: `${prefix}${entry.name}`, file: await (entry as FileSystemFileHandle).getFile() });
      }
    }
  };
  await walk(dir, '', 0);
  return { name: dir.name, items, handle: dir };
}

/** Reads the files from an <input webkitdirectory>. Their paths start with the folder name. */
export function fromInputFiles(files: File[]): PickedFolder {
  const items: FolderItem[] = [];
  let name = '';
  for (const f of files) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const parts = rel.split('/');
    if (parts.length > 1) name = name || parts[0];
    const path = parts.length > 1 ? parts.slice(1).join('/') : rel;
    if (KEEP(f.name) && depth(path) <= MAX_DEPTH) items.push({ path, file: f });
  }
  return { name, items };
}

/** Reads a dropped folder in browsers without folder handles (Firefox, Safari). */
export async function walkEntry(root: FileSystemDirectoryEntry): Promise<PickedFolder> {
  const items: FolderItem[] = [];
  const readAll = (dir: FileSystemDirectoryEntry) =>
    new Promise<FileSystemEntry[]>((resolve, reject) => {
      const reader = dir.createReader();
      const out: FileSystemEntry[] = [];
      const next = () =>
        reader.readEntries((batch) => {
          if (!batch.length) resolve(out);
          else {
            out.push(...batch);
            next();
          }
        }, reject);
      next();
    });
  const walk = async (dir: FileSystemDirectoryEntry, prefix: string, level: number) => {
    for (const e of await readAll(dir)) {
      if (e.isDirectory) {
        if (level < MAX_DEPTH && !SKIP_DIR(e.name)) await walk(e as FileSystemDirectoryEntry, `${prefix}${e.name}/`, level + 1);
      } else if (KEEP(e.name)) {
        const file = await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej));
        items.push({ path: `${prefix}${e.name}`, file });
      }
    }
  };
  await walk(root, '', 0);
  return { name: root.name, items };
}

/** True when this browser can save into a picked folder (Chrome and Edge). */
export function canSaveToFolder(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

type PermissionHandle = FileSystemHandle & {
  queryPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

/** Whether the app may save into the folder now. ask=true shows the browser's question (needs a click). */
export async function folderPermission(handle: FileSystemDirectoryHandle, ask: boolean): Promise<PermissionState> {
  const h = handle as PermissionHandle;
  try {
    const now = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
    if (now === 'granted' || !ask || !h.requestPermission) return now;
    return await h.requestPermission({ mode: 'readwrite' });
  } catch {
    return 'denied';
  }
}

/** Writes the progress file into the job folder. */
export async function writeProgress(handle: FileSystemDirectoryHandle, text: string): Promise<void> {
  const fh = await handle.getFileHandle(PROGRESS_FILE, { create: true });
  const w = await (fh as FileSystemFileHandle & { createWritable(): Promise<FileSystemWritableFileStream> }).createWritable();
  await w.write(text);
  await w.close();
}
