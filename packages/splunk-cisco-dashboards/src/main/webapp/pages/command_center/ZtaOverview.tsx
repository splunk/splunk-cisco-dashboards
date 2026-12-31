import React, { useMemo, useState } from 'react';
import Sliders from '@splunk/react-icons/SlidersTripleHorizontal';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Checkbox from '@splunk/react-ui/Checkbox';
import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { PrepareSearch } from './scope';
import { useCommandCenterSearch, type CenterSearchState } from './search';
import { headline, numeric, panelUnit, timeLabel, withTimeGaps } from './presentation';
import { readingNote, nearestReading, priorOffset, priorWindow, sparkPath, sparkPoints } from './ztaMetrics';
import AnimatedMetric from './AnimatedMetric';
import './zta.css';

export interface ZtaOptions { revision: number; prepare: PrepareSearch }
interface Props extends ZtaOptions {
    panels: CenterPanel[];
    range: SplunkSearchTimeRange;
    results: Record<string, CenterSearchState>;
    inspect: (panel: CenterPanel, opener: string, detail?: string) => void;
    renderInfo: (panel: CenterPanel) => React.ReactNode;
    renderPanel: (panel: CenterPanel) => React.ReactNode;
}

function seconds(raw: unknown) {
    const n = numeric(raw);
    return n === null ? Date.parse(String(raw)) / 1000 : n >= 1e12 ? n / 1000 : n;
}

function MetricCard({ panel, result, previous, range, inspect, info }: {
    panel: CenterPanel;
    result: CenterSearchState;
    previous?: CenterSearchState;
    range: SplunkSearchTimeRange;
    info: React.ReactNode;
    inspect: Props['inspect'];
}) {
    const value = useMemo(() => reading(panel, result), [panel, result]);
    const before = useMemo(() => previous && reading(panel, previous), [panel, previous]);
    const priorText = before && value.label !== '—'
        ? previous?.rowLimitReached ? 'Prior result limited' : 'Prior ' + before.exact
        : '';
    const delta = before && before.target !== null && value.target !== null && !previous?.rowLimitReached &&
        !result.rowLimitReached ? value.target - before.target : null;
    const unit = panelUnit(panel);
    const deltaUnit = unit === '%' ? ' pp' : unit.startsWith(' ') ? '' : unit;
    const comparison = delta === null ? '' : delta === 0 ? 'Unchanged' :
        (delta > 0 ? '+' : '') + delta.toLocaleString(undefined, { maximumFractionDigits: 6 }) +
        deltaUnit;
    const id = 'cc-kpi-' + panel.id;
    const field = panel.sparkline;
    const [cursor, setCursor] = useState<{ result: CenterSearchState; index: number }>();
    const { rows, points, path } = useMemo(() => {
        const rows = field && (panel.x ?? '_time') === '_time' && !result.loading && !result.error
            ? withTimeGaps(result.rows) : [];
        const values = rows.map(row => numeric(row[field!]));
        return { rows, points: sparkPoints(values), path: sparkPath(values) };
    }, [field, panel.x, result]);
    const index = cursor?.result === result ? cursor.index : -1;
    const point = points[index];
    const row = rows[index];
    const move = (next: number) => setCursor({ result, index: next });
    const offset = previous && priorOffset(range);
    const priorRow = point && offset ? previous?.rows.find(item =>
        seconds(item._time) === seconds(row._time) - offset) : undefined;
    const prior = field && priorRow ? numeric(priorRow[field]) : null;
    const format = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 8 }) + (panel.suffix ?? '');
    const attempts = numeric(row?.['Bucket Authentications'] ?? row?.BucketAttempts);
    const failures = numeric(row?.['Bucket Failures'] ?? row?.['Connect Failures']);
    const visible = Boolean(point);
    React.useEffect(() => {
        if (!visible) {return undefined;}
        const dismiss = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {setCursor(undefined);}
        };
        document.addEventListener('keydown', dismiss);
        return () => document.removeEventListener('keydown', dismiss);
    }, [visible]);
    return <div className="zta-metric" onPointerLeave={() => setCursor(undefined)}>
        <button id={id} type="button" title={value.context || undefined} className="zta-card" data-status={value.status}
        onClick={() => {setCursor(undefined); inspect(panel, id);}} aria-haspopup="dialog"
        aria-label={[panel.title, value.exact, value.label !== '—' && !value.exact.endsWith(value.unit) && value.unit, value.status, value.context,
            priorText, comparison].filter(Boolean).join(', ')}
        aria-describedby={path ? id + '-help' : undefined}
        onBlur={() => setCursor(undefined)}
        onKeyDown={event => {
            if (!path) {return;}
            if (event.key === 'Escape') {setCursor(undefined); return;}
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {return;}
            event.preventDefault();
            const step = event.key === 'ArrowLeft' || event.key === 'End' ? -1 : 1;
            const start = index < 0 || event.key === 'Home' || event.key === 'End'
                ? (step > 0 ? 0 : points.length - 1) : index + step;
            for (let i = start; i >= 0 && i < points.length; i += step) {
                if (points[i]) {move(i); break;}
            }
        }}>
        <span className="zta-kpi-title">{panel.title} <span aria-hidden="true">↗</span></span>
        <span className="zta-reading"><AnimatedMetric panel={panel} reading={value} loading={result.loading} />
            {result.loading && <strong aria-hidden="true">—</strong>}
            {path && <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="zta-trend"
                onPointerMove={event => {
                    const box = event.currentTarget.getBoundingClientRect();
                    const next = nearestReading(points, (event.clientX - box.left) * 100 / box.width);
                    if (index !== next) {move(next);}
                }}>
                <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
                {points.map((p, i) => p && !points[i - 1] && !points[i + 1] &&
                    <circle key={i} cx={p.x} cy={p.y} r={1.7} fill="currentColor" />)}
                {point && <>
                    <line x1={point.x} x2={point.x} y1="0" y2="40" stroke="currentColor" strokeDasharray="2 2" />
                    <circle cx={point.x} cy={point.y} r="3" fill="currentColor" stroke="var(--cc-paper)" />
                </>}
            </svg>}
        </span>
        <span className="zta-footer"><small>{priorText
            ? [comparison, priorText].filter(Boolean).join(' · ')
            : value.unit || 'Selected period'}</small>
            {value.status && <b>{value.status}</b>}</span>
        {delta !== null && before?.target != null && value.target !== null && Math.min(value.target, before.target) >= 0 &&
            <span className="zta-compare" aria-hidden="true">
                <i style={{ width: `${100 * value.target / Math.max(value.target, before.target, 1)}%` }} />
                <i style={{ width: `${100 * before.target / Math.max(value.target, before.target, 1)}%` }} /></span>}
        {value.context && !value.context.startsWith('Latest bucket') && <small>{value.context}</small>}
        </button>
        {info && <div className="zta-kpi-info" onPointerEnter={() => setCursor(undefined)}>
            {info}
        </div>}
        {path && <span id={id + '-help'} className="zta-help">Use left and right arrows to explore readings. Escape closes the tooltip.</span>}
        <span role="status" aria-atomic="true" className="zta-popover">{point && <>
            <span>{timeLabel(row._time)}</span>
            <strong>{format(point.value)}</strong>
            {panel.metric === 'WindowFailureRatePct' && attempts !== null && failures !== null &&
                <span>{failures.toLocaleString()} of {attempts.toLocaleString()} attempts failed</span>}
            {previous && <span>Prior interval · {previous.loading ? 'Loading…' : previous.rowLimitReached ? 'Limited' : prior === null ? 'Unavailable' : format(prior)}</span>}
            {value.status && <span>Selected window · {value.status}</span>}
        </>}</span>
    </div>;
}

export function reading(panel: CenterPanel, result: CenterSearchState) {
    const value = headline(panel, result.rows, result.record?.vizOptions);
    if (result.loading || result.error || !result.rows.length || value.label === '—') {
        const unit = result.loading ? 'Loading…' : result.error ? 'Search unavailable' : 'No reading';
        return { target: null, label: '—', unit, status: undefined, exact: unit, context: '' };
    }
    const note = readingNote(result, value);
    const field = panel.sparkline;
    const latest = field && (panel.x ?? '_time') === '_time' ? result.rows.reduce((last, item) => {
        const stamp = seconds(item._time);
        return numeric(item[field]) !== null && Number.isFinite(stamp) ? Math.max(last, stamp) : last;
    }, -Infinity) : -Infinity;
    const context = note || (Number.isFinite(latest) ? 'Latest bucket · ' + timeLabel(latest) : '');
    return result.rowLimitReached ? { ...value, context, status: undefined } : { ...value, context };
}

export default function ZtaOverview({ panels, results, range, revision, prepare, inspect, renderInfo, renderPanel }: Props) {
    const metrics = useMemo(() => panels.filter(p => p.metric), [panels]);
    const [chosenIds, setChosenIds] = useState(() => metrics.slice(0, 4).map(p => p.id));
    const chosen = useMemo(() => chosenIds.flatMap(id => panels.filter(p => p.id === id)), [chosenIds, panels]);
    const [compare, setCompare] = useState(false);
    const prior = priorWindow(range);
    const comparing = Boolean(compare && prior);
    const sources = useMemo(() => comparing ? chosen : [], [comparing, chosen]);
    const previous = useCommandCenterSearch(sources, prior ?? range, revision, undefined, undefined, prepare);
    const visible = panels.filter(p => !p.summaryOnly);
    const [lead, ...rest] = visible;
    const readings = metrics.map(panel => ({ panel, ...reading(panel, results[panel.id]) }));
    const flagged = readings.filter(v => v.status === 'Critical' || v.status === 'Warning')
        .sort((a, b) => Number(b.status === 'Critical') - Number(a.status === 'Critical'));
    const scored = readings.filter(v => v.status).length;
    const pending = metrics.filter(p => results[p.id].loading).length;
    const failed = metrics.filter(p => results[p.id].error).length;
    const available = readings.filter(item => item.label !== '—' && !results[item.panel.id].rowLimitReached).length;
    const limited = readings.filter(item => results[item.panel.id].rowLimitReached).length;
    const missing = readings.filter(item => item.label === '—' && !results[item.panel.id].loading && !results[item.panel.id].error).length;
    const statusCount = metrics.length - scored;
    const showAttention = scored > 0 || pending > 0;
    const open = (panel: CenterPanel, id: string) => () => inspect(panel, id);
    return <>
        {!!metrics.length && <>
            <div className="zta-options">
                <small className="zta-coverage" role="status">{available} of {metrics.length} metrics reporting
                    {pending > 0 && ` · ${pending} loading`}{failed > 0 && ` · ${failed} unavailable`}
                    {missing > 0 && ` · ${missing} without readings`}{limited > 0 && ` · ${limited} limited`}
                </small>
                {prior && <Checkbox checked={compare} onChange={() => setCompare(!compare)}>
                    Compare with prior window
                </Checkbox>}
                {metrics.length > 1 && <details onKeyDown={event => {
                    if (event.key === 'Escape') {
                        event.currentTarget.open = false;
                        event.currentTarget.querySelector('summary')?.focus();
                    }
                }} onBlur={event => {
                    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                        event.currentTarget.open = false;
                    }
                }}>
                    <summary><Sliders aria-hidden="true" /> Customize</summary>
                    <div className="zta-menu sui-shadow-overlay">
                        <ControlGroup label={`Choose metrics · ${chosen.length} of 4 selected`}
                            labelPosition="top" controlsLayout="stack" help="Select one to four metrics.">
                            {metrics.map(p => <Checkbox key={p.id} checked={chosen.includes(p)}
                                disabled={chosen.includes(p) ? chosen.length === 1 : chosen.length >= 4}
                                onChange={() => setChosenIds(chosenIds.includes(p.id) ? chosenIds.filter(id => id !== p.id) : [...chosenIds, p.id])}>
                                {p.title}
                            </Checkbox>)}
                        </ControlGroup>
                        <Button appearance="primary" label="Done" onClick={event => {
                            const menu = event.currentTarget.closest('details');
                            if (menu) {menu.open = false; menu.querySelector('summary')?.focus();}
                        }} />
                    </div>
                </details>}
            </div>
            <div className="zta-cards" role="group" aria-label="Key metrics">
                {chosen.map(panel => <MetricCard info={renderInfo(panel)} key={panel.id} panel={panel} result={results[panel.id]}
                    previous={comparing ? previous[panel.id] : undefined} range={range} inspect={inspect} />)}
            </div>
        </>}
        {lead && showAttention && <div className="zta-feature">
            {renderPanel(lead)}
            <aside className="zta-attention">
                <h2>Needs attention <span>{flagged.length}</span></h2>
                {flagged.map(({ panel, status, label }) => {
                    const id = 'zta-alert-' + panel.id;
                    const row = results[panel.id].rows[0];
                    const attempts = numeric(row?.WindowAuths);
                    const failures = numeric(row?.WindowFailures);
                    const device = panel.drilldownIds.find(item => item === 'secure_networking_zta_ise_auth_by_device_fail_rate');
                    return <button type="button" key={id} id={id} data-status={status} aria-haspopup="dialog" onClick={device ? () => inspect(panel, id, device) : open(panel, id)}>
                        <span><b>{status}</b> {label}</span>{panel.title}
                        {device && attempts !== null && failures !== null &&
                            <small className="zta-evidence">{failures.toLocaleString()} of {attempts.toLocaleString()} attempts failed. Check whether failures cluster on one device.</small>}
                        <small className="zta-action">{device ? 'Investigate devices' : 'Investigate'} →</small>
                    </button>;
                })}
                {!flagged.length && <p>{pending ? 'Checking metrics…' : scored
                    ? 'No warnings or critical readings among scored metrics.' : 'No scored readings available.'}</p>}
                <small className="zta-counts"><strong>{metrics.length} metrics</strong> · {scored} scored · {statusCount} unscored</small>
            </aside>
        </div>}
        <div className="cc-panels">{(showAttention ? rest : visible).map(panel => renderPanel(panel))}</div>
    </>;
}
