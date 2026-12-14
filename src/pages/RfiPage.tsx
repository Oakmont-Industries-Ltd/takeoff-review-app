import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useJob } from '../store';
import { hasDraftedQuestion, localDate, rfiCandidates, rfiQuestion, rfiRows, safeFileName, sheetNumbersOf } from '../lib/exports';
import { downloadXlsx } from '../lib/excel';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import type { TriageChange } from '../lib/triage';

export function RfiPage() {
  const { result, liveFlags, moveFlag, restoreFlag, triage } = useJob();
  // Flags marked "Needs RFI" come first.
  const candidates = useMemo(
    () => rfiCandidates(liveFlags).sort((a, b) => Number(b.status === 'needs_rfi') - Number(a.status === 'needs_rfi') || a.number - b.number),
    [liveFlags],
  );
  const marked = candidates.filter((f) => f.status === 'needs_rfi');
  // Flags marked "Needs RFI" start ticked.
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(marked.map((f) => f.id)));
  const [built, setBuilt] = useState<{ fileName: string; moved: { id: string; previous: TriageChange | undefined }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!result) return null;
  const chosen = candidates.filter((f) => ticked.has(f.id));
  const allTicked = candidates.length > 0 && chosen.length === candidates.length;

  const toggle = (id: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Building the log downloads it and moves the flags on it to "RFI sent".
  const build = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const date = localDate();
      const fileName = `rfi-log_${safeFileName(result.job.id)}_${date}.xlsx`;
      await downloadXlsx(fileName, 'RFI log', rfiRows(chosen), [12, 12, 18, 30, 80, 16]);
      const moved = chosen.filter((f) => f.status !== 'rfi_sent').map((f) => ({ id: f.id, previous: triage?.changes[f.id] }));
      moved.forEach((m) => moveFlag(m.id, 'rfi_sent'));
      setBuilt({ fileName, moved });
      setTicked(new Set());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-pad">
      <div className="page-head">
        <h1>RFIs</h1>
        <span className="spacer" />
        {chosen.length === 0 && candidates.length > 0 && <span className="action-hint">Tick the flags to send first.</span>}
        <button className="primary" disabled={chosen.length === 0 || busy} onClick={build}>
          {busy ? 'Building…' : chosen.length === 0 ? 'Build RFI log' : `Build RFI log with ${chosen.length} flag${chosen.length === 1 ? '' : 's'}`}
        </button>
      </div>
      {failed && (
        <p className="problems" role="alert">
          The Excel file could not be made. Try again. If it still fails, refresh the page. Your review work is safe. No flags were moved to RFI sent.
        </p>
      )}
      {built && (
        <p className="done-line" role="status">
          Downloaded {built.fileName} to your Downloads folder.{' '}
          {built.moved.length > 0 && (
            <>
              {built.moved.length} flag{built.moved.length === 1 ? '' : 's'} moved to RFI sent.{' '}
              <button
                className="link"
                onClick={() => {
                  built.moved.forEach((m) => restoreFlag(m.id, m.previous));
                  setTicked(new Set(built.moved.map((m) => m.id)));
                  setBuilt(null);
                }}
              >
                Undo
              </button>{' '}
            </>
          )}
          Next step: <Link to="/takeoff">export the takeoff</Link>.
        </p>
      )}
      <p className="page-intro">
        An RFI (request for information) is a question to the architect.{' '}
        {marked.length > 0
          ? `The ${marked.length} flag${marked.length === 1 ? '' : 's'} you marked Needs RFI ${marked.length === 1 ? 'is' : 'are'} ticked. `
          : 'Flags you mark Needs RFI while reviewing are ticked here for you. '}
        Tick any others you want to add, then build the log. Building it downloads an Excel file and moves those flags to RFI sent. The
        RFI number column is left blank for you to fill in.
      </p>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="data-table rfi-table">
          <colgroup>
            <col className="check" />
            <col className="col-no" />
            <col className="col-sev" />
            <col className="col-sheet" />
            <col className="col-open" />
            <col />
            <col className="col-status" />
          </colgroup>
          <thead>
            <tr>
              <th className="check">
                <input
                  type="checkbox"
                  aria-label="Tick all"
                  checked={allTicked}
                  onChange={() => setTicked(allTicked ? new Set() : new Set(candidates.map((f) => f.id)))}
                />
              </th>
              <th className="num">No.</th>
              <th>Severity</th>
              <th>Sheet</th>
              <th>Openings</th>
              <th>Question</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((f) => (
              <tr key={f.id} onClick={() => toggle(f.id)} className={`clickable${ticked.has(f.id) ? ' selected' : ''}`}>
                <td className="check">
                  <input
                    type="checkbox"
                    aria-label={`Include flag ${f.number}`}
                    checked={ticked.has(f.id)}
                    onChange={() => toggle(f.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </td>
                <td className="num">{f.number}</td>
                <td>
                  <SeverityBadge severity={f.severity} />
                </td>
                <td title={sheetNumbersOf(f)}>{sheetNumbersOf(f)}</td>
                <td title={(f.openings ?? []).join(', ')}>{(f.openings ?? []).join(', ')}</td>
                {hasDraftedQuestion(f) ? (
                  <td className="clamp" title={rfiQuestion(f)}>
                    <span>{rfiQuestion(f)}</span>
                  </td>
                ) : (
                  <td className="no-question" title={`The Excel log uses the flag title: ${f.title}`}>
                    No question drafted yet
                  </td>
                )}
                <td>
                  <StatusBadge status={f.status} />
                </td>
              </tr>
            ))}
            {candidates.length === 0 && (
              <tr>
                <td colSpan={7} className="muted wrap">
                  No flags need an RFI right now. Mark flags Needs RFI on the Review page and they show up here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
