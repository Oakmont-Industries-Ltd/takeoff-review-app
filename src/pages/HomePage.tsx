import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useJob, type OpenOutcome } from '../store';
import { SEVERITIES, SEVERITY_COLOR, SEVERITY_LABEL, STATUSES, STATUS_LABEL, scopeLabel } from '../lib/labels';
import { PickPdfButton } from '../components/PickPdfButton';

function formatDate(value?: string): string {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function fetchAsFile(url: string, name: string, type: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${name}`);
  return new File([await res.blob()], name, { type });
}

export function HomePage() {
  const { result, loading } = useJob();
  if (loading) return <div className="page-pad">Loading…</div>;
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
      setOutcome({ ok: false, problems: ['Something went wrong while opening the files. Please try again.'], notes: [] });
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
      setOutcome({ ok: false, problems: ['The demo job could not be loaded.'], notes: [] });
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
      setOutcome({ ok: false, problems: ['No test job found in the ./data folder.'], notes: [] });
    } finally {
      setBusy(false);
    }
  };

  const missingDocs = result ? result.documents.filter((d) => !pdfFiles[d.id]) : [];

  return (
    <section className="card open-job">
      <h1>{result ? 'Open another job' : 'Open a job'}</h1>
      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          open(Array.from(e.dataTransfer.files));
        }}
      >
        <p>
          Drag the job's <strong>result.json</strong> and its <strong>drawing PDFs</strong> here.
        </p>
        <p>
          <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
            Pick files from this computer
          </button>{' '}
          <button disabled={busy} onClick={openDemo}>
            Try the demo job
          </button>{' '}
          {import.meta.env.DEV && (
            <button disabled={busy} onClick={openTestJob} title="Developer only. Reads the ./data folder.">
              Load test job
            </button>
          )}
        </p>
        <p className="muted small">You can pick several files at once. Hold Ctrl (or Cmd on a Mac) to pick more than one.</p>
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
      </div>
      {busy && <p>Opening…</p>}

      {outcome && !outcome.ok && (
        <div className="problems" role="alert">
          <h2>This file can't be opened</h2>
          <p>The result file does not match the expected format. Here is what is wrong:</p>
          <ul>
            {outcome.problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          <p className="muted">Send this list and the file to whoever runs the takeoff agents.</p>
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

      {result && (missingDocs.length > 0 || unmatchedPdfs.length > 0) && (
        <div className="doc-list">
          <h2>Drawing files</h2>
          <table>
            <tbody>
              {result.documents.map((d) => (
                <tr key={d.id}>
                  <td>{d.file.split('/').pop()}</td>
                  <td>{pdfFiles[d.id] ? <span className="ok">Open</span> : <span className="muted">Not picked</span>}</td>
                  <td>
                    {!pdfFiles[d.id] && unmatchedPdfs.length > 0 && (
                      <select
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
      {result && (
        <p>
          <button className="link" onClick={() => closeJob().then(() => setOutcome(null))}>
            Close this job
          </button>
        </p>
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

  return (
    <section className="card run-panel">
      <h1>{job.name}</h1>
      <dl className="facts">
        {job.client && (
          <>
            <dt>Client</dt>
            <dd>{job.client}</dd>
          </>
        )}
        {job.drawing_set && (
          <>
            <dt>Drawing set</dt>
            <dd>
              {job.drawing_set.name ?? ''}
              {job.drawing_set.issue_date ? `, issued ${formatDate(job.drawing_set.issue_date)}` : ''}
            </dd>
          </>
        )}
        <dt>Run date</dt>
        <dd>{formatDate(run.started_at)}</dd>
        <dt>Kit version</dt>
        <dd>{run.kit_version}</dd>
        {run.model && (
          <>
            <dt>Model</dt>
            <dd>{run.model}</dd>
          </>
        )}
        <dt>Drawings open</dt>
        <dd>
          {opened} of {result.documents.length}
        </dd>
      </dl>
      {run.trace_url && (
        <p>
          <a href={run.trace_url} target="_blank" rel="noreferrer noopener">
            View trace
          </a>
        </p>
      )}

      <div className="run-grid">
        <div>
          <h2>Flags by severity</h2>
          <ul className="counts">
            {bySeverity.map(({ s, n }) => (
              <li key={s}>
                <span className="dot" style={{ background: SEVERITY_COLOR[s] }} /> {SEVERITY_LABEL[s]} <strong>{n}</strong>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Flags by status</h2>
          <ul className="counts">
            {byStatus.map(({ s, n }) => (
              <li key={s}>
                {STATUS_LABEL[s]} <strong>{n}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <h2>Accuracy</h2>
      {result.scores && result.scores.length > 0 ? (
        <table className="scores">
          <thead>
            <tr>
              <th>Scope</th>
              <th>Match</th>
              <th title="Differences the agent had flagged">Flagged</th>
              <th title="Differences it missed without a flag">Missed</th>
            </tr>
          </thead>
          <tbody>
            {result.scores.map((sc, i) => (
              <tr key={i}>
                <td>{scopeLabel(sc.scope)}</td>
                <td>
                  <div className="bar" title={`Compared by ${sc.basis}`}>
                    <div className="bar-fill" style={{ width: `${Math.max(0, Math.min(100, sc.match_pct))}%` }} />
                    <span>{sc.match_pct.toFixed(1)}%</span>
                  </div>
                </td>
                <td>{sc.flagged ?? ''}</td>
                <td>{sc.missed ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">Not tested against an answer key.</p>
      )}
      <p>
        <Link to="/flags">Go to flags</Link>
      </p>
    </section>
  );
}
