import { useMemo, useState } from 'react';
import { useJob } from '../store';
import { rfiCandidates, rfiRows, safeFileName, sheetNumbersOf } from '../lib/exports';
import { downloadXlsx } from '../lib/excel';
import { SeverityBadge, StatusBadge } from '../components/Badges';

export function RfiPage() {
  const { result, liveFlags, moveFlag } = useJob();
  const candidates = useMemo(() => rfiCandidates(liveFlags).sort((a, b) => a.number - b.number), [liveFlags]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [askMark, setAskMark] = useState<string[] | null>(null);
  const [message, setMessage] = useState('');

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

  const build = async () => {
    const date = new Date().toISOString().slice(0, 10);
    await downloadXlsx(`rfi-log_${safeFileName(result.job.id)}_${date}.xlsx`, 'RFI log', rfiRows(chosen), [12, 12, 18, 30, 80, 16]);
    setAskMark(chosen.filter((f) => f.status !== 'rfi_sent').map((f) => f.id));
    setMessage('');
  };

  return (
    <div className="page-pad">
      <div className="page-head">
        <h1>RFI log</h1>
        {message && <span className="notice-inline">{message}</span>}
        <span className="spacer" />
        {chosen.length === 0 && candidates.length > 0 && <span className="action-hint">Tick the flags to send first.</span>}
        <button className="primary" disabled={chosen.length === 0} onClick={build}>
          {chosen.length === 0 ? 'Build RFI log' : `Build RFI log with ${chosen.length} flag${chosen.length === 1 ? '' : 's'}`}
        </button>
      </div>
      <p className="page-intro">
        These flags have a suggested RFI and are not resolved. Tick the ones to send, then build the log. The RFI number column is left
        blank for you to fill in.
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
                <td className="clamp" title={f.suggested_rfi}>
                  <span>{f.suggested_rfi}</span>
                </td>
                <td>
                  <StatusBadge status={f.status} />
                </td>
              </tr>
            ))}
            {candidates.length === 0 && (
              <tr>
                <td colSpan={7} className="muted wrap">
                  No open flags have a suggested RFI, so there is nothing to send. Check the triage board for flags you moved.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {askMark && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal">
            <h2>Mark these as RFI sent?</h2>
            <p>
              The RFI log has been downloaded. Move {askMark.length} flag{askMark.length === 1 ? '' : 's'} to "RFI sent" on the triage
              board?
            </p>
            <div className="modal-actions">
              <button onClick={() => setAskMark(null)}>No, leave them</button>
              <button
                className="primary"
                onClick={() => {
                  askMark.forEach((id) => moveFlag(id, 'rfi_sent'));
                  setMessage(`Moved ${askMark.length} flag${askMark.length === 1 ? '' : 's'} to RFI sent.`);
                  setAskMark(null);
                  setTicked(new Set());
                }}
              >
                Yes, mark as RFI sent
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
