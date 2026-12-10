import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL } from '../lib/labels';
import type { FlagStatus, Severity } from '../types';

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className="badge" style={{ background: SEVERITY_COLOR[severity] }}>
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

export function StatusBadge({ status }: { status: FlagStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function NoPositionTag() {
  return (
    <span className="tag-nopos" title="The result file has no position on the drawing for this flag">
      no position
    </span>
  );
}
