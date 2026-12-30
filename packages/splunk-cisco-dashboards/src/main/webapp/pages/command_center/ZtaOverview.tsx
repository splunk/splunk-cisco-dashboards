import React, { useMemo, useState } from 'react';
import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { PrepareSearch } from './scope';
import { useCommandCenterSearch, type CenterSearchState } from './search';
import { headline, numeric, timeLabel, withTimeGaps } from './presentation';
import { nearestReading, priorOffset, priorWindow, sparkPath, sparkPoints } from './ztaMetrics';
import AnimatedMetric from './AnimatedMetric';
import './zta.css';

export interface ZtaOptions { revision: number; prepare: PrepareSearch }
interface Props extends ZtaOptions {
    panels: CenterPanel[];
    range: SplunkSearchTimeRange;
    results: Record<string, CenterSearchState>;
    inspect: (panel: CenterPanel, opener: string) => void;
    renderInfo: (panel: CenterPanel) => React.ReactNode;
    renderPanel: (panel: CenterPanel, plot?: CenterPanel, controls?: React.ReactNode) => React.ReactNode;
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
    const value = reading(panel, result);
    const before = previous && reading(panel, previous);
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
        <button id={id} className="zta-card" data-status={value.status}
        onClick={() => {setCursor(undefined); inspect(panel, id);}} aria-haspopup="dialog"
        aria-label={[panel.title, value.exact, value.label !== '—' && value.unit, value.status,
            before && value.label !== '—' && 'Prior ' + before.exact].filter(Boolean).join(', ')}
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
        <span><AnimatedMetric panel={panel} reading={value} loading={result.loading} />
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
        <span className="zta-footer"><small>{before && value.label !== '—'
            ? 'Prior · ' + (before.label === '—' ? before.unit : before.label)
            : value.unit || 'Selected period'}</small>
            {value.status && <b>{value.status}</b>}</span>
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
            {previous && <span>Prior interval · {previous.loading ? 'Loading…' : prior === null ? 'Unavailable' : format(prior)}</span>}
            {value.status && <span>Selected window · {value.status}</span>}
        </>}</span>
    </div>;
}

function reading(panel: CenterPanel, result: CenterSearchState) {
    const value = headline(panel, result.rows, result.record?.vizOptions);
    if (result.loading || result.error || !result.rows.length || value.label === '—') {
        const unit = result.loading ? 'Loading…' : result.error ? 'Search unavailable' : 'No reading';
        return { target: null, label: '—', unit, status: undefined, exact: unit };
    }
    return value;
}

export default function ZtaOverview({ panels, results, range, revision, prepare, inspect, renderInfo, renderPanel }: Props) {
    const metrics = useMemo(() => panels.filter(p => p.metric), [panels]);
    const [chosen, setChosen] = useState(() => metrics.slice(0, 4));
    const [compare, setCompare] = useState(false);
    const prior = priorWindow(range);
    const comparing = Boolean(compare && prior);
    const sources = useMemo(() => comparing ? chosen : [], [comparing, chosen]);
    const previous = useCommandCenterSearch(sources, prior ?? range, revision, undefined, undefined, prepare);
    const visible = panels.filter(p => !p.summaryOnly);
    const [lead, ...rest] = visible;
    const [outcomes, setOutcomes] = useState(false);
    const attempts = lead?.searchId === 'secure_networking_zta_auth_outcome_trend' && lead.sparkline;
    const plot: CenterPanel = attempts && !outcomes ? {
        ...lead, kind: 'area', y: [attempts], stacked: false, colors: { [attempts]: '#3abdfa' },
    } : lead;
    const readings = metrics.map(panel => ({ panel, ...reading(panel, results[panel.id]) }));
    const flagged = readings.filter(v => v.status === 'Critical' || v.status === 'Warning')
        .sort((a, b) => Number(b.status === 'Critical') - Number(a.status === 'Critical'));
    const scored = readings.filter(v => v.status).length;
    const pending = metrics.filter(p => results[p.id].loading).length;
    const failed = metrics.filter(p => results[p.id].error).length;
    const open = (panel: CenterPanel, id: string) => () => inspect(panel, id);
    return <>
        {!!metrics.length && <>
            <div className="zta-options">
                {prior && <label><input type="checkbox" checked={compare}
                    onChange={e => setCompare(e.target.checked)} /> Compare with prior window</label>}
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
                    <summary>Customize</summary>
                    <div className="zta-menu">
                        <strong>Choose up to four metrics</strong>
                        {metrics.map(p => <label key={p.id}>
                            <input type="checkbox" checked={chosen.includes(p)}
                                disabled={chosen.includes(p) ? chosen.length === 1 : chosen.length >= 4}
                                onChange={e => setChosen(e.target.checked ? [...chosen, p] : chosen.filter(v => v !== p))} />
                            {p.title}
                        </label>)}
                        <button className="zta-done" onClick={event => {
                            const menu = event.currentTarget.closest('details');
                            if (menu) {menu.open = false; menu.querySelector('summary')?.focus();}
                        }}>Done</button>
                    </div>
                </details>}
            </div>
            <div className="zta-cards" role="group" aria-label="Key metrics">
                {chosen.map(panel => <MetricCard info={renderInfo(panel)} key={panel.id} panel={panel} result={results[panel.id]}
                    previous={comparing ? previous[panel.id] : undefined} range={range} inspect={inspect} />)}
            </div>
        </>}
        {lead && <div className="zta-feature">
            {renderPanel(lead, plot, attempts && <div className="zta-switch" role="group" aria-label="Authentication chart">
                <button aria-pressed={!outcomes} onClick={() => setOutcomes(false)}>Attempts</button>
                <button aria-pressed={outcomes} onClick={() => setOutcomes(true)}>By outcome</button>
            </div>)}
            <aside className="zta-attention">
                <h2>Needs attention <span>{flagged.length}</span></h2>
                {flagged.map(({ panel, status, label }) => {
                    const id = 'zta-alert-' + panel.id;
                    return <button key={id} id={id} data-status={status} aria-haspopup="dialog" onClick={open(panel, id)}>
                        <span><b>{status}</b> {label} ↗</span>{panel.title}
                    </button>;
                })}
                {!flagged.length && <p>{pending ? 'Checking metrics…' : scored
                    ? 'No warnings or critical readings among scored metrics.' : 'No scored readings available.'}</p>}
                <small>{scored} of {metrics.length} metrics scored{failed ? ' · ' + failed + ' searches unavailable' : ''}</small>
            </aside>
        </div>}
        <div className="cc-panels">{rest.map(panel => renderPanel(panel))}</div>
    </>;
}
