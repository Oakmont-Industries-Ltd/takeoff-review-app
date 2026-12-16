import { useMemo, useState } from 'react';
import { useWide } from '../lib/useWide';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { carriedTotals, safeFileName, sortLinesByScope, takeoffRows } from '../lib/exports';
import { downloadXlsx } from '../lib/excel';
import { LINE_STATUS_LABEL, plainWords, scopeLabel } from '../lib/labels';
import { FlagIcon } from '../components/Icons';
import { FlagPanel } from '../components/FlagPanel';
import type { TakeoffLine } from '../types';
import { doorTagsByLine, summaryFitsRun } from '../lib/extras';

function lineMeta(l: TakeoffLine): string {
  return [plainWords(l.category), LINE_STATUS_LABEL[l.status] ?? plainWords(l.status)].filter(Boolean).join(', ');
}

function formatTotals(t: Record<string, number>): string {
  const parts = Object.entries(t).map(([unit, q]) => `${Number(q.toFixed(2))} ${unit}`);
  return parts.length ? parts.join(', ') : 'nothing carried';
}

export function TakeoffPage() {
  const { result, selectFlag, selection, showPage, flagById, summary } = useJob();
  const wide = useWide();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, TakeoffLine[]>();
    for (const l of sortLinesByScope(result?.takeoff_lines ?? [])) {
      if (!map.has(l.scope)) map.set(l.scope, []);
      map.get(l.scope)!.push(l);
    }
    return Array.from(map.entries());
  }, [result]);

  // Door tags come from the building summary (<job>_summary.json). Without it the column is not shown.
  const doorTags = useMemo(() => (summary && result ? doorTagsByLine(summary, result) : null), [summary, result]);

  if (!result) return null;
  const otherRun = !!summary && !summaryFitsRun(summary, result);

  const exportExcel = async () => {
    setBusy(true);
    setFailed(false);
    setExported(null);
    const fileName = `takeoff_${safeFileName(result.job.id)}_${safeFileName(result.run.id)}.xlsx`;
    try {
      await downloadXlsx(
        fileName,
        'Takeoff',
        takeoffRows(result),
        [26, 50, 12, 14, 12, 9, 6, 22, 30, 12, 10, 10],
      );
      setExported(fileName);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`takeoff-layout${selection.flagId && wide ? ' has-panel' : ''}`}>
      <div className="page-pad takeoff-main">
        <div className="page-head">
          <h1>Takeoff</h1>
          <span className="legend">
            <span>
              <span className="legend-chip line-by_others" aria-hidden="true" />
              By others
            </span>
            <span>
              <span className="legend-chip line-scope_tbc" aria-hidden="true" />
              To be confirmed
            </span>
          </span>
          <span className="spacer" />
          <button className="primary" onClick={exportExcel} disabled={busy}>
            {busy ? 'Building…' : 'Export to Excel'}
          </button>
        </div>
        {exported && (
          <p className="done-line" role="status">
            Downloaded {exported} to your Downloads folder. If a file with that name is already there, your browser adds a number to the new
            one, so nothing is overwritten.
          </p>
        )}
        {failed && (
          <p className="problems" role="alert">
            The Excel file could not be made. Try again. If it still fails, refresh the page. Your review work is safe.
          </p>
        )}
        <p className="page-intro">
          Totals count carried lines only. Lines by others and lines to be confirmed are left out. Export to Excel puts every line in the file,
          with a column that says which kind it is.
        </p>
        {doorTags && (
          <p className="page-intro">
            {otherRun
              ? 'The building summary in this folder was made for another run, so its door tags are not shown. Ask whoever runs the takeoff agents to make it again.'
              : 'Door tags come from the building summary. A line with no tags could not be matched to the summary for sure.'}
          </p>
        )}
        {groups.length === 0 && <p className="muted">This run has no takeoff lines. Check the flags instead, or ask whoever runs the takeoff agents.</p>}
        {groups.map(([scope, lines]) => (
          <section key={scope} className="scope-group">
            <div className="scope-head">
              <h2>{scopeLabel(scope)}</h2>
              <span className="muted small tnum">
                {lines.length} line{lines.length === 1 ? '' : 's'}
              </span>
              <p className="total">
                Total carried <strong>{formatTotals(carriedTotals(lines))}</strong>
              </p>
            </div>
            <div className="table-scroll">
              <table className="data-table takeoff-table">
                <colgroup>
                  <col className="col-item" />
                  <col className="col-size" />
                  <col className="col-rating" />
                  <col className="col-qty" />
                  <col className="col-open" />
                  {doorTags && <col className="col-tags" />}
                  <col className="col-sheet" />
                  <col className="col-flags" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Size</th>
                    <th>Rating</th>
                    <th className="num">Quantity</th>
                    <th>Openings</th>
                    {doorTags && <th>Door tags</th>}
                    <th>Sheet</th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id} className={`line-${l.status}`}>
                      <td title={`${l.item}\n${lineMeta(l)}`}>
                        <span className="flag-title">{l.item}</span>
                        <span className="flag-meta">{lineMeta(l)}</span>
                      </td>
                      <td title={l.size ?? ''}>{l.size ?? ''}</td>
                      <td title={l.rating ?? ''}>{l.rating ?? ''}</td>
                      <td className="num">
                        {l.quantity} {l.unit}
                      </td>
                      <td title={(l.openings ?? []).join(', ')}>{(l.openings ?? []).join(', ')}</td>
                      {doorTags && <td title={doorTags.get(l.id) ?? ''}>{doorTags.get(l.id) ?? ''}</td>}
                      <td>
                        {l.source && (
                          <button
                            className="link source-link"
                            title="Open this page of the drawing"
                            onClick={() => {
                              showPage(l.source!.document_id, l.source!.page);
                              navigate('/drawings');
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
                              className="flag-link"
                              title={f ? `Flag ${f.number}: ${f.title}` : `Flag ${id}`}
                              aria-label={f ? `Open flag ${f.number}` : `Open flag ${id}`}
                              onClick={() => selectFlag(id, { focus: false })}
                            >
                              <FlagIcon size={12} />
                              {f ? f.number : id}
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
        <div className={wide ? 'panel-col' : 'panel-overlay'}>
          <FlagPanel showDrawingLink />
        </div>
      )}
    </div>
  );
}
