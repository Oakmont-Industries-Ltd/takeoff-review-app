import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { carriedTotals, safeFileName, sortLinesByScope, takeoffRows } from '../lib/exports';
import { downloadXlsx } from '../lib/excel';
import { LINE_STATUS_LABEL, scopeLabel } from '../lib/labels';
import { FlagPanel } from '../components/FlagPanel';
import type { TakeoffLine } from '../types';

function formatTotals(t: Record<string, number>): string {
  const parts = Object.entries(t).map(([unit, q]) => `${Number(q.toFixed(2))} ${unit}`);
  return parts.length ? parts.join(', ') : 'nothing carried';
}

export function TakeoffPage() {
  const { result, selectFlag, selection, showPage, flagById } = useJob();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, TakeoffLine[]>();
    for (const l of sortLinesByScope(result?.takeoff_lines ?? [])) {
      if (!map.has(l.scope)) map.set(l.scope, []);
      map.get(l.scope)!.push(l);
    }
    return Array.from(map.entries());
  }, [result]);

  if (!result) return null;

  const exportExcel = async () => {
    setBusy(true);
    try {
      await downloadXlsx(
        `takeoff_${safeFileName(result.job.id)}_${safeFileName(result.run.id)}.xlsx`,
        'Takeoff',
        takeoffRows(result),
        [26, 50, 12, 14, 12, 9, 6, 22, 30, 12, 10, 10],
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`takeoff-layout${selection.flagId ? ' has-panel' : ''}`}>
      <div className="page-pad takeoff-main">
        <div className="toolbar">
          <h1>Takeoff</h1>
          <button className="primary" onClick={exportExcel} disabled={busy}>
            {busy ? 'Building…' : 'Export to Excel'}
          </button>
          <span className="legend">
            <span className="line-by_others legend-chip">By others</span>
            <span className="line-scope_tbc legend-chip">Scope to be confirmed</span>
          </span>
        </div>
        {groups.length === 0 && <p className="muted">This run has no takeoff lines.</p>}
        {groups.map(([scope, lines]) => (
          <section key={scope} className="scope-group">
            <h2>
              {scopeLabel(scope)} <span className="muted small">{lines.length} lines</span>
            </h2>
            <p className="total">
              Total carried: <strong>{formatTotals(carriedTotals(lines))}</strong>
              <span className="muted small"> (by others and scope to be confirmed lines are left out)</span>
            </p>
            <div className="table-scroll">
              <table className="takeoff-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Size</th>
                    <th>Rating</th>
                    <th className="num">Quantity</th>
                    <th>Unit</th>
                    <th>Status</th>
                    <th>Openings</th>
                    <th>Source sheet</th>
                    <th aria-label="Flags" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id} className={`line-${l.status}`}>
                      <td>{l.item}</td>
                      <td>{l.category ?? ''}</td>
                      <td>{l.size ?? ''}</td>
                      <td>{l.rating ?? ''}</td>
                      <td className="num">{l.quantity}</td>
                      <td>{l.unit}</td>
                      <td>{LINE_STATUS_LABEL[l.status]}</td>
                      <td className="openings-cell" title={(l.openings ?? []).join(', ')}>
                        {(l.openings ?? []).join(', ')}
                      </td>
                      <td>
                        {l.source && (
                          <button
                            className="link"
                            title="Open this page of the drawing"
                            onClick={() => {
                              showPage(l.source!.document_id, l.source!.page);
                              navigate('/drawing');
                            }}
                          >
                            {l.source.sheet_number ?? `Page ${l.source.page}`}
                          </button>
                        )}
                      </td>
                      <td>
                        {(l.flag_ids ?? []).map((id) => {
                          const f = flagById.get(id);
                          return (
                            <button
                              key={id}
                              className="flag-icon"
                              title={f ? `Flag ${f.number}: ${f.title}` : `Flag ${id}`}
                              onClick={() => selectFlag(id, { focus: false })}
                            >
                              ⚑{f ? f.number : id}
                            </button>
                          );
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      {selection.flagId && (
        <div className="panel-col">
          <FlagPanel showDrawingLink />
        </div>
      )}
    </div>
  );
}
