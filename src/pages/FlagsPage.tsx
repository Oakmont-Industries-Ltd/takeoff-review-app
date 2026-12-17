import { useEffect, useMemo, useRef, useState } from 'react';
import { useWide } from '../lib/useWide';
import { useJob } from '../store';
import { filterFlags, hasPosition } from '../lib/filters';
import { CATEGORY_LABEL, scopeLabel } from '../lib/labels';
import { FlagFilters } from '../components/FlagFilters';
import { NoPositionTag, SeverityBadge, StatusBadge } from '../components/Badges';
import { FlagPanel } from '../components/FlagPanel';
import { DrawingViewer } from '../components/DrawingViewer';
import { FLAG_LIST_WIDTHS, flagListRows, localDate, safeFileName } from '../lib/exports';
import { downloadXlsx } from '../lib/excel';

export function FlagsPage() {
  const { result, liveFlags, filter, selection, selectFlag } = useJob();
  const [exportNote, setExportNote] = useState('');
  const wide = useWide();
  const shown = useMemo(() => filterFlags(liveFlags, filter).sort((a, b) => a.number - b.number), [liveFlags, filter]);
  const selectedRow = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [selection.flagId]);

  // Up and Down arrows move through the list, unless Mike is typing in a box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const down = e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J';
      const up = e.key === 'ArrowUp' || e.key === 'k' || e.key === 'K';
      if (!down && !up) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, select, textarea, [contenteditable="true"], .modal-back, .box-picker') || t.isContentEditable)) return;
      if (shown.length === 0) return;
      e.preventDefault();
      const i = shown.findIndex((f) => f.id === selection.flagId);
      const next = i < 0 ? 0 : Math.max(0, Math.min(shown.length - 1, i + (down ? 1 : -1)));
      if (shown[next].id !== selection.flagId) selectFlag(shown[next].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, selection.flagId, selectFlag]);

  // Exports the flags on screen, in the order shown, with the same columns as the high priority file.
  const exportList = async () => {
    const fileName = `flags_${safeFileName(result?.job.id ?? 'job')}_${localDate()}.xlsx`;
    try {
      await downloadXlsx(fileName, 'Flags', flagListRows(shown), FLAG_LIST_WIDTHS, { filter: true });
      setExportNote(`Saved ${shown.length} flag${shown.length === 1 ? '' : 's'} to ${fileName} in your Downloads folder.`);
    } catch {
      setExportNote('The Excel file could not be made. Try again.');
    }
  };

  return (
    <div className={`flags-layout${wide ? ' wide' : ''}${selection.flagId ? ' has-panel' : ''}`}>
      <div className="flags-list">
        <FlagFilters shown={shown.length} total={liveFlags.length} />
        <div className="filter-row export-row">
          <button onClick={exportList} disabled={shown.length === 0}>
            Export this list to Excel
          </button>
          {exportNote && (
            <span className="muted small" role="status">
              {exportNote}
            </span>
          )}
        </div>
        <div className="table-scroll" tabIndex={0} aria-label="Flag list. Use the Up and Down arrow keys, or J and K, to move through it.">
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
                const meta = scopeLabel(f.scope);
                const category = CATEGORY_LABEL[f.category] ?? f.category;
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
                    <td title={`${f.title}\n${meta}, ${category}`}>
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
