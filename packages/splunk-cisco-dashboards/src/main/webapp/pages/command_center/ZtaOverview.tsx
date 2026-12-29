import React, { useMemo, useState } from 'react';
import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { PrepareSearch } from './scope';
import { useCommandCenterSearch, type CenterSearchState } from './search';
import { chartValues, headline, numeric } from './presentation';
import { priorWindow, sparkPath } from './ztaMetrics';
import './zta.css';

export interface ZtaOptions { revision: number; prepare: PrepareSearch }
interface Props extends ZtaOptions {
    panels: CenterPanel[];
    range: SplunkSearchTimeRange;
    results: Record<string, CenterSearchState>;
    inspect: (panel: CenterPanel, opener: string) => void;
    renderPanel: (panel: CenterPanel, plot?: CenterPanel, controls?: React.ReactNode) => React.ReactNode;
}

function Trend({ panel, result }: { panel: CenterPanel; result: CenterSearchState }) {
    const field = panel.sparkline;
    if (!field || (panel.x ?? '_time') !== '_time' || result.loading || result.error) {return null;}
    const { data } = chartValues({ ...panel, kind: 'line', y: [field] }, result.rows);
    const path = sparkPath(data.map(row => numeric(row.v0)));
    return path && <svg viewBox="0 0 100 40" aria-hidden="true" className="zta-trend">
        <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
    </svg>;
}

function reading(panel: CenterPanel, result: CenterSearchState) {
    const value = headline(panel, result.rows, result.record?.vizOptions);
    if (result.loading || result.error || !result.rows.length || value.label === '—') {
        const unit = result.loading ? 'Loading…' : result.error ? 'Search unavailable' : 'No reading';
        return { label: '—', unit, status: undefined, exact: unit };
    }
    return value;
}

export default function ZtaOverview({ panels, results, range, revision, prepare, inspect, renderPanel }: Props) {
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
                {chosen.map(panel => {
                    const result = results[panel.id];
                    const value = reading(panel, result);
                    const before = comparing && previous[panel.id] && reading(panel, previous[panel.id]);
                    const id = 'cc-kpi-' + panel.id;
                    return <button key={id} id={id} className="zta-card" data-status={value.status}
                        onClick={open(panel, id)} aria-haspopup="dialog" title={value.exact}>
                        <span>{panel.title} <span aria-hidden="true">↗</span></span>
                        <span><strong>{value.label}</strong><Trend panel={panel} result={result} /></span>
                        <span><small>{before && value.label !== '—'
                            ? 'Prior · ' + (before.label === '—' ? before.unit : before.label)
                            : value.unit || 'Selected period'}</small>
                            {value.status && <b>{value.status}</b>}</span>
                    </button>;
                })}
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
