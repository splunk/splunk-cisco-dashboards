import React from 'react';
import { OneCdRadioBar } from '@/common/components/workspace/OneCdPrimitives';
import { useAppThemeControls } from '@/common/theme/AppThemeProvider';
import { visualizationPalette } from '@/common/theme/c3VisualizationPalette';
import type { CenterPanel } from './catalog';
import type { CenterSearchState } from './search';
import { numeric, timeLabel, withTimeGaps } from './presentation';
import { distribution, perspectives, recipe } from './ztaPerspectives';
import PlotSurface from './PlotSurface';
import type { Pivot } from './ResultTable';
import PanelResult from './PanelResult';

export interface Views {
    device?: CenterSearchState | null;
    get: (panel: CenterPanel) => string;
    set: (panel: CenterPanel, value: string) => void;
    focus: (panel: CenterPanel, start: number, end: number) => void;
}

const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });
function epoch(raw: unknown) {
    const n = numeric(raw);
    if (n === null) {return Date.parse(String(raw)) / 1000;}
    return n >= 1e12 ? n / 1000 : n;
}

function Mix({ model, flow }: { model: NonNullable<ReturnType<typeof distribution>>; flow: boolean }) {
    const { fields, total, totals, groups } = model;
    const colors = visualizationPalette(useAppThemeControls().colorScheme);
    const palette = fields.map((field, i) => {
        if (field === 'Success' || field === 'Connected') {return colors.positive;}
        if (field === 'Failure' || field === 'Denied') {return colors.critical;}
        if (field === 'Other' || field === 'Unknown') {return colors.neutral;}
        return [colors.info, colors.purple, colors.orange, colors.lavender, colors.neutral, colors.caution][i];
    });
    const width = (v: number) => v * 152 / total;
    const offset = (values: number[], i: number) => width(values.slice(0, i).reduce((a, b) => a + b, 0));
    const top = (i: number) => 14 + i * 9 + offset(totals, i);
    let start = 14;
    const peak = totals.indexOf(Math.max(...totals));
    return <>
        <div className="zta-mix">
            {flow ? <svg viewBox="0 0 440 222" role="img" aria-label="Attempts grouped by consecutive time buckets and outcome">
                {groups.map(({ counts, label, end }, g) => {
                    const y = start;
                    const height = offset(counts, fields.length);
                    start += height + 15;
                    return <g key={label + end}>
                        <rect x={133} y={y} width={6} height={height} fill={colors.neutral} />
                        <text x={125} y={y + height / 2 + 4} textAnchor="end" fontSize={11} fill="currentColor">{label}</text>
                        {counts.map((v, i) => {
                            const from = y + offset(counts, i) + width(v) / 2;
                            const to = top(i) + offset(groups.map(group => group.counts[i]), g) + width(v) / 2;
                            return v > 0 && <path key={fields[i]} d={`M139 ${from} C260 ${from} 300 ${to} 426 ${to}`}
                                stroke={palette[i]} strokeWidth={width(v)} fill="none" opacity={0.68}>
                                <title>{label} through {end} · {fields[i]} · {number(v)}</title>
                            </path>;
                        })}
                    </g>;
                })}
                {fields.map((field, i) => <rect key={field} x={426} y={top(i)} width={7} height={width(totals[i])} fill={palette[i]} />)}
            </svg> : <svg viewBox="0 0 200 200" role="img" aria-label={`Total ${number(total)}`}>
                {fields.map((field, i) => <circle key={field} cx={100} cy={100} r={78} pathLength={100}
                    stroke={palette[i]} strokeWidth={22} fill="none" transform="rotate(-90 100 100)"
                    strokeDasharray={`${100 * totals[i] / total} 100`} strokeDashoffset={-100 * offset(totals, i) / 152}>
                    <title>{field} · {number(totals[i])}</title></circle>)}
                <text x={100} y={105} textAnchor="middle" fill="currentColor" fontSize={18}>{number(total)}</text>
            </svg>}
            <div>{fields.map((field, i) => <div className="zta-share" key={field}>
                <i style={{ background: palette[i] }} />{field}<b>{number(totals[i])}</b>
                <span>{(100 * totals[i] / total).toFixed(1)}%</span>
            </div>)}</div>
        </div>
        <small>{flow && 'Group start → outcome. Ribbon width shows attempts. '}{fields[peak]} accounted for {number(totals[peak])} of {number(total)}.</small>
    </>;
}

export default function ZtaPlot({ panel, result, views, expand, pivot }: {
    panel: CenterPanel; result: CenterSearchState; views: Views; pivot?: Pivot; expand?: () => void;
}) {
    const mode = views.get(panel);
    const options = perspectives(panel);
    const ready = !result.loading && !result.error && !result.rowLimitReached && result.rows.length > 0;
    const mix = ready && (mode === 'Access flow' || mode === 'Breakdown') && distribution(panel, result.rows);
    const heat = mode === 'Heatmap' && ready;
    const field = panel.sparkline ?? panel.y[0];
    const rows = heat ? withTimeGaps(result.rows) : [];
    const values = rows.map(row => numeric(row[field]));
    const peak = Math.max(...values.filter((v): v is number => v !== null));
    const suffix = field === 'Failure Rate %' ? '%' : '';
    const canPlot = Number.isFinite(peak) && rows.length <= 168 && values.every(v => v === null || v >= 0);
    const controls = options.length > 1 && <div className="zta-lenses">
            <OneCdRadioBar ariaLabel={`${panel.title} perspective`} value={mode}
                options={options.map(label => ({ label, value: label }))} onChange={value => views.set(panel, value)} />
        </div>;
    if (mode === 'By device') {
        const ranked = [...result.rows].sort((a, b) =>
            (numeric(b['Fail Rate %']) ?? -1) - (numeric(a['Fail Rate %']) ?? -1));
        return <>{controls}<small>ISE authentication failure rate by network device</small>
            <PanelResult title={panel.title} panel={recipe(panel, mode)} result={{ ...result, rows: ranked }} expand={expand} />
        </>;
    }
    if (mix) {return <>{controls}<PlotSurface title={panel.title} expand={expand}><Mix model={mix} flow={mode === 'Access flow'} /></PlotSurface></>;}
    if (heat && canPlot) {return <>{controls}
                <div className="zta-heat">{rows.map((row, i) => {
                    const v = values[i];
                    const label = timeLabel(row._time);
                    const start = epoch(row._time);
                    const end = epoch(rows[i + 1]?._time);
                    const zoom = Boolean(expand && v !== null && start > 0 && end > start);
                    const high = suffix && v !== null && v === peak && v > 0;
                    const tint = high ? 'var(--zta-peak, #de7e42)' : 'var(--sui-content-link)';
                    const strength = v === null ? 0 : 6 + 24 * v / (peak || 1);
                    const text = v === null ? 'No reading' : number(v) + suffix;
                    return <button key={String(row._time)} type="button" disabled={!expand || v === null}
                        title={`${label} · ${text}${zoom ? ' · Investigate this interval' : ''}`}
                        onClick={() => zoom ? views.focus(panel, start, end) : expand?.()}
                        style={{ background: `color-mix(in srgb, ${tint} ${high ? 65 : strength}%, var(--sui-background-section))` }}>
                        <small>{label}</small><strong>{v === null ? '—' : text}</strong>
                    </button>;
                })}</div>
                <small>{field} · Peak {number(peak)}{suffix} at {timeLabel(rows[values.indexOf(peak)]?._time)}. Dashes mark gaps.</small>
            </>;}
    return <>{controls}
                {ready && ['Heatmap', 'Access flow', 'Breakdown'].includes(mode) &&
                    <small>This perspective needs complete, compatible buckets. Showing the original chart.</small>}
                <PanelResult title={panel.title} panel={recipe(panel, mode)} pivot={pivot} action={panel.pivot} result={result} expand={expand} />
    </>;
}
