import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useJob, type OpenOutcome } from '../store';
import { SEVERITIES, STATUSES, STATUS_LABEL, plainWords, scopeLabel } from '../lib/labels';
import { PickPdfButton } from '../components/PickPdfButton';
import { SeverityBadge } from '../components/Badges';
import { drawingSetText, formatDate, isBlank, scoreTable } from '../lib/runinfo';
import { failureText } from '../lib/files';

async function fetchAsFile(url: string, name: string, type: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${name}`);
  return new File([await res.blob()], name, { type });
}

export function HomePage() {
  const { result, loading } = useJob();
  if (loading) return <div className="page-pad">Loading the last job…</div>;
  return (
    <div className="page-pad home">
      {result ? <RunPanel /> : null}
      <OpenJob />
    </div>
  );
}

function OpenJob() {
  const { openFiles, result, unmatchedPdfs, assignPdf, pdfFiles, pdfNotice, closeJob } = useJob();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<OpenOutcome | null>(null);

  const open = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      setOutcome(await openFiles(files));
    } catch {
      setOutcome({ ok: false, problems: ['Something went wrong while opening the files. Please try again.'], notes: [], failure: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const openDemo = async () => {
    const base = import.meta.env.BASE_URL;
    setBusy(true);
    try {
      const files = await Promise.all([
        fetchAsFile(`${base}demo/demo-job.json`, 'demo-job.json', 'application/json'),
        fetchAsFile(`${base}demo/demo-job.pdf`, 'demo-job.pdf', 'application/pdf'),
      ]);
      setOutcome(await openFiles(files));
    } catch {
      setOutcome({ ok: false, problems: ['The demo job could not be loaded. Refresh the page and try again.'], notes: [], failure: 'error' });
    } finally {
      setBusy(false);
    }
  };

  // Dev mode only: reads the files in ./data. This button is not in the built site.
  const openTestJob = async () => {
    setBusy(true);
    try {
      const names: string[] = await (await fetch('/__testdata/index.json')).json();
      const files = await Promise.all(
        names.map((n) => fetchAsFile(`/__testdata/${encodeURIComponent(n)}`, n, n.endsWith('.pdf') ? 'application/pdf' : 'application/json')),
      );
      setOutcome(await openFiles(files));
    } catch {
      setOutcome({ ok: false, problems: ['No test job found in the ./data folder. Put a result.json and its PDFs there.'], notes: [], failure: 'error' });
    } finally {
      setBusy(false);
    }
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
      open(Array.from(e.dataTransfer.files));
    },
  };
  const fileInput = (
    <input
      ref={input}
      type="file"
      multiple
      accept=".json,application/json,.pdf,application/pdf"
      hidden
      onChange={(e) => {
        open(Array.from(e.target.files ?? []));
        e.target.value = '';
      }}
    />
  );
  const testButton = import.meta.env.DEV && (
    <button className="quiet" disabled={busy} onClick={openTestJob} title="Developer only. Reads the ./data folder.">
      Load test job
    </button>
  );

  const messages = (
    <>
      {busy && <p className="muted">Opening…</p>}
      {outcome && !outcome.ok && (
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
      {outcome?.notes.length ? (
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
        <p className="page-intro">Check a takeoff run: its flags on the drawings, the takeoff lines and the RFI log.</p>
        <div className={`dropzone${dragging ? ' dragging' : ''}`} {...dropProps}>
          <p>
            Drag the job's <strong>result.json</strong> and its <strong>drawing PDFs</strong> here.
          </p>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
              Pick files from this computer
            </button>
            <button disabled={busy} onClick={openDemo}>
              Try the demo job
            </button>
            {testButton}
          </div>
          <p className="muted small">Pick several files at once by holding Ctrl (Cmd on a Mac). Files stay on this computer.</p>
          {fileInput}
        </div>
        {messages}
      </section>
    );
  }

  return (
    <section className={`card open-job${dragging ? ' dragging' : ''}`} {...dropProps} aria-label="Open another job">
      <div className="open-job-row">
        <h2 style={{ margin: 0 }}>Open another job</h2>
        <p>Drag a result.json and its PDFs onto this box, or</p>
        <button disabled={busy} onClick={() => input.current?.click()}>
          Pick files
        </button>
        <button className="quiet" disabled={busy} onClick={openDemo}>
          Try the demo job
        </button>
        {testButton}
        <span className="spacer" />
        <button className="quiet" onClick={() => closeJob().then(() => setOutcome(null))}>
          Close this job
        </button>
        {fileInput}
      </div>
      {messages}

      {(missingDocs.length > 0 || unmatchedPdfs.length > 0) && (
        <div className="doc-list">
          <h3>Drawing files</h3>
          <table>
            <tbody>
              {result.documents.map((d) => (
                <tr key={d.id}>
                  <td>{d.file.split('/').pop()}</td>
                  <td>{pdfFiles[d.id] ? <span className="ok">Open</span> : <span className="muted">Not picked yet</span>}</td>
                  <td>
                    {!pdfFiles[d.id] && unmatchedPdfs.length > 0 && (
                      <select
                        aria-label={`Use a picked file for ${d.file.split('/').pop()}`}
                        defaultValue=""
                        onChange={(e) => {
                          const f = unmatchedPdfs[Number(e.target.value)];
                          if (f) assignPdf(d.id, f);
                        }}
                      >
                        <option value="">Use a picked file…</option>
                        {unmatchedPdfs.map((f, i) => (
                          <option key={i} value={i}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    )}{' '}
                    <PickPdfButton docId={d.id} label={pdfFiles[d.id] ? 'Change' : 'Pick the PDF'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RunPanel() {
  const { result, liveFlags, pdfFiles } = useJob();
  if (!result) return null;
  const { job, run } = result;
  const bySeverity = SEVERITIES.map((s) => ({ s, n: liveFlags.filter((f) => f.severity === s).length }));
  const byStatus = STATUSES.map((s) => ({ s, n: liveFlags.filter((f) => f.status === s).length }));
  const opened = result.documents.filter((d) => pdfFiles[d.id]).length;
  const scores = scoreTable(result.scores);
  // Blank values are left out, so no row shows an empty value or a stray comma.
  const facts: [string, string][] = [
    ['Client', job.client?.trim() ?? ''],
    ['Drawing set', drawingSetText(job.drawing_set, result.documents)],
    ['Run date', formatDate(run.started_at)],
    ['Kit version', run.kit_version?.trim() ?? ''],
    ['Model', run.model?.trim() ?? ''],
    ['Drawings open', `${opened} of ${result.documents.length}`],
  ];

  return (
    <>
      <div className="home-top">
        <section className="card run-panel">
          <div className="job-head">
            <h1>{isBlank(job.name) ? job.id : job.name}</h1>
            <Link to="/flags" className="button primary">
              Review flags
            </Link>
          </div>
          <dl className="facts">
            {facts.map(([label, value]) => (
              <Fact key={label} label={label} value={value} />
            ))}
          </dl>
          {!isBlank(run.trace_url) && (
            <p style={{ margin: 'var(--s4) 0 0' }}>
              <a href={run.trace_url} target="_blank" rel="noreferrer noopener">
                View trace
              </a>
            </p>
          )}
        </section>
        <section className="card">
          <h2>Flags</h2>
          <div className="count-grid">
            <div>
              <h3 style={{ marginTop: 0 }}>By severity</h3>
              <ul className="count-list">
                {bySeverity.map(({ s, n }) => (
                  <li key={s}>
                    <SeverityBadge severity={s} />
                    <strong>{n}</strong>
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
        </section>
      </div>

      <section className="card">
        <h2>Accuracy</h2>
        {scores.rows.length > 0 ? (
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
        ) : (
          <p className="muted">Not tested against an answer key. The flags and takeoff are still worth reviewing.</p>
        )}
      </section>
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
