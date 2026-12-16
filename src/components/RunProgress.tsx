import { useEffect, useRef, useState } from 'react';
import { PART_STATE_LABEL, RECHECK_SECONDS, RUN_STOPPED, partsLine, runHeading, updatedText, type RunStatus } from '../lib/runstatus';

/**
 * Shown when a job folder has run_status.json and no result.json yet. Checks the folder again every
 * 30 seconds when the browser can read it again. When result.json appears the job opens by itself.
 */
export function RunProgress({ status, folderName, onRecheck }: { status: RunStatus; folderName: string; onRecheck: (() => Promise<void>) | null }) {
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  const [checking, setChecking] = useState(false);
  const recheck = useRef(onRecheck);
  recheck.current = onRecheck;

  useEffect(() => {
    if (!onRecheck) return;
    const timer = setInterval(async () => {
      if (!recheck.current) return;
      setChecking(true);
      try {
        await recheck.current();
      } finally {
        setChecking(false);
        setCheckedAt(new Date());
      }
    }, RECHECK_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [onRecheck]);

  const stopped = RUN_STOPPED(status);
  const pct = status.partsTotal ? Math.round((status.partsDone / status.partsTotal) * 100) : 0;
  return (
    <section className="card run-progress" role="status" aria-live="polite">
      <h2>{runHeading(status)}</h2>
      <p>
        {status.jobName || folderName ? <strong>{status.jobName || folderName}</strong> : null}
        {status.jobName || folderName ? ': ' : ''}
        <span className="parts-line">{partsLine(status)}</span>
      </p>
      <div className="progress-bar" aria-hidden="true">
        <span className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      {status.message && status.message !== partsLine(status) && <p className="muted">{status.message}</p>}
      {stopped && <p>Ask whoever runs the takeoff agents what happened. There are no results to review yet.</p>}
      {status.parts.length > 0 && (
        <ul className="run-parts">
          {status.parts.map((p, i) => (
            <li key={i}>
              <span className={`part-state part-${p.state}`}>{PART_STATE_LABEL[p.state] ?? p.state}</span> {p.label}
              {p.note ? <span className="muted">. {p.note}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {status.warnings.length > 0 && (
        <>
          <h3>Warnings ({status.warnings.length})</h3>
          <ul className="run-warnings">
            {status.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">
        {onRecheck
          ? `${checking ? 'Checking the folder now.' : `Checked at ${checkedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`} The folder is checked again every ${RECHECK_SECONDS} seconds. The job opens by itself when its results are ready.`
          : 'This browser cannot look at the folder again by itself. Open the job folder again later to see how far it has got.'}
        {status.updatedAt ? ` Last update from the run: ${updatedText(status.updatedAt)}.` : ''}
      </p>
    </section>
  );
}
