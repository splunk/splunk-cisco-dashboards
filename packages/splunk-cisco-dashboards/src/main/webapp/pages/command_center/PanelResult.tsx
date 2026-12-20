import React, { useMemo } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactMetricNumber } from '@/common/lib/metricValueFormat';
import { useAppThemeControls, type AppColorScheme } from '@/common/theme/AppThemeProvider';
import { C3_SERIES_PALETTE, resolveSeriesColor, visualizationPalette } from '@/common/theme/c3VisualizationPalette';
import { AlertTriangle, BarChart3 } from '@/common/icons/SuiIcon';
import type { CenterPanel } from './catalog';
import { chartValues } from './presentation';
import type { CenterRow, CenterSearchState } from './search';
import ResultTable from './ResultTable';

function seriesColor(panel: CenterPanel, field: string, index: number, scheme: AppColorScheme) {
    const palette = visualizationPalette(scheme);
    const color = panel.colors?.[field];
    switch (color) {
        case '#e44273': return palette.critical;
        case '#159352': return palette.positive;
        case '#3abdfa': return palette.info;
        case '#e2a811': return palette.caution;
        case '#d8580f': return palette.orange;
        case '#9b5ff4': return palette.purple;
        case '#f88ddc': return palette.lavender;
        case '#a9afda': return palette.neutral;
        default: return resolveSeriesColor(color ?? C3_SERIES_PALETTE[index % C3_SERIES_PALETTE.length], scheme);
    }
}

function Plot({ panel, rows }: { panel: CenterPanel; rows: CenterRow[] }) {
    const { colorScheme } = useAppThemeControls();
    const { fields, data, truncated } = useMemo(() => chartValues(panel, rows), [panel, rows]);
    if (!fields.length) {return <ResultTable title={panel.title} rows={rows} compact={panel} />;}
    const horizontal = panel.kind === 'bar';
    const series = fields.map((name, index) => ({
        name: name.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2'),
        dataKey: `v${index}`,
        color: seriesColor(panel, name, index, colorScheme),
    }));
    const category = {
        type: 'category' as const,
        dataKey: 'category',
        tickFormatter: (value: string) => value.length > 18 ? `${value.slice(0, 16)}…` : value,
    };
    const numbers = { type: 'number' as const, tickFormatter: formatCompactMetricNumber };
    const axis = { axisLine: false, tickLine: false, tick: { fill: 'var(--sui-content-muted)', fontSize: 'var(--sui-font-size-small)' } };
    return (
        <div className="cc-plot">
            <div className="cc-plot-area" role="img"
                aria-label={`${panel.title}, ${panel.kind} chart. ${fields.join(', ')}. Open details to read the table.`}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} layout={horizontal ? 'vertical' : 'horizontal'}
                        margin={{ top: 8, right: 14, bottom: 0, left: 0 }} accessibilityLayer={false}>
                        <CartesianGrid horizontal={!horizontal} vertical={horizontal}
                            stroke="var(--sui-border)" strokeDasharray="3 4" />
                        <XAxis {...axis} {...(horizontal ? numbers : category)} minTickGap={20} tickMargin={8} />
                        <YAxis {...axis} {...(horizontal ? category : numbers)} width={horizontal ? 114 : 46}
                            interval={horizontal ? 0 : 'preserveEnd'} />
                        <Tooltip
                            cursor={{ fill: 'var(--sui-interactive-hover)', stroke: 'var(--sui-content-muted)' }}
                            contentStyle={{
                                background: 'var(--sui-background-popup)', color: 'var(--sui-content-active)',
                                borderColor: 'var(--sui-border)', borderRadius: 'var(--sui-border-radius)',
                            }}
                            itemStyle={{ color: 'var(--sui-content-default)' }}
                        />
                        {series.map(({ name, dataKey, color }, index) => {
                            const props = { name, dataKey, isAnimationActive: false };
                            const stackId = panel.stacked ? 'total' : undefined;
                            if (panel.kind === 'area') {
                                return <Area key={dataKey} {...props} stroke={color} strokeWidth={2} fill={color}
                                    fillOpacity={0.17} stackId={stackId} dot={data.length === 1} />;
                            }
                            if (panel.kind === 'line') {
                                return <Line key={dataKey} {...props} stroke={color} strokeWidth={2}
                                    strokeDasharray={['', '6 3', '2 3', '8 3 2 3'][index % 4]}
                                    dot={data.length === 1} />;
                            }
                            return <Bar key={dataKey} {...props} fill={color} maxBarSize={22} stackId={stackId} />;
                        })}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <div className="cc-legend">
                {series.map(({ name, dataKey, color }) => <span key={dataKey}><i style={{ background: color }} />{name}</span>)}
                {truncated && <span>Preview · See all results in details</span>}
            </div>
        </div>
    );
}

export function LoadingPlot() {
    return (
        <div className="cc-loading" role="status">
            <span>Running search…</span>
            <div aria-hidden="true"><i /><i /><i /></div>
        </div>
    );
}

function PanelResult({
    panel, result, title,
}: { panel?: CenterPanel; result: CenterSearchState; title: string }) {
    if (result.loading) {return <LoadingPlot />;}
    if (result.error || !result.rows.length) {
        return (
            <div className="cc-empty">
                {result.error ? <AlertTriangle aria-hidden="true" /> : <BarChart3 aria-hidden="true" />}
                <span>{result.error ?? 'No results in this time range'}</span>
            </div>
        );
    }
    if (!panel || panel.kind === 'table') {
        return <ResultTable rows={result.rows} compact={panel} title={title} />;
    }
    return <Plot panel={panel} rows={result.rows} />;
}

export default React.memo(PanelResult);
