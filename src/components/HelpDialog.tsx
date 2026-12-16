import { useEffect, useRef } from 'react';

const SEEN_KEY = 'oakmont-help-seen';

export function helpSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export const SHORTCUTS: [string, string][] = [
  ['J', 'Next flag'],
  ['K', 'Back to the flag before'],
  ['A', 'Answered (type your answer)'],
  ['R', 'Needs RFI'],
  ['D', 'Done'],
  ['S', 'Skip'],
  ['Esc', 'Close'],
];

/** The 30 second guide. Opens by itself on the first visit, and from "How to use this" in the header. */
export function HelpDialog({ onClose }: { onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    onClose();
  };
  useEffect(() => {
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal help">
        <h2 id="help-title">How to use this</h2>
        <ol className="help-steps">
          <li>
            <strong>Open the job folder.</strong> Click <em>Open job folder</em> and pick the job's folder, or drag the folder onto the page. The
            app finds the takeoff results and the drawings in it.
          </li>
          <li>
            <strong>Click Start reviewing.</strong> The most important flag opens first, with its spot on the drawing beside it.
          </li>
          <li>
            <strong>Decide each flag:</strong> <em>Answered</em> (type your answer), <em>Needs RFI</em>, <em>Done</em> or <em>Skip</em>. The next
            flag opens by itself.
          </li>
          <li>
            <strong>Send the RFIs.</strong> An RFI (request for information) is a question to the architect. On the RFIs page, the flags you
            marked Needs RFI are ticked. Click <em>Build RFI log</em> to download the list as an Excel file.
          </li>
          <li>
            <strong>Export the takeoff.</strong> On the Takeoff page, click <em>Export to Excel</em>. Your work is saved into the job folder as you
            go (in Chrome or Edge).
          </li>
        </ol>
        <h3>Marks on the drawing</h3>
        <ul className="help-marks">
          <li>
            <span className="mark-sample mark-current" aria-hidden="true" />
            <span>
              <strong>Yellow with a dark outline</strong> is the flag you are on.
            </span>
          </li>
          <li>
            <span className="mark-sample mark-other" aria-hidden="true">
              <span className="mark-num">7</span>
            </span>
            <span>
              <strong>A box with a numbered coloured tag</strong> is another flag. The colour is its severity: red is High, orange is Medium,
              grey is Low.
            </span>
          </li>
          <li>
            <span className="mark-sample mark-plain" aria-hidden="true" />
            <span>
              <strong>A plain box with no number</strong> is part of the architect's drawing, not a flag.
            </span>
          </li>
        </ul>
        <p className="small">
          Highlights already saved in a PDF, like an estimator's, show too. To hide them, turn on <em>Hide markups</em> above the drawing.
        </p>
        <h3>Keyboard shortcuts while reviewing</h3>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([k, what]) => (
              <tr key={k}>
                <td>
                  <kbd>{k}</kbd>
                </td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Files you open stay on this computer. Nothing is uploaded.</p>
        <div className="modal-actions">
          <span className="spacer" />
          <button ref={button} className="primary" onClick={close}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
