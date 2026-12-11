import { useMemo, useRef, useState } from 'react';
import { useWide } from '../lib/useWide';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { filterFlags } from '../lib/filters';
import { STATUSES, STATUS_LABEL, scopeLabel } from '../lib/labels';
import { FlagFilters } from '../components/FlagFilters';
import { SeverityBadge } from '../components/Badges';
import { FlagPanel } from '../components/FlagPanel';
import { AnswerDialog } from '../components/AnswerDialog';
import type { LiveFlag, ReviewStatus } from '../lib/triage';

export function TriagePage() {
  const { liveFlags, filter, moveFlag, selectFlag, selection, importChanges, triage } = useJob();
  // Five columns need room: below this width the flag panel slides over the board.
  const wide = useWide(1500);
  const navigate = useNavigate();
  const shown = useMemo(() => filterFlags(liveFlags, filter).sort((a, b) => a.number - b.number), [liveFlags, filter]);
  const [dragOver, setDragOver] = useState<ReviewStatus | null>(null);
  const [asking, setAsking] = useState<LiveFlag | null>(null);
  const [message, setMessage] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const changeCount = Object.keys(triage?.changes ?? {}).length;

  const requestMove = (flag: LiveFlag, status: ReviewStatus) => {
    if (flag.status === status) return;
    if (status === 'answered_by_pm') setAsking(flag);
    else moveFlag(flag.id, status);
  };

  const onDrop = (status: ReviewStatus, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const flag = liveFlags.find((f) => f.id === id);
    if (flag) requestMove(flag, status);
  };

  return (
    <div className={`triage-layout${selection.flagId && wide ? ' has-panel' : ''}`}>
      <div className="triage-main">
        <div className="toolbar triage-toolbar">
          <h1>Status board</h1>
          <span className="muted">
            {changeCount === 0
              ? 'Drag a card to another column to change its status.'
              : `${changeCount} flag${changeCount === 1 ? '' : 's'} reviewed. Drag a card to change its status.`}
          </span>
          {message && <span className="notice-inline">{message}</span>}
          <span className="spacer" />
          <button className="quiet" onClick={() => importInput.current?.click()} title="Load a review_progress.json file, for example from another computer">
            Load a progress file
          </button>
          <input
            ref={importInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) setMessage(await importChanges(f));
            }}
          />
        </div>
        <FlagFilters shown={shown.length} total={liveFlags.length} />
        <div className="board">
          {STATUSES.map((status) => {
            const cards = shown.filter((f) => f.status === status);
            return (
              <div
                key={status}
                className={`column${dragOver === status ? ' over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(status);
                }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => onDrop(status, e)}
              >
                <h2>
                  {STATUS_LABEL[status]} <span className="count">{cards.length}</span>
                </h2>
                <div className="cards">
                  {cards.length === 0 && <p className="column-empty">No flags here. Drag a card here to move it.</p>}
                  {cards.map((f) => (
                    <div
                      key={f.id}
                      className={`card-flag${f.id === selection.flagId ? ' selected' : ''}`}
                      draggable
                      tabIndex={0}
                      aria-label={`Flag ${f.number}: ${f.title}`}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                          e.preventDefault();
                          selectFlag(f.id, { focus: false });
                        }
                      }}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', f.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => selectFlag(f.id, { focus: false })}
                    >
                      <div className="card-top">
                        <strong>{f.number}</strong> <SeverityBadge severity={f.severity} />
                      </div>
                      <div className="card-title" title={f.title}>
                        {f.title}
                      </div>
                      <div className="card-scope">{scopeLabel(f.scope)}</div>
                      <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                        {(f.locations ?? []).length > 0 && (
                          <button
                            onClick={() => {
                              selectFlag(f.id);
                              navigate('/drawings');
                            }}
                          >
                            Show on drawing
                          </button>
                        )}
                        <select
                          aria-label={`Move flag ${f.number} to`}
                          value=""
                          onChange={(e) => e.target.value && requestMove(f, e.target.value as ReviewStatus)}
                        >
                          <option value="">Move to…</option>
                          {STATUSES.filter((s) => s !== f.status).map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABEL[s]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {selection.flagId && (
        <div className={wide ? 'panel-col' : 'panel-overlay'}>
          <FlagPanel showDrawingLink />
        </div>
      )}
      {asking && (
        <AnswerDialog
          flag={asking}
          onCancel={() => setAsking(null)}
          onSave={(answer) => {
            moveFlag(asking.id, 'answered_by_pm', answer);
            setAsking(null);
          }}
        />
      )}
    </div>
  );
}
