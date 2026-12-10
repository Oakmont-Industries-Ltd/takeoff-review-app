import { useEffect, useMemo, useRef, useState } from 'react';
import { useJob } from '../store';
import { filterFlags, hasPosition } from '../lib/filters';
import { CATEGORY_LABEL, SEVERITY_COLOR, scopeLabel } from '../lib/labels';
import { FlagFilters } from '../components/FlagFilters';
import { NoPositionTag, SeverityBadge, StatusBadge } from '../components/Badges';
import { FlagPanel } from '../components/FlagPanel';
import { DrawingViewer } from '../components/DrawingViewer';

function useWide(minWidth: number): boolean {
  const query = `(min-width: ${minWidth}px)`;
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}

export function FlagsPage() {
  const { liveFlags, filter, selection, selectFlag } = useJob();
  const wide = useWide(1100);
  const shown = useMemo(() => filterFlags(liveFlags, filter).sort((a, b) => a.number - b.number), [liveFlags, filter]);
  const selectedRow = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [selection.flagId]);

  return (
    <div className={`flags-layout${wide ? ' wide' : ''}${selection.flagId ? ' has-panel' : ''}`}>
      <div className="flags-list">
        <FlagFilters shown={shown.length} total={liveFlags.length} />
        <div className="table-scroll">
          <table className="flag-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Severity</th>
                <th>Category</th>
                <th>Scope</th>
                <th>Status</th>
                <th>Title</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => {
                const selected = f.id === selection.flagId;
                return (
                  <tr
                    key={f.id}
                    ref={selected ? selectedRow : undefined}
                    className={selected ? 'selected' : ''}
                    onClick={() => selectFlag(f.id)}
                    style={{ borderLeftColor: SEVERITY_COLOR[f.severity] }}
                  >
                    <td className="num">{f.number}</td>
                    <td>
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td>{CATEGORY_LABEL[f.category]}</td>
                    <td>{scopeLabel(f.scope)}</td>
                    <td>
                      <StatusBadge status={f.status} />
                    </td>
                    <td>
                      {f.title} {!hasPosition(f) && <NoPositionTag />}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    No flags match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {wide && (
        <div className="flags-drawing">
          <DrawingViewer />
        </div>
      )}
      {selection.flagId && (
        <div className={wide ? 'panel-col' : 'panel-overlay'}>
          <FlagPanel showDrawingLink={!wide} />
        </div>
      )}
    </div>
  );
}
