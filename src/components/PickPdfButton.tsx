import { useRef } from 'react';
import { useJob } from '../store';

/** Lets Mike pick the PDF for one drawing file in the job. */
export function PickPdfButton({ docId, label = 'Pick the PDF' }: { docId: string; label?: string }) {
  const { assignPdf } = useJob();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="primary" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) assignPdf(docId, f);
          e.target.value = '';
        }}
      />
    </>
  );
}
