import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useJob } from '../store';
import type { Cell, JobSummary } from '../lib/extras';
import { BUILDING_SECTIONS, checkLine, tagLevels, type BuildingSection } from '../lib/building';

/** The building summary from <job>_summary.json. The tab only shows when the job folder has that file. */
export function BuildingPage() {
  const { summary } = useJob();
  const [section, setSection] = useState<BuildingSection>('summary');
  if (!summary) {
    return (
      <div className="page-pad">
        <p>
          This job folder has no building summary. <Link to="/">Go to the overview</Link>.
        </p>
      </div>
    );
  }
  return (
    <div className="page-pad building">
      <div className="page-head">
        <h1>Building</h1>
        <span className="muted small">{checkLine(summary)}</span>
      </div>
      <p className="page-intro">
        A summary of the whole building from the AI's count: floors, door totals, door tags by level, door types by level and unit types. Made on{' '}
        {summary.made_on}.
      </p>
      <div className="section-switch" role="group" aria-label="Part of the summary">
        {BUILDING_SECTIONS.map(([key, label]) => (
          <button key={key} className={section === key ? 'on' : ''} aria-pressed={section === key} onClick={() => setSection(key)}>
            {label}
          </button>
        ))}
      </div>
      {section === 'summary' && <SummarySection s={summary} />}
      {section === 'tags' && <TagsSection s={summary} />}
      {section === 'types' && <DoorTypesSection s={summary} />}
      {section === 'units' && <UnitsSection s={summary} />}
    </div>
  );
}

const show = (v: Cell | undefined | null) => (v === undefined || v === null ? '' : String(v));

function SummarySection({ s }: { s: JobSummary }) {
  const b = s.building;
  return (
    <>
      <section className="card">
        <h2>Parts of the building</h2>
        <dl className="facts">
          {b.parts.map((p) => (
            <Fact key={p.part} label={p.part} value={p.text} />
          ))}
          <Fact label="Towers" value={b.towers_text ?? ''} />
          <Fact label="Levels" value={b.levels.length ? `${b.levels.length} levels` : ''} />
        </dl>
      </section>
      <section className="card">
        <h2>Totals in Oakmont scope</h2>
        <div className="table-scroll">
          <table className="data-table building-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Parkade</th>
                <th className="num">Common areas</th>
                <th className="num">Suites</th>
                <th className="num">Total</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {b.totals.map((t) => (
                <tr key={t.item}>
                  <td title={t.item}>{t.item}</td>
                  <td className="num">{show(t.parkade)}</td>
                  <td className="num">{show(t.common)}</td>
                  <td className="num">{show(t.suite)}</td>
                  <td className="num">
                    <strong>{show(t.total)}</strong>
                  </td>
                  <td title={t.note ?? ''}>{t.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {(b.suites_by_type ?? []).length > 0 && (
        <section className="card">
          <h2>Suites by unit type</h2>
          <div className="table-scroll">
            <table className="data-table narrow-table">
              <thead>
                <tr>
                  <th>Unit type</th>
                  <th className="num">Suites</th>
                </tr>
              </thead>
              <tbody>
                {b.suites_by_type!.map((u) => (
                  <tr key={u.unit_type}>
                    <td title={u.unit_type}>{u.unit_type}</td>
                    <td className="num">{u.suites}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card">
        <h2>Floors</h2>
        <div className="table-scroll">
          <table className="data-table building-table floors-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Parts</th>
                <th className="num">Suites</th>
                <th className="num">Door openings</th>
                <th>Typical floors</th>
                <th>Sheets disagree?</th>
              </tr>
            </thead>
            <tbody>
              {b.floors.map((f) => (
                <tr key={f.level}>
                  <td>{f.level}</td>
                  <td title={f.parts}>{f.parts}</td>
                  <td className="num">{f.suites}</td>
                  <td className="num">{f.door_openings}</td>
                  <td title={f.typical}>{f.typical}</td>
                  <td title={f.sheets_disagree}>{f.sheets_disagree}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function TagsSection({ s }: { s: JobSummary }) {
  const levels = useMemo(() => tagLevels(s), [s]);
  const [level, setLevel] = useState('');
  const rows = s.tags_by_level.filter((t) => !level || t.level === level);
  return (
    <section className="card">
      <div className="page-head">
        <h2 style={{ margin: 0 }}>Door tags by level</h2>
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {levels.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <span className="muted small tnum">
          {rows.length} row{rows.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="table-scroll">
        <table className="data-table building-table">
          <thead>
            <tr>
              <th>Level</th>
              <th>Part</th>
              <th>Door tag</th>
              <th>Door type</th>
              <th>Opening type</th>
              <th>Scope</th>
              <th className="num">Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={`${t.level}-${t.part}-${t.tag}-${i}`}>
                <td>{t.level}</td>
                <td title={t.part}>{t.part}</td>
                <td title={t.tag}>{t.tag}</td>
                <td title={show(t.door_type)}>{show(t.door_type)}</td>
                <td title={t.opening_type ?? ''}>{t.opening_type ?? ''}</td>
                <td title={t.scope ?? ''}>{t.scope ?? ''}</td>
                <td className="num">{t.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DoorTypesSection({ s }: { s: JobSummary }) {
  const g = s.door_types_by_level;
  return (
    <section className="card">
      <h2>Door types by level</h2>
      <p className="muted small">Door openings in Oakmont scope. A pair of doors is one opening.</p>
      {g.rows.length === 0 ? (
        <p className="muted">No door openings in the AI's count yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table grid-table" style={{ minWidth: 320 + g.levels.length * 56 }}>
            <thead>
              <tr>
                <th className="grid-name">Part</th>
                <th className="grid-name wide">Door type</th>
                {g.levels.map((l) => (
                  <th key={l} className="num">
                    {l}
                  </th>
                ))}
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r, i) => (
                <tr key={`${r.part}-${r.door_type}-${i}`}>
                  <td title={r.part}>{r.part}</td>
                  <td title={r.door_type}>{r.door_type}</td>
                  {g.levels.map((l) => (
                    <td key={l} className="num">
                      {r.counts[l] || ''}
                    </td>
                  ))}
                  <td className="num">
                    <strong>{r.total}</strong>
                  </td>
                </tr>
              ))}
              <tr className="total-row">
                <td>
                  <strong>Total</strong>
                </td>
                <td />
                {g.levels.map((l) => (
                  <td key={l} className="num">
                    {g.level_totals[l] || ''}
                  </td>
                ))}
                <td className="num">
                  <strong>{g.total}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function UnitsSection({ s }: { s: JobSummary }) {
  const u = s.unit_types;
  if (!u.rows.length) {
    return (
      <section className="card">
        <h2>Unit types</h2>
        <p className="muted">No suites in the AI's count yet.</p>
      </section>
    );
  }
  return (
    <>
      <section className="card">
        <h2>Suites by level and unit type</h2>
        <div className="table-scroll">
          <table className="data-table grid-table" style={{ minWidth: 160 + u.types.length * 64 }}>
            <thead>
              <tr>
                <th className="grid-name">Level</th>
                {u.types.map((t) => (
                  <th key={t} className="num" title={t}>
                    {t}
                  </th>
                ))}
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {u.rows.map((r) => (
                <tr key={r.level}>
                  <td>{r.level}</td>
                  {u.types.map((t) => (
                    <td key={t} className="num">
                      {r.counts[t] || ''}
                    </td>
                  ))}
                  <td className="num">
                    <strong>{r.total}</strong>
                  </td>
                </tr>
              ))}
              <tr className="total-row">
                <td>
                  <strong>Total</strong>
                </td>
                {u.types.map((t) => (
                  <td key={t} className="num">
                    {u.type_totals[t] || ''}
                  </td>
                ))}
                <td className="num">
                  <strong>{u.total}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      {u.doors_per_unit.length > 0 && (
        <section className="card">
          <h2>Doors per unit type</h2>
          <div className="table-scroll">
            <table className="data-table building-table">
              <thead>
                <tr>
                  <th>Unit type</th>
                  <th className="num">Suites</th>
                  <th>Doors per unit by tag</th>
                  <th className="num">Doors per unit</th>
                  <th className="num">Doors in all suites</th>
                </tr>
              </thead>
              <tbody>
                {u.doors_per_unit.map((d, i) => (
                  <tr key={`${d.unit_type}-${i}`}>
                    <td title={d.unit_type}>{d.unit_type}</td>
                    <td className="num">{show(d.suites)}</td>
                    <td title={d.by_tag ?? ''}>{d.by_tag ?? ''}</td>
                    <td className="num">{show(d.doors_per_unit)}</td>
                    <td className="num">{show(d.doors_in_all_suites)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}
