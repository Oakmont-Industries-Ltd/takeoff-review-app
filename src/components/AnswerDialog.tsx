import { useEffect, useState } from 'react';
import type { LiveFlag } from '../lib/triage';

/** Asks for Mike's answer when a flag is marked Answered. Esc cancels, Ctrl+Enter saves. */
export function AnswerDialog({ flag, onCancel, onSave }: { flag: LiveFlag; onCancel: () => void; onSave: (answer: string) => void }) {
  const [text, setText] = useState(flag.pm_answer ?? '');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const save = () => text.trim() && onSave(text.trim());
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="answer-title">
      <div className="modal">
        <h2 id="answer-title">Answer flag {flag.number}</h2>
        <p>{flag.title}</p>
        {flag.suggested_rfi && <p className="muted">Question: {flag.suggested_rfi}</p>}
        <label>
          Your answer
          <textarea
            autoFocus
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                save();
              }
            }}
          />
        </label>
        <div className="modal-actions">
          <span className="muted small">Ctrl+Enter saves. Esc cancels.</span>
          <span className="spacer" />
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={!text.trim()} onClick={save}>
            Save answer
          </button>
        </div>
      </div>
    </div>
  );
}
