import { useCallback, useEffect, useState } from 'react';
import { closeFlagPanel } from '../lib/panel';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { CATEGORY_LABEL, STATUS_LABEL, scopeLabel } from '../lib/labels';
import { NoPositionTag, SeverityBadge, StatusBadge } from './Badges';
import { hasPosition } from '../lib/filters';
import { findSheet, sheetLabel } from '../lib/sheets';
import { pageWithSheet } from '../lib/extras';
import { CloseIcon } from './Icons';
import { AnswerDialog } from './AnswerDialog';
import type { LiveFlag, ReviewStatus, TriageChange } from '../lib/triage';

/** Extra controls when the panel is used on the Review page. */
export interface ReviewControls {
  left: number;
  total: number;
  canBack: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Called after Answered, Needs RFI or Done, to move on to the next flag. */
  onDecided: () => void;
  onClose: () => void;
  /** Brings a flag back on screen after Undo. */
  onShow: (flagId: string) => void;
}

/** True when a key press should not be taken as a shortcut: Mike is typing, or a dialog is open. */
export function shortcutBlocked(e: KeyboardEvent): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return true;
  const t = e.target as HTMLElement | null;
  if (t && (t.closest('input, select, textarea, [contenteditable="true"]') || t.isContentEditable)) return true;
  return !!document.querySelector('.modal-back, .box-picker');
}

interface LastAction {
  flagId: string;
  number: number;
  label: string;
  previous: TriageChange | undefined;
}

/** Detail for the selected flag, with buttons to decide what to do with it. Shows on every page that lists flags. */
export function FlagPanel({ showDrawingLink, review }: { showDrawingLink: boolean; review?: ReviewControls }) {
  const { selection, flagById, selectFlag, result, moveFlag, restoreFlag, triage, sheetIndex } = useJob();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState<LiveFlag | null>(null);
  const [last, setLast] = useState<LastAction | null>(null);
  const flag = selection.flagId ? flagById.get(selection.flagId) : undefined;

  const decide = useCallback(
    (f: LiveFlag, status: ReviewStatus, answer?: string) => {
      setLast({ flagId: f.id, number: f.number, label: STATUS_LABEL[status], previous: triage?.changes[f.id] });
      moveFlag(f.id, status, answer);
      review?.onDecided();
    },
    [moveFlag, review, triage],
  );

  const undo = () => {
    if (!last) return;
    restoreFlag(last.flagId, last.previous);
    if (review) review.onShow(last.flagId);
    else selectFlag(last.flagId, { focus: false });
    setLast(null);
  };

  // Shortcuts: A answered, R needs RFI, D done, and on the Review page S skip, J next, K back. Esc closes.
  useEffect(() => {
    if (!flag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented || document.querySelector('.modal-back, .box-picker')) return;
        const t = e.target as HTMLElement | null;
        if (t && t.closest('input, select, textarea')) return;
        closeFlagPanel(selectFlag, review?.onClose);
        return;
      }
      if (shortcutBlocked(e)) return;
      const k = e.key.toLowerCase();
      if (k === 'a') setAsking(flag);
      else if (k === 'r') decide(flag, 'needs_rfi');
      else if (k === 'd') decide(flag, 'resolved');
      else if (review && k === 's') review.onSkip();
      else if (review && k === 'j') review.onNext();
      else if (review && k === 'k') review.canBack && review.onBack();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flag, selectFlag, decide, review]);

  if (!flag || !result) {
    return null;
  }
  const locs = flag.locations ?? [];
  const idx = Math.min(selection.locIndex, Math.max(locs.length - 1, 0));
  const docTitle = (id: string) => {
    const d = result.documents.find((x) => x.id === id);
    return d?.title ?? d?.file.split('/').pop() ?? id;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(flag.suggested_rfi ?? '');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = flag.suggested_rfi ?? '';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const goTo = (i: number) => {
    selectFlag(flag.id, { locIndex: i });
    if (showDrawingLink) navigate('/drawings');
  };

  const done = review ? review.total - review.left : 0;

  return (
    <aside className={`panel${review ? ' review-panel' : ''}`} aria-label={`Flag ${flag.number}`}>
      {review && (
        <div className="review-progress">
          <div className="review-progress-row">
            <strong role="status">
              {review.left} of {review.total} left
            </strong>
            <span className="spacer" />
            <button onClick={review.onBack} disabled={!review.canBack} title="Back to the flag before (K)">
              Back
            </button>
            <button onClick={review.onNext} title="Next flag, without deciding (J)">
              Next
            </button>
          </div>
          <div className="progress-bar" aria-hidden="true">
            <span style={{ width: `${review.total ? (done / review.total) * 100 : 0}%` }} />
          </div>
        </div>
      )}
      <div className="panel-head">
        <h2 className="panel-title">
          <span className="panel-num">Flag {flag.number}</span> {flag.title}
        </h2>
        {!review && (
          <button className="quiet icon-btn close" onClick={() => selectFlag(null)} title="Close (Esc)" aria-label="Close the flag panel">
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="panel-badges">
        <SeverityBadge severity={flag.severity} />
        <StatusBadge status={flag.status} />
      </div>
      <dl className="panel-facts">
        <dt>Scope</dt>
        <dd>{scopeLabel(flag.scope)}</dd>
        <dt>Issue</dt>
        <dd>{CATEGORY_LABEL[flag.category]}</dd>
      </dl>

      <section className="decide" aria-label="Decide what to do with this flag">
        <h3>Decide this flag</h3>
        <div className="decide-grid">
          <button className="decide-btn" aria-pressed={flag.status === 'answered_by_pm'} onClick={() => setAsking(flag)} title="You know the answer. Type it in.">
            <span>Answered</span>
            <kbd>A</kbd>
          </button>
          <button className="decide-btn" aria-pressed={flag.status === 'needs_rfi'} onClick={() => decide(flag, 'needs_rfi')} title="Ask the architect. It goes on the RFI log.">
            <span>Needs RFI</span>
            <kbd>R</kbd>
          </button>
          <button className="decide-btn" aria-pressed={flag.status === 'resolved'} onClick={() => decide(flag, 'resolved')} title="Nothing more to do on this flag.">
            <span>Done</span>
            <kbd>D</kbd>
          </button>
          {review ? (
            <button className="decide-btn" onClick={review.onSkip} title="Leave it open and come back later.">
              <span>Skip</span>
              <kbd>S</kbd>
            </button>
          ) : (
            <button className="decide-btn" disabled={flag.status === 'open'} onClick={() => decide(flag, 'open')}>
              <span>Back to Open</span>
            </button>
          )}
        </div>
        {!last && (
          <p className="muted small decide-tip">
            {review
              ? 'Answered if you know the answer. Needs RFI to ask the architect. Done if nothing more is needed. Skip to come back later.'
              : 'Answered if you know the answer. Needs RFI to ask the architect. Done if nothing more is needed.'}
          </p>
        )}
        {last && (
          <p className="undo-line" role="status">
            Flag {last.number} marked {last.label}.{' '}
            <button className="link" onClick={undo}>
              Undo
            </button>
          </p>
        )}
      </section>

      {flag.pm_answer && (
        <section>
          <h3>Your answer</h3>
          <p className="prewrap">{flag.pm_answer}</p>
        </section>
      )}

      {locs.length > 1 && (
        <div className="panel-nav">
          <button disabled={idx <= 0} onClick={() => goTo(idx - 1)}>
            Previous box
          </button>
          <span className="of">
            Box {idx + 1} of {locs.length}
          </span>
          <button disabled={idx >= locs.length - 1} onClick={() => goTo(idx + 1)}>
            Next box
          </button>
        </div>
      )}
      {locs.length > 0 && showDrawingLink && (
        <div className="panel-nav">
          <button className="primary" onClick={() => goTo(idx)}>
            Show on drawing
          </button>
        </div>
      )}
      {!hasPosition(flag) && (
        <p className="muted">
          <NoPositionTag /> This flag has no box on the drawing.
        </p>
      )}

      {flag.detail && (
        <section>
          <h3>Detail</h3>
          <p className="prewrap">{flag.detail}</p>
        </section>
      )}

      {flag.suggested_rfi && (
        <section>
          <h3>Suggested question for the architect</h3>
          <p className="prewrap rfi">{flag.suggested_rfi}</p>
          <button onClick={copy}>{copied ? 'Copied' : 'Copy question for the architect'}</button>
        </section>
      )}

      {(flag.openings ?? []).length > 0 && (
        <section>
          <h3>Openings ({flag.openings!.length})</h3>
          <p className="openings">{flag.openings!.join(', ')}</p>
        </section>
      )}

      {locs.length > 0 && (
        <section>
          <h3>Where on the drawings ({locs.length})</h3>
          <ol className="locations">
            {locs.map((l, i) => (
              <li key={i} className={i === idx ? 'current' : ''}>
                {(() => {
                  const sh = findSheet(result, l.document_id, l.page);
                  // With the job's sheet index, the page number and its sheet. Without it, as before.
                  const lab =
                    pageWithSheet(sheetIndex, l.document_id, l.page) ??
                    sheetLabel({ sheet_number: l.sheet_number ?? sh?.sheet_number, page: l.page, title: sh?.title }, l.page);
                  return (
                    <button className="link" onClick={() => goTo(i)} title={lab.full}>
                      {lab.text}
                    </button>
                  );
                })()}
                {l.label ? ` ${l.label}` : ''}
                {!l.bbox && <NoPositionTag />}
                {result.documents.length > 1 && <span className="loc-doc">{docTitle(l.document_id)}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {asking && (
        <AnswerDialog
          flag={asking}
          onCancel={() => setAsking(null)}
          onSave={(answer) => {
            const f = asking;
            setAsking(null);
            decide(f, 'answered_by_pm', answer);
          }}
        />
      )}
    </aside>
  );
}
