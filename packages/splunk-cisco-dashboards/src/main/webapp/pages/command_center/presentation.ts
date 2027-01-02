import { metricUnit, formatMetricNumber, toFiniteMetricNumber } from '@/common/lib/metricValueFormat';
import { metricDefinition, metricBands, computeStatus } from '@/common/lib/metricSeverity';
import type { CenterPanel } from './catalog';
import type { CenterRow } from './search';

export const numeric = (raw: unknown) => typeof raw === 'number' || typeof raw === 'string'
    ? toFiniteMetricNumber(raw) : null;

export const displayCell = (raw: unknown): string => {
    if (raw == null || raw === '') {return '—';}
    return Array.isArray(raw) ? raw.join(', ') : String(raw);
};

// Leading spaces on count labels indicate a separate caption, e.g. " devices".
export function panelUnit(panel: CenterPanel) {
    const { suffix } = panel;
    if (suffix === ' bytes out') {return 'B';}
    if (suffix?.startsWith(' ') && !['ms', '%', '/ 100', '/100'].includes(suffix.trim())) {
        return suffix;
    }
    return metricUnit(panel.metric, suffix);
}

export function chartUnit(panel: CenterPanel, field: string) {
    if (panel.seriesUnit) {return panel.seriesUnit;}
    if (panel.metric === 'WindowRetainability' && ['ise_success', 'ztna_success'].includes(field)) {return '%';}
    if (panel.metric === 'CurrentHealthScore' && field === 'health_score') {return '%';}
    // A percentage headline can sit above an outcome chart that plots counts.
    const unit = field === panel.metric ? panelUnit(panel) : metricUnit(field);
    return unit.startsWith(' ') ? '' : unit;
}

// Reuse the reviewed thresholds only for the exact search and rollup field.
// A search without a threshold is informational, including when it returns zero.
export function headline(panel: CenterPanel, rows: CenterRow[], options?: Record<string, unknown>) {
    const { metric } = panel;
    const row = metric ? [...rows].reverse().find(item => numeric(item[metric]) !== null) : undefined;
    const raw = metric ? (row ?? rows[rows.length - 1])?.[metric] : undefined;
    const value = numeric(raw);
    if (panel.id === 'last_refresh' && raw != null) {
        const stamp = timeLabel(raw);
        return { target: null, label: stamp, unit: '', status: undefined, exact: stamp };
    }
    const rule = metricBands(metricDefinition(options, metric)?.thresholds);
    const score = computeStatus(value ?? NaN, rule, row);
    const bands = panel.studioBands;
    // The saturation tile displays a ratio but scores the number of affected APs.
    const measured = panel.id === 'q5_at_risk_count' ? numeric(rows[rows.length - 1]?.at_risk) : value;
    const baseStatus = score === 'unknown' ? undefined : ({ healthy: 'Healthy', warning: 'Warning', critical: 'Critical' } as const)[score];
    const status = bands && measured !== null
        ? bands.labels[Number(measured >= bands.bounds[0]) + Number(measured >= bands.bounds[1])] ?? undefined
        : baseStatus;
    const suffix = panelUnit(panel);
    const rounded = value === null || panel.precision === undefined ? value : Number(value.toFixed(panel.precision));
    const label = rounded === null ? displayCell(raw) : formatReading(panel, rounded);
    let unit = '';
    if (rounded !== null) {
        if (suffix.startsWith(' ')) {unit = suffix.trim();}
        if (metric === 'WindowFailureRatePct') {unit = 'failure rate';}
        if (!unit && panel.sourceView && rows.length > 1 && rows[rows.length - 1]._time != null) {
            unit = 'Latest interval';
        }
    }
    return { target: rounded, label, unit, status, insufficient: Boolean(rule && score === 'unknown'), exact: value === null ? displayCell(raw) : `${value.toLocaleString()}${suffix}` };
}

function formatReading(panel: CenterPanel, value: number) {
    const suffix = panelUnit(panel);
    const displayUnit = suffix.startsWith(' ') ? '' : suffix;
    return panel.precision && panel.precision > 2
        ? value.toLocaleString(undefined, { maximumFractionDigits: panel.precision }) + displayUnit
        : formatMetricNumber(value, displayUnit);
}

// Insights Suite's cubic ease-out. Round only the visible frame, never the search result.
export const countUpDuration = 900;
export function countUpValue(from: number, target: number, elapsed: number) {
    if (elapsed >= countUpDuration) {return target;}
    const progress = Math.max(0, elapsed / countUpDuration);
    return from + (target - from) * (1 - (1 - progress) ** 3);
}

export function formatFrame(panel: CenterPanel, value: number, target: number) {
    const digits = panel.precision ?? (Number.isInteger(target) ? 0 : 2);
    return formatReading(panel, Number(value.toFixed(digits)));
}

export function resultColumns(rows: CenterRow[], panel?: CenterPanel): string[] {
    const fields = new Set(rows.flatMap(row => Object.keys(row)));
    const visible = [...fields].filter(field => field === '_time' || !field.startsWith('_'));
    // Keep compact previews legible. Drilldowns, Search and Canvas still use
    // every result column. An action field must survive even if it is last.
    if (panel && !panel.columns && visible.length > 3) {
        const primary = panel.pivot?.[0];
        const first = primary && visible.includes(primary) ? [primary] : [];
        return [...first, ...visible.filter(field => field !== primary)].slice(0, 3);
    }
    const selected = visible.filter(field => panel?.columns?.includes(field));
    return selected?.length ? selected : visible;
}

export function timeLabel(raw: unknown) {
    const value = numeric(raw);
    const date = new Date(value === null ? String(raw) : value * (value < 1e12 ? 1000 : 1));
    return Number.isFinite(date.getTime())
        ? date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : displayCell(raw);
}

// Restore omitted time buckets only when a regular sampling interval is evident.
// Cap long breaks at two empty slots so sparse searches cannot inflate the chart.
export function withTimeGaps(rows: CenterRow[]): CenterRow[] {
    if (rows.length < 4) {return rows;}
    const timestamps = rows.map(row => {
        const seconds = numeric(row._time);
        if (seconds === null) {return Date.parse(String(row._time));}
        return seconds < 1e12 ? seconds * 1000 : seconds;
    });
    const intervals = timestamps.slice(1).map((stamp, i) => stamp - timestamps[i]);
    if (intervals.some(step => !Number.isFinite(step) || step <= 0)) {return rows;}
    const step = Math.min(...intervals);
    if (intervals.filter(n => n === step).length <= intervals.length / 2) {return rows;}
    return rows.flatMap((row, index) => {
        const span = intervals[index] / step;
        if (span < 2 || !Number.isInteger(span)) {return [row];}
        return [row, ...Array.from({ length: Math.min(2, span - 1) }, (_, offset) =>
            ({ _time: new Date(timestamps[index] + (offset + 1) * step).toISOString() }))];
    });
}

export function chartValues(panel: CenterPanel, rows: CenterRow[]) {
    const x = panel.x ?? '_time';
    const candidates = panel.y.length ? panel.y : resultColumns(rows)
        .filter(field => field !== x && !panel.exclude?.includes(field) && field !== panel.metric);
    const fields = candidates.filter(field => rows.some(row => numeric(row[field]) !== null));
    // SPL can produce field names containing dots, brackets, or other path syntax.
    // Bind chart values by ordinal so Recharts reads only the intended fields.
    const plotted = fields.slice(0, 8);
    const ranked = panel.kind === 'bar';
    const trend = x === '_time' && ['line', 'area'].includes(panel.kind);
    const limited = ranked ? rows.slice(0, 8) : rows;
    const shown = trend ? withTimeGaps(limited) : limited;
    const data: Record<string, string | number | null>[] = shown.map(row => ({
        category: x === '_time' ? timeLabel(row[x]) : displayCell(row[x]),
        ...Object.fromEntries(plotted.map((field, i) => [`v${i}`, numeric(row[field])])),
    }));
    return { data, fields: plotted, truncated: fields.length > plotted.length || shown.length < rows.length };
}
