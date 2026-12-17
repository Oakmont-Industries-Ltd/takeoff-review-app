import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useJob, type OpenOutcome } from '../store';
import { SEVERITIES, SEVERITY_LABEL, STATUSES, STATUS_LABEL, plainWords, scopeLabel } from '../lib/labels';
import { EMPTY_FILTER } from '../lib/filters';
import { PickPdfButton } from '../components/PickPdfButton';
import { SeverityBadge } from '../components/Badges';
import { drawingSetText, formatDate, isBlank, scoreTable } from '../lib/runinfo';
import { failureText } from '../lib/files';
import { canSaveToFolder, foundDetail, fromInputFiles, walkEntry, walkHandle, type PickedFolder } from '../lib/folder';
import { RunProgress } from '../components/RunProgress';

async function fetchAsFile(url: string, name: string, type: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${name}`);
  return new File([await res.blob()], name, { type });
}

type DirPicker = (o?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle>;
type HandleItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };

export function HomePage() {
  const { result, loading } = useJob();
  const [outcome, setOutcome] = useState<OpenOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <div className="page-pad">Loading the last job…</div>;
  // While a job opens, its overview is not shown, so nothing half-loaded is on screen.
  const showJob = result && !busy;
  return (
    <div className="page-pad home">
      {busy && (
        <section className="card" role="status">
          <h1>Opening the job…</h1>
          <p className="muted">Reading the folder and matching the drawings. Large drawing sets take a few seconds.</p>
        </section>
      )}
      {showJob ? <JobOverview notes={outcome?.ok ? outcome.notes : []} /> : null}
      <OpenJob outcome={outcome} setOutcome={setOutcome} busy={busy} setBusy={setBusy} />
      {showJob ? <RunDetails /> : null}
    </div>
  );
}

function OpenJob({
  outcome,
  setOutcome,
  busy,
  setBusy,
}: {
  outcome: OpenOutcome | null;
  setOutcome: (o: OpenOutcome | null) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const { openFiles, openFolder, result, unmatchedPdfs, assignPdf, pdfFiles, pdfNotice, closeJob, unexported } = useJob();
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  // How to read the last picked folder again, for the progress screen. null when the browser can't.
  const [reread, setReread] = useState<{ name: string; read: () => Promise<PickedFolder> } | null>(null);

  const run = async (work: () => Promise<OpenOutcome>, failMessage: string) => {
    setBusy(true);
    setOutcome(null);
    try {
      setOutcome(await work());
    } catch {
      setOutcome({ ok: false, problems: [failMessage], notes: [], failure: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const open = (files: File[]) =>
    files.length &&
    run(
      () => openFiles(files),
      'The files could not be read. Check that they are on this computer or on a drive you can reach, then try again. If it still fails, refresh the page.',
    );
  const openPicked = (picked: PickedFolder, again: (() => Promise<PickedFolder>) | null = null) => {
    setReread(again ? { name: picked.name, read: again } : null);
    return run(
      () => openFolder(picked),
      'The folder could not be read. Check that it is on this computer or on a drive you can reach, then try again. If it still fails, refresh the page.',
    );
  };

  // Checks a running job's folder again, quietly. Opens the job once its result file is there.
  const recheck = useMemo(
    () =>
      reread
        ? async () => {
            try {
              const next = await openFolder(await reread.read());
              if (next.ok || next.failure === 'running') setOutcome(next);
            } catch {
              // The folder could not be read this time. Try again at the next check.
            }
          }
        : null,
    [reread, openFolder, setOutcome],
  );

  // Chrome and Edge: the folder picker, which also lets the app save into the folder. Other browsers: a folder upload box.
  const pickFolder = async () => {
    const picker = (window as unknown as { showDirectoryPicker?: DirPicker }).showDirectoryPicker;
    if (!canSaveToFolder() || !picker) {
      folderInput.current?.click();
      return;
    }
    let handle: FileSystemDirectoryHandle;
    try {
      handle = await picker({ mode: 'readwrite', id: 'takeoff-job' });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') folderInput.current?.click();
      return;
    }
    setReread({ name: handle.name, read: () => walkHandle(handle) });
    await run(
      async () => openFolder(await walkHandle(handle)),
      'The folder could not be read. The browser may not have been allowed to view it. Click Open job folder again and choose View files when the browser asks.',
    );
  };

  const openDemo = async () => {
    const base = import.meta.env.BASE_URL;
    await run(async () => {
      const files = await Promise.all([
        fetchAsFile(`${base}demo/demo-job.json`, 'demo-job.json', 'application/json'),
        fetchAsFile(`${base}demo/demo-job.pdf`, 'demo-job.pdf', 'application/pdf'),
      ]);
      return openFolder({ name: 'Demo Tower', items: files.map((file) => ({ path: file.name.replace('demo-job.json', 'result.json'), file })) });
    }, 'The demo job could not be loaded. Check your internet connection, refresh the page and try again.');
  };

  // Dev mode only: reads the files in ./data. This button is not in the built site.
  const openTestJob = async () => {
    await run(async () => {
      const names: string[] = await (await fetch('/__testdata/index.json')).json();
      const files = await Promise.all(
        names.map((n) => fetchAsFile(`/__testdata/${encodeURIComponent(n)}`, n, n.endsWith('.pdf') ? 'application/pdf' : 'application/json')),
      );
      return openFiles(files);
    }, 'No test job found in the ./data folder. Put a result.json and its PDFs there.');
  };

  const missingDocs = result ? result.documents.filter((d) => !pdfFiles[d.id]) : [];
  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      // Read everything now: the browser forgets the dropped items once this handler ends.
      const items = Array.from(e.dataTransfer.items ?? []).filter((i) => i.kind === 'file') as HandleItem[];
      const handles = items.map((i) => (i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null)));
      const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null);
      const files = Array.from(e.dataTransfer.files);
      (async () => {
        for (const h of await Promise.all(handles)) {
          if (h && h.kind === 'directory') {
            const dh = h as FileSystemDirectoryHandle;
            return openPicked(await walkHandle(dh), () => walkHandle(dh));
          }
        }
        const dir = entries.find((en) => en?.isDirectory);
        if (dir) {
          const de = dir as FileSystemDirectoryEntry;
          return openPicked(await walkEntry(de), () => walkEntry(de));
        }
        return open(files);
      })();
    },
  };
  const hiddenInputs = (
    <>
      <input
        ref={filesInput}
        type="file"
        multiple
        accept=".json,application/json,.pdf,application/pdf"
        hidden
        onChange={(e) => {
          open(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <input
        ref={(el) => {
          folderInput.current = el;
          el?.setAttribute('webkitdirectory', '');
        }}
        type="file"
        hidden
        data-testid="folder-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) openPicked(fromInputFiles(files));
        }}
      />
    </>
  );
  const testButton = import.meta.env.DEV && (
    <button className="quiet" disabled={busy} onClick={openTestJob} title="Developer only. Reads the ./data folder.">
      Load test job
    </button>
  );

  const messages = (
    <>
      {outcome?.failure === 'running' && outcome.running && (
        <RunProgress status={outcome.running} folderName={reread?.name ?? ''} onRecheck={recheck} />
      )}
      {outcome && !outcome.ok && outcome.failure !== 'running' && (
        <div className="problems" role="alert">
          <h2>{failureText(outcome.failure).heading}</h2>
          {failureText(outcome.failure).intro && <p>{failureText(outcome.failure).intro}</p>}
          {outcome.failure === 'no-json' ? (
            <p>{outcome.problems[0]}</p>
          ) : (
            <ul>
              {outcome.problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
          {outcome.failure === 'format' && <p className="muted">Send this list and the file to whoever runs the takeoff agents.</p>}
        </div>
      )}
      {outcome?.notes.length && !(result && outcome.ok) ? (
        <ul className="notes">
          {outcome.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : null}
      {pdfNotice && (
        <p className="notice" role="status">
          {pdfNotice}
        </p>
      )}
    </>
  );

  if (!result) {
    return (
      <section className="card open-job">
        <h1>Open a job</h1>
        <p className="page-intro">Pick the job's folder. The app finds the takeoff results, the drawings and your saved progress in it.</p>
        <div className={`dropzone${dragging ? ' dragging' : ''}`} {...dropProps}>
          <button className="primary big" disabled={busy} onClick={pickFolder}>
            Open job folder
          </button>
          <p>or drag the job folder onto this box</p>
          <p className="small">
            <button className="link" disabled={busy} onClick={() => filesInput.current?.click()}>
              Pick the files one by one instead
            </button>
          </p>
          <div className="actions">
            <button className="quiet" disabled={busy} onClick={openDemo}>
              Try the demo job
            </button>
            {testButton}
          </div>
          {hiddenInputs}
        </div>
        {messages}
        {!canSaveToFolder() && (
          <p className="small notice" role="note">
            This browser can open jobs but cannot save your work into the job folder. Use Chrome or Edge to have it saved there by itself. Here
            you can download a progress file instead.
          </p>
        )}
        <p className="muted small">Files you open stay on this computer. Nothing is uploaded.</p>
      </section>
    );
  }

  return (
    <>
      {(missingDocs.length > 0 || unmatchedPdfs.length > 0) && (
        <section className="card doc-list">
          <h2>Drawings</h2>
          {unmatchedPdfs.length > 0 ? (
            <p>Some drawings could not be told apart by name or page count. Choose which file is which.</p>
          ) : (
            <p className="muted">
              Flags on missing drawings still show in the list, without the drawing. Pick a PDF if you have it somewhere else.
            </p>
          )}
          <table>
            <tbody>
              {result.documents.map((d) => (
                <tr key={d.id}>
                  <td>{d.file.split('/').pop()}</td>
                  <td>{pdfFiles[d.id] ? <span className="ok">Found</span> : <span className="muted">Not in the folder</span>}</td>
                  <td>
                    {!pdfFiles[d.id] && unmatchedPdfs.length > 0 && (
                      <select
                        aria-label={`Which file is ${d.file.split('/').pop()}?`}
                        defaultValue=""
                        onChange={(e) => {
                          const f = unmatchedPdfs[Number(e.target.value)];
                          if (f) assignPdf(d.id, f);
                        }}
                      >
                        <option value="">Which file is it?</option>
                        {unmatchedPdfs.map((f, i) => (
                          <option key={i} value={i}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    )}{' '}
                    <PickPdfButton docId={d.id} label={pdfFiles[d.id] ? 'Change' : 'Pick a PDF'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className={`card open-job compact${dragging ? ' dragging' : ''}`} {...dropProps} aria-label="Open another job">
        <div className="open-job-row">
          <h2 style={{ margin: 0 }}>Open another job</h2>
          <button disabled={busy} onClick={pickFolder}>
            Open job folder
          </button>
          <button className="link" disabled={busy} onClick={() => filesInput.current?.click()}>
            Pick files instead
          </button>
          <span className="spacer" />
          <button className="quiet" disabled={busy} onClick={openDemo}>
            Try the demo job
          </button>
          {testButton}
          <button
            className="quiet"
            onClick={() => {
              if (
                unexported &&
                !window.confirm(
                  'Your latest changes are not in the job folder or a downloaded progress file yet. They stay in this browser. Close the job anyway?',
                )
              )
                return;
              closeJob().then(() => setOutcome(null));
            }}
          >
            Close this job
          </button>
          {hiddenInputs}
        </div>
        {messages}
      </section>
    </>
  );
}

function JobOverview({ notes }: { notes: string[] }) {
  const { result, liveFlags, pdfFiles, triage, setFilter } = useJob();
  if (!result) return null;
  const { job, run } = result;
  const name = isBlank(job.name) ? job.id : job.name;
  const open = liveFlags.filter((f) => f.status === 'open');
  const openHigh = open.filter((f) => f.severity === 'high').length;
  const needRfi = liveFlags.filter((f) => f.status === 'needs_rfi').length;
  const reviewed = Object.keys(triage?.changes ?? {}).length;
  const opened = result.documents.filter((d) => pdfFiles[d.id]).length;
  const bySeverity = SEVERITIES.map((s) => ({ s, n: liveFlags.filter((f) => f.severity === s).length }));
  const byStatus = STATUSES.map((s) => ({ s, n: liveFlags.filter((f) => f.status === s).length }));
  const facts: [string, string][] = [
    ['Client', job.client?.trim() ?? ''],
    ['Drawing set', drawingSetText(job.drawing_set, result.documents)],
    ['Run date', formatDate(run.started_at)],
  ];
  const reviewDone = open.length === 0;

  return (
    <div className="home-top">
      <section className="card run-panel">
        <h1>{name}</h1>
        <p className="found-line" role="status">
          {foundDetail(result.flags.length, opened, result.documents.length)}.
        </p>
        {notes.length > 0 && (
          <ul className="notes">
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
        <p className="facts-line">
          {facts
            .filter(([, v]) => !isBlank(v))
            .map(([label, value]) => (
              <span key={label}>
                <span className="muted">{label}:</span> {value}
              </span>
            ))}
        </p>
        <ol className="steps">
          <Step n={1} title="Open the job" done>
            Done
          </Step>
          <Step
            n={2}
            title="Review the flags"
            done={reviewDone}
            action={
              reviewDone ? (
                <Link to="/review" className="button">
                  Look again
                </Link>
              ) : (
                <Link to="/review" className="button primary big">
                  {reviewed > 0 ? 'Carry on reviewing' : 'Start reviewing'}
                </Link>
              )
            }
          >
            {reviewDone
              ? 'Every flag has been reviewed.'
              : `${open.length} of ${liveFlags.length} flags still open${openHigh ? `, ${openHigh} of them high severity` : ''}. High severity comes first.`}
          </Step>
          <Step
            n={3}
            title="Send the RFIs and export the takeoff"
            action={
              <span className="step-actions">
                <Link to="/rfis" className={`button${reviewDone ? ' primary' : ''}`}>
                  RFIs
                </Link>
                <Link to="/takeoff" className="button">
                  Takeoff
                </Link>
              </span>
            }
          >
            {needRfi > 0
              ? `${needRfi} flag${needRfi === 1 ? ' needs' : 's need'} an RFI, a question to the architect.`
              : 'Flags you mark Needs RFI go on the RFI log, the list of questions for the architect.'}
          </Step>
        </ol>
      </section>
      <section className="card">
        <h2>Flags</h2>
        <div className="count-grid">
          <div>
            <h3 style={{ marginTop: 0 }}>By severity</h3>
            <ul className="count-list">
              {bySeverity.map(({ s, n }) => (
                <li key={s}>
                  <Link
                    to="/flags"
                    className="count-link"
                    onClick={() => setFilter({ ...EMPTY_FILTER, severity: s })}
                    aria-label={`${n} ${SEVERITY_LABEL[s]} flags. Open the flag list showing only these.`}
                    title={`Show only the ${SEVERITY_LABEL[s]} flags`}
                  >
                    <SeverityBadge severity={s} />
                    <strong>{n}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 style={{ marginTop: 0 }}>By status</h3>
            <ul className="count-list">
              {byStatus.map(({ s, n }) => (
                <li key={s}>
                  <span>{STATUS_LABEL[s]}</span>
                  <strong>{n}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="small" style={{ margin: 'var(--s3) 0 0' }}>
          <Link to="/flags">See every flag</Link>
        </p>
      </section>
    </div>
  );
}

function Step({ n, title, done, action, children }: { n: number; title: string; done?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <li className={`step${done ? ' done' : ''}`}>
      <span className="step-num" aria-hidden="true">
        {n}
      </span>
      <div className="step-body">
        <strong>{title}</strong>
        <span className="muted">{children}</span>
      </div>
      {action}
    </li>
  );
}

/** Details for whoever runs the takeoff agents. Closed unless opened. Test scores only when the file has them. */
function RunDetails() {
  const { result, resultFileName } = useJob();
  if (!result) return null;
  const { run } = result;
  const scores = scoreTable(result.scores);
  const facts: [string, string][] = [
    ['Result file', resultFileName],
    ['Kit version', run.kit_version?.trim() ?? ''],
    ['Model', run.model?.trim() ?? ''],
  ];
  return (
    <>
      <details className="card quiet-details">
        <summary>Run details (for whoever runs the takeoff agents)</summary>
        <dl className="facts">
          {facts.map(([label, value]) => (
            <Fact key={label} label={label} value={value} />
          ))}
        </dl>
        {!isBlank(run.trace_url) && (
          <p style={{ margin: 'var(--s3) 0 0' }}>
            <a href={run.trace_url} target="_blank" rel="noreferrer noopener">
              View trace
            </a>
          </p>
        )}
      </details>
      {scores.rows.length > 0 && (
        <details className="card quiet-details test-scores">
          <summary>Test scores (for checking the AI)</summary>
          <p className="muted small">This is for checking the AI, not for reviewing the job. It shows how this run compared with an answer key.</p>
          <div className="table-scroll">
            <table className="data-table scores">
              <thead>
                <tr>
                  <th>Scope</th>
                  <th title="Share of line items that match the answer key">Item %</th>
                  <th title="Share of the total quantity that matches the answer key">Quantity %</th>
                  {scores.hasRule && <th title="Match after the agreed counting rules are applied">Rule-adjusted %</th>}
                  {scores.otherBases.map((b) => (
                    <th key={b}>{plainWords(b)} %</th>
                  ))}
                  <th className="num" title="Differences the agent had flagged">
                    Flagged
                  </th>
                  <th className="num" title="Differences it missed without a flag">
                    Missed
                  </th>
                </tr>
              </thead>
              <tbody>
                {scores.rows.map((row) => (
                  <tr key={row.scope}>
                    <td title={row.answerKey ? `Answer key: ${row.answerKey}` : undefined}>{scopeLabel(row.scope)}</td>
                    <td>
                      <Pct value={row.items} />
                    </td>
                    <td>
                      <Pct value={row.quantity} />
                    </td>
                    {scores.hasRule && (
                      <td>
                        <Pct value={row.rule} />
                      </td>
                    )}
                    {scores.otherBases.map((b) => (
                      <td key={b}>
                        <Pct value={row.other[b]} />
                      </td>
                    ))}
                    <td className="num">{row.flagged ?? ''}</td>
                    <td className="num">{row.missed ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  if (isBlank(value)) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

function Pct({ value }: { value?: number }) {
  if (value === undefined || value === null || Number.isNaN(value)) return <span className="not-scored">Not scored</span>;
  return (
    <span className="pct">
      <span className="pct-num">{value.toFixed(1)}%</span>
      <span className="pct-bar" aria-hidden="true">
        <span className="pct-fill" style={{ display: 'block', width: `${Math.max(0, Math.min(100, value))}%` }} />
      </span>
    </span>
  );
}
