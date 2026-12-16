import { SEVERITY_HINT, SEVERITY_LABEL, STATUS_LABEL } from '../lib/labels';
import type { Severity } from '../types';
import type { ReviewStatus } from '../lib/triage';

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`badge badge-${severity}`} title={SEVERITY_HINT[severity]}>
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

export function StatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function NoPositionTag() {
  return (
    <span className="tag-nopos" title="This flag has no box on the drawing">
      Not on drawing
    </span>
  );
}
