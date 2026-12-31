import type { CenterPanel } from './catalog';
import type { CenterRow } from './search';
import { chartValues, numeric } from './presentation';

export const auth = 'secure_networking_zta_auth_outcome_trend';
const connections = 'secure_networking_zta_ztna_connection_status_trend';
const radius = 'secure_networking_zta_radius_auth_outcomes_trend';
const risky = 'secure_networking_zta_risky_mfa_outcomes_by_application_factor';

export const deviceSearch = 'secure_networking_zta_ise_auth_by_device_fail_rate';

export function perspectives(p: CenterPanel): string[] {
    if (p.summaryOnly || (p.kind !== 'table' && p.pivot?.[1] === 'readinessSite')) {return [];}
    const modes = basePerspectives(p);
    if (modes.length && p.drilldownIds.includes(deviceSearch)) {modes.push('By device');}
    return modes;
}

function basePerspectives(p: CenterPanel): string[] {
    if (p.searchId === auth && p.sparkline) {return ['Attempts', 'By outcome', 'Access flow'];}
    if (p.searchId === connections || p.searchId === radius) {return ['Breakdown', 'Trend'];}
    if (p.searchId === risky && p.columns?.includes('Risky Outcomes')) {return ['Table', 'Ranked'];}
    if (p.searchId === 'secure_networking_zta_ise_auth_failure_rate_trend') {return ['Heatmap', 'Trend'];}
    if (p.searchId === 'secure_networking_zta_ise_policy_family_activity_trend') {return ['Trend', 'Heatmap'];}
    if (p.sparkline === 'Failure Rate %') {return ['Trend', 'Heatmap'];}
    if (p.kind === 'bar' && p.y.length === 1) {return ['Ranked', 'Table'];}
    if (p.x === '_time' && p.y.length === 1 && p.kind === 'line') {return ['Trend', 'Heatmap'];}
    const label = { table: 'Preview', map: 'Map', linkgraph: 'Network', sankey: 'Flow', punchcard: 'Punchcard',
        line: 'Trend', area: 'Trend', scatter: 'Scatter', column: 'Columns', bar: 'Bars' }[p.kind];
    return [label, 'Table'];
}

export function recipe(p: CenterPanel, mode: string): CenterPanel | undefined {
    if (mode === 'Attempts' && p.sparkline) {
        return { ...p, kind: 'area', y: [p.sparkline], stacked: false, colors: { [p.sparkline]: '#3abdfa' } };
    }
    if (mode === 'Ranked' && p.searchId === risky) {
        return { ...p, kind: 'bar', x: 'Application / Factor', y: ['Risky Outcomes'] };
    }
    if (mode === 'By device') {
        return { id: p.id, title: 'ISE authentication failure rate by device', description: p.description,
            kind: 'bar', searchId: deviceSearch, x: 'Network Device', y: ['Fail Rate %'], seriesUnit: '%', drilldownIds: [] };
    }
    // An undefined recipe requests the actual results table. A table-kind panel
    // instead asks PanelResult for an automatic chart preview.
    return mode === 'Table' ? undefined : p;
}

// Only add mutually exclusive counts, and check every bucket against the search total.
// Missing series are zero only when the remaining counts account for the entire bucket.
export function distribution(p: CenterPanel, rows: CenterRow[]) {
    if (!p.sparkline || !rows.length || ![auth, connections, radius].includes(p.searchId ?? '')) {return undefined;}
    const { fields, data, truncated } = chartValues(p, rows);
    if (truncated || !fields.length || fields.length > 6) {return undefined;}
    const totals = fields.map(() => 0);
    const groups = [];
    const step = Math.ceil(rows.length / 3);
    for (let start = 0; start < data.length; start += step) {
        const counts = fields.map(() => 0);
        const end = Math.min(start + step, data.length);
        for (let j = start; j < end; j += 1) {
            const expected = numeric(rows[j][p.sparkline]);
            const values = fields.map((_, k) => Number(data[j][`v${  k}`] ?? 0));
            if (expected === null || values.some(v => v < 0 || !Number.isSafeInteger(v))
                || values.reduce((a, b) => a + b, 0) !== expected) {return undefined;}
            values.forEach((v, k) => { counts[k] += v; totals[k] += v; });
        }
        groups.push({ counts, label: String(data[start].category), end: String(data[end - 1].category) });
    }
    const total = totals.reduce((a, b) => a + b, 0);
    if (!total) {return undefined;}
    return { fields, groups, total, totals };
}
