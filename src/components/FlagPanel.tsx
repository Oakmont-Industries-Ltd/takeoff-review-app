import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { CATEGORY_LABEL, scopeLabel } from '../lib/labels';
import { NoPositionTag, SeverityBadge, StatusBadge } from './Badges';
import { hasPosition } from '../lib/filters';
import { findSheet, sheetLabel } from '../lib/sheets';
import { CloseIcon } from './Icons';

/** Detail for the selected flag. Shows on the flags, drawing, triage and takeoff pages. */
export function FlagPanel({ showDrawingLink }: { showDrawingLink: boolean }) {
  const { selection, flagById, selectFlag, result } = useJob();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const flag = selection.flagId ? flagById.get(selection.flagId) : undefined;

  // Esc closes the panel, unless a dialog or the list of overlapping boxes is open.
  useEffect(() => {
    if (!flag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('.modal-back, .box-picker')) return;
      const t = e.target as HTMLElement | null;
      if (t && t.closest('input, select, textarea')) return;
      selectFlag(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flag, selectFlag]);

  if (!flag || !result) return null;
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
    if (showDrawingLink) navigate('/drawing');
  };

  return (
    <aside className="panel" aria-label={`Flag ${flag.number}`}>
      <div className="panel-head">
        <h2 className="panel-title">{flag.title}</h2>
        <button className="quiet icon-btn close" onClick={() => selectFlag(null)} title="Close (Esc)" aria-label="Close the flag panel">
          <CloseIcon />
        </button>
      </div>
      <dl className="panel-facts">
        <dt>Flag</dt>
        <dd className="tnum">{flag.number}</dd>
        <dt>Severity</dt>
        <dd>
          <SeverityBadge severity={flag.severity} />
        </dd>
        <dt>Status</dt>
        <dd>
          <StatusBadge status={flag.status} />
        </dd>
        <dt>Category</dt>
        <dd>{CATEGORY_LABEL[flag.category]}</dd>
        <dt>Scope</dt>
        <dd>{scopeLabel(flag.scope)}</dd>
      </dl>

      {locs.length > 0 && (
        <div className="panel-nav">
          <button disabled={idx <= 0} onClick={() => goTo(idx - 1)}>
            Back
          </button>
          <span className="of">
            {idx + 1} of {locs.length}
          </span>
          <button disabled={idx >= locs.length - 1} onClick={() => goTo(idx + 1)}>
            Next
          </button>
          {showDrawingLink && (
            <button className="primary" onClick={() => goTo(idx)}>
              Show on drawing
            </button>
          )}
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

      {flag.pm_answer && (
        <section>
          <h3>PM answer</h3>
          <p className="prewrap">{flag.pm_answer}</p>
        </section>
      )}

      {flag.suggested_rfi && (
        <section>
          <h3>Suggested RFI</h3>
          <p className="prewrap rfi">{flag.suggested_rfi}</p>
          <button onClick={copy}>{copied ? 'Copied' : 'Copy RFI text'}</button>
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
          <h3>Locations ({locs.length})</h3>
          <ol className="locations">
            {locs.map((l, i) => (
              <li key={i} className={i === idx ? 'current' : ''}>
                {(() => {
                  const sh = findSheet(result, l.document_id, l.page);
                  const lab = sheetLabel({ sheet_number: l.sheet_number ?? sh?.sheet_number, page: l.page, title: sh?.title }, l.page);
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
    </aside>
  );
}
