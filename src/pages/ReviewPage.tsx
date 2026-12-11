import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useJob } from '../store';
import { useWide } from '../lib/useWide';
import { nextToReview, reviewOrder } from '../lib/filters';
import { DrawingViewer } from '../components/DrawingViewer';
import { FlagPanel, type ReviewControls } from '../components/FlagPanel';

/**
 * The main way to work: one flag at a time, high severity first, with the drawing beside it.
 * After Answered, Needs RFI, Done or Skip, the next open flag opens by itself.
 */
export function ReviewPage() {
  const { liveFlags, selection, selectFlag, skipped, markSkipped, resetSkipped } = useJob();
  const wide = useWide();
  const navigate = useNavigate();
  const ordered = useMemo(() => reviewOrder(liveFlags), [liveFlags]);
  const left = useMemo(() => liveFlags.filter((f) => f.status === 'open').length, [liveFlags]);
  // Flags seen on this visit, so Back goes to the one before.
  const history = useRef<string[]>([]);
  const [finished, setFinished] = useState(false);
  // After a decision the flag list changes on the next render. Move on then, from the flag just decided.
  const pendingNext = useRef<string | null>(null);

  const show = useCallback(
    (id: string, remember = true) => {
      if (remember && selection.flagId && selection.flagId !== id) history.current.push(selection.flagId);
      setFinished(false);
      selectFlag(id);
    },
    [selection.flagId, selectFlag],
  );

  const goNext = useCallback(
    (fromId: string | null, extraSkip?: string) => {
      const from = fromId ? ordered.findIndex((f) => f.id === fromId) : -1;
      const skip = extraSkip ? new Set([...skipped, extraSkip]) : skipped;
      const next = nextToReview(ordered, from, skip);
      if (next && next.id !== fromId) show(next.id);
      else {
        if (fromId) history.current.push(fromId);
        setFinished(true);
        selectFlag(null);
      }
    },
    [ordered, skipped, show, selectFlag],
  );

  // Opening the page: carry on with the selected flag if it is still open, else the first open flag.
  useEffect(() => {
    const cur = selection.flagId ? liveFlags.find((f) => f.id === selection.flagId) : undefined;
    if (cur && cur.status === 'open') selectFlag(cur.id);
    else goNext(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingNext.current) {
      const from = pendingNext.current;
      pendingNext.current = null;
      goNext(from);
    }
  }, [liveFlags, goNext]);

  const controls: ReviewControls = {
    left,
    total: liveFlags.length,
    canBack: history.current.length > 0,
    onBack: () => {
      const prev = history.current.pop();
      if (prev) show(prev, false);
    },
    onNext: () => goNext(selection.flagId),
    onSkip: () => {
      if (!selection.flagId) return;
      markSkipped(selection.flagId);
      goNext(selection.flagId, selection.flagId);
    },
    onDecided: () => {
      pendingNext.current = selection.flagId;
    },
    onClose: () => navigate('/'),
    onShow: (id) => show(id),
  };

  const skippedOpen = liveFlags.filter((f) => f.status === 'open' && skipped.has(f.id)).length;

  return (
    <div className={`review-layout${wide ? ' wide' : ''}`}>
      <div className="review-drawing">
        <DrawingViewer />
      </div>
      <div className={wide ? 'panel-col review-col' : 'panel-overlay review-col'}>
        {selection.flagId && !finished ? (
          <FlagPanel showDrawingLink={false} review={controls} />
        ) : (
          <aside className="panel review-panel">
            <h2>{left === 0 ? 'Every flag has been reviewed' : 'You have been through every flag'}</h2>
            {left > 0 && (
              <p>
                {skippedOpen > 0
                  ? `${skippedOpen} flag${skippedOpen === 1 ? ' is' : 's are'} still open because you skipped ${skippedOpen === 1 ? 'it' : 'them'}.`
                  : `${left} flag${left === 1 ? ' is' : 's are'} still open.`}
              </p>
            )}
            <div className="stack">
              {left > 0 && (
                <button
                  className="primary"
                  onClick={() => {
                    resetSkipped();
                    const first = nextToReview(ordered, -1, new Set());
                    if (first) show(first.id);
                  }}
                >
                  Go through the open flags again
                </button>
              )}
              {history.current.length > 0 && (
                <button
                  onClick={() => {
                    const prev = history.current.pop();
                    if (prev) show(prev, false);
                  }}
                >
                  Back to the last flag
                </button>
              )}
              <Link to="/rfis" className="button">
                Next step: send the RFIs
              </Link>
              <Link to="/" className="button quiet">
                Back to the overview
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
