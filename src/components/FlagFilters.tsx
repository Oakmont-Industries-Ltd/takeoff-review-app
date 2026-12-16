import { useJob } from '../store';
import { CATEGORIES, CATEGORY_LABEL, SCOPES, SEVERITIES, SEVERITY_HINT, SEVERITY_LABEL, STATUSES, STATUS_LABEL, scopeLabel } from '../lib/labels';
import { EMPTY_FILTER } from '../lib/filters';

export function FlagFilters({ hideStatus = false, shown, total }: { hideStatus?: boolean; shown: number; total: number }) {
  const { filter, setFilter, result } = useJob();
  const scopesInJob = SCOPES.filter((s) => result?.flags.some((f) => f.scope === s));
  const active = JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER);
  return (
    <div className="filters">
      <div className="filter-row">
        <input
          type="search"
          placeholder="Search title and detail"
          value={filter.search}
          onChange={(e) => setFilter({ ...filter, search: e.target.value })}
          aria-label="Search title and detail"
        />
        <span className="filter-count">
          Showing {shown} of {total}
        </span>
        {active && <button onClick={() => setFilter(EMPTY_FILTER)}>Clear filters</button>}
      </div>
      <div className="filter-row selects">
        <select aria-label="Severity" value={filter.severity} onChange={(e) => setFilter({ ...filter, severity: e.target.value as typeof filter.severity })}>
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s} title={SEVERITY_HINT[s]}>
              {SEVERITY_LABEL[s]}
            </option>
          ))}
        </select>
        <select aria-label="Kind of issue" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value as typeof filter.category })}>
          <option value="">All kinds of issue</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <select aria-label="Scope" value={filter.scope} onChange={(e) => setFilter({ ...filter, scope: e.target.value as typeof filter.scope })}>
          <option value="">All scopes</option>
          {scopesInJob.map((s) => (
            <option key={s} value={s}>
              {scopeLabel(s)}
            </option>
          ))}
        </select>
        {!hideStatus && (
          <select aria-label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as typeof filter.status })}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
