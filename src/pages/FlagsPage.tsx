import { useEffect, useMemo, useRef, useState } from 'react';
import { useJob } from '../store';
import { filterFlags, hasPosition } from '../lib/filters';
import { CATEGORY_LABEL, scopeLabel } from '../lib/labels';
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

  // Up and Down arrows move through the list, unless Mike is typing in a box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, select, textarea, [contenteditable="true"], .modal-back, .box-picker') || t.isContentEditable)) return;
      if (shown.length === 0) return;
      e.preventDefault();
      const i = shown.findIndex((f) => f.id === selection.flagId);
      const next = i < 0 ? 0 : Math.max(0, Math.min(shown.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (shown[next].id !== selection.flagId) selectFlag(shown[next].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, selection.flagId, selectFlag]);

  return (
    <div className={`flags-layout${wide ? ' wide' : ''}${selection.flagId ? ' has-panel' : ''}`}>
      <div className="flags-list">
        <FlagFilters shown={shown.length} total={liveFlags.length} />
        <div className="table-scroll" tabIndex={0} aria-label="Flag list. Use the Up and Down arrow keys to move through it.">
          <table className="data-table flag-table">
            <colgroup>
              <col className="col-no" />
              <col className="col-sev" />
              <col />
              <col className="col-status" />
            </colgroup>
            <thead>
              <tr>
                <th className="num">No.</th>
                <th>Severity</th>
                <th>Flag</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => {
                const selected = f.id === selection.flagId;
                const meta = `${scopeLabel(f.scope)}, ${CATEGORY_LABEL[f.category] ?? f.category}`;
                return (
                  <tr
                    key={f.id}
                    ref={selected ? selectedRow : undefined}
                    className={`clickable${selected ? ' selected' : ''}`}
                    onClick={() => selectFlag(f.id)}
                  >
                    <td className="num">{f.number}</td>
                    <td>
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td title={`${f.title}\n${meta}`}>
                      <span className="flag-title">
                        {f.title}
                        {!hasPosition(f) && <NoPositionTag />}
                      </span>
                      <span className="flag-meta">{meta}</span>
                    </td>
                    <td>
                      <StatusBadge status={f.status} />
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted wrap">
                    No flags match these filters. Clear the filters to see them all.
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
