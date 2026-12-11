import { useMemo, useRef, useState } from 'react';
import { useWide } from '../lib/useWide';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { filterFlags } from '../lib/filters';
import { STATUSES, STATUS_LABEL, scopeLabel } from '../lib/labels';
import { FlagFilters } from '../components/FlagFilters';
import { SeverityBadge } from '../components/Badges';
import { FlagPanel } from '../components/FlagPanel';
import type { Flag, FlagStatus } from '../types';

export function TriagePage() {
  const { liveFlags, filter, moveFlag, selectFlag, selection, exportChanges, importChanges, triage, unexported } = useJob();
  const wide = useWide();
  const navigate = useNavigate();
  const shown = useMemo(() => filterFlags(liveFlags, filter).sort((a, b) => a.number - b.number), [liveFlags, filter]);
  const [dragOver, setDragOver] = useState<FlagStatus | null>(null);
  const [asking, setAsking] = useState<Flag | null>(null);
  const [message, setMessage] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const changeCount = Object.keys(triage?.changes ?? {}).length;

  const requestMove = (flag: Flag, status: FlagStatus) => {
    if (flag.status === status) return;
    if (status === 'answered_by_pm') setAsking(flag);
    else moveFlag(flag.id, status);
  };

  const onDrop = (status: FlagStatus, e: React.DragEvent) => {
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
          <h1>Triage board</h1>
          {unexported ? (
            <span className="unexported" role="status" title="Browser storage can be cleared, so export now and then.">
              {changeCount} flag{changeCount === 1 ? '' : 's'} changed, not exported yet.
            </span>
          ) : (
            <span className="muted">
              {changeCount === 0
                ? 'No changes yet. Drag a card to another column to change its status.'
                : `${changeCount} flag${changeCount === 1 ? '' : 's'} changed on this computer and exported. The result file is never changed.`}
            </span>
          )}
          {message && <span className="notice-inline">{message}</span>}
          <button className="quiet" onClick={() => importInput.current?.click()}>
            Import changes
          </button>
          <button className="primary" onClick={exportChanges} disabled={changeCount === 0}>
            Export changes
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
                              navigate('/drawing');
                            }}
                          >
                            Show on drawing
                          </button>
                        )}
                        <select
                          aria-label={`Move flag ${f.number} to`}
                          value=""
                          onChange={(e) => e.target.value && requestMove(f, e.target.value as FlagStatus)}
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

function AnswerDialog({ flag, onCancel, onSave }: { flag: Flag; onCancel: () => void; onSave: (answer: string) => void }) {
  const [text, setText] = useState(flag.pm_answer ?? '');
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="answer-title">
      <div className="modal">
        <h2 id="answer-title">Answer flag {flag.number}</h2>
        <p>{flag.title}</p>
        {flag.suggested_rfi && <p className="muted">Question: {flag.suggested_rfi}</p>}
        <label>
          Your answer
          <textarea autoFocus rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={!text.trim()} onClick={() => onSave(text.trim())}>
            Save answer
          </button>
        </div>
      </div>
    </div>
  );
}
