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
      <div className="toolbar">
        <h1>RFI log</h1>
        <button className="primary" disabled={chosen.length === 0} onClick={build}>
          Build RFI log ({chosen.length})
        </button>
        {message && <span className="notice-inline">{message}</span>}
      </div>
      <p className="muted">
        These flags have a suggested RFI and are not resolved. Tick the ones to send, then build the log. The RFI number column is left
        blank for you to fill in.
      </p>
      <table className="rfi-table">
        <thead>
          <tr>
            <th>
              <input
                type="checkbox"
                aria-label="Tick all"
                checked={allTicked}
                onChange={() => setTicked(allTicked ? new Set() : new Set(candidates.map((f) => f.id)))}
              />
            </th>
            <th>No.</th>
            <th>Severity</th>
            <th>Sheet</th>
            <th>Openings</th>
            <th>Question</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {candidates.map((f) => (
            <tr key={f.id} onClick={() => toggle(f.id)} className={ticked.has(f.id) ? 'selected' : ''}>
              <td>
                <input type="checkbox" checked={ticked.has(f.id)} onChange={() => toggle(f.id)} onClick={(e) => e.stopPropagation()} />
              </td>
              <td className="num">{f.number}</td>
              <td>
                <SeverityBadge severity={f.severity} />
              </td>
              <td>{sheetNumbersOf(f)}</td>
              <td className="openings-cell" title={(f.openings ?? []).join(', ')}>
                {(f.openings ?? []).join(', ')}
              </td>
              <td>{f.suggested_rfi}</td>
              <td>
                <StatusBadge status={f.status} />
              </td>
            </tr>
          ))}
          {candidates.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                No open flags have a suggested RFI.
              </td>
            </tr>
          )}
        </tbody>
      </table>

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
