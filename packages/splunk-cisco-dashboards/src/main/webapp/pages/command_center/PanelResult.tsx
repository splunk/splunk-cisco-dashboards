import React, { useMemo } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactMetricNumber, formatByteMetricNumber, formatMetricNumber } from '@/common/lib/metricValueFormat';
import { useAppThemeControls, type AppColorScheme } from '@/common/theme/AppThemeProvider';
import { C3_SERIES_PALETTE, resolveSeriesColor, visualizationPalette } from '@/common/theme/c3VisualizationPalette';
import { AlertTriangle, BarChart3 } from '@/common/icons/SuiIcon';
import { preview } from './previews';
import PlotSurface from './PlotSurface';
import type { CenterPanel } from './catalog';
import { chartUnit, chartValues, displayCell } from './presentation';
import type { CenterRow, CenterSearchState } from './search';
import ResultTable, { type Pivot } from './ResultTable';
import SpecialtyPlot from './SpecialtyPlot';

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

// Give category/severity pairs separate lines. Constrain each line in pixels
// so wide glyphs cannot extend past the chart edge.
function CategoryTick({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value: string } }) {
    const label = String(payload?.value ?? '');
    const lines = label.split(' • ');
    const pair = lines.length === 2;
    const height = pair ? 32 : 16;
    return (
        <foreignObject x={x - 104} y={y - height / 2} width={104} height={height}>
            <div className="cc-axis-label" title={label}>
                <span>{pair ? lines[0] : label}</span>
                {pair && <span>{lines[1]}</span>}
            </div>
        </foreignObject>
    );
}

function Plot({ panel, rows, pivot, expand }: { panel: CenterPanel; rows: CenterRow[]; pivot?: Pivot; expand?: () => void }) {
    const { colorScheme } = useAppThemeControls();
    const { fields, data, truncated } = useMemo(() => chartValues(panel, rows), [panel, rows]);
    if (!fields.length) {
        const message = rows[0]?.message ?? rows[0]?.['Data Status'];
        return <PlotSurface expand={expand} title={panel.title}>
            <span className="cc-empty">{message ? displayCell(message) : 'No measured values. See the rows in Panel results.'}</span>
        </PlotSurface>;
    }
    const trend = panel.kind === 'area' || panel.kind === 'line';
    if (trend && data.length === 1 && fields.length === 1 && typeof data[0].v0 === 'number') {
        return <PlotSurface expand={expand} title={panel.title}>
            <div className="cc-reading"><strong>{formatMetricNumber(data[0].v0, chartUnit(panel, fields[0]))}</strong>
                <span>{fields[0].replace(/_/g, ' ')} · {data[0].category}</span></div>
        </PlotSurface>;
    }
    const horizontal = panel.kind === 'bar';
    const paired = horizontal && data.some(row => String(row.category).includes(' • '));
    const minHeight = horizontal ? 40 + data.length * (paired ? 38 : 20) : undefined;
    const canSelectSite = panel.pivot?.[1] === 'readinessSite' && Boolean(pivot);
    const series = fields.map((name, index) => ({
        name: name.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2'),
        dataKey: `v${index}`,
        overlay: !horizontal && panel.overlayFields?.includes(name),
        // Isolated observations use columns so a single reading remains visible.
        isolated: data.length === 1 || data.some((row, i) =>
            row[`v${index}`] != null && data[i - 1]?.[`v${index}`] == null && data[i + 1]?.[`v${index}`] == null),
        bridge: trend && !panel.stacked && data.some((row, i) =>
            row[`v${index}`] == null && data[i - 1]?.[`v${index}`] != null && data[i + 1]?.[`v${index}`] != null)
            && !data.some((row, i) => i && row[`v${index}`] == null && data[i - 1][`v${index}`] == null),
        color: seriesColor(panel, name, index, colorScheme),
    }));
    const gaps = trend && series.some(item => data.some(row => row[item.dataKey] == null));
    const category = {
        type: 'category' as const,
        dataKey: 'category',
        tickFormatter: (value: string) => value.length > 18 ? `${value.slice(0, 16)}…` : value,
    };
    const seriesUnits = fields.map(field => chartUnit(panel, field));
    const axisUnit = seriesUnits.every(unit => unit === seriesUnits[0]) ? seriesUnits[0] : '';
    const numbers = {
        type: 'number' as const,
        tickFormatter: (value: number) => axisUnit === 'B' ? formatByteMetricNumber(value) : formatCompactMetricNumber(value) + axisUnit,
    };
    const axisWidth = axisUnit ? 62 : 46;
    const axis = { axisLine: false, tickLine: false, tick: { fill: 'var(--sui-content-muted)', fontSize: 'var(--sui-font-size-small)' } };
    return (
        <PlotSurface expand={expand} title={panel.title}>
            <div className="cc-plot-area" role="img" style={{ minHeight }}
                aria-label={`${panel.title}, ${panel.kind} chart. ${fields.join(', ')}. Use View table in Panel results to read the values.`}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} layout={horizontal ? 'vertical' : 'horizontal'}
                        margin={{ top: 8, right: 14, bottom: 0, left: 0 }} accessibilityLayer={false}>
                        <CartesianGrid horizontal={!horizontal} vertical={horizontal}
                            stroke="var(--sui-border)" strokeDasharray="3 4" />
                        <XAxis {...axis} {...(horizontal ? numbers : category)} minTickGap={20} tickMargin={8} />
                        <YAxis {...axis} {...(horizontal ? category : numbers)} width={horizontal ? 114 : axisWidth}
                            tick={horizontal ? <CategoryTick /> : axis.tick}
                            interval={horizontal ? 0 : 'preserveEnd'} />
                        {series.some(item => item.overlay) && (
                            <YAxis {...axis} {...numbers} yAxisId="overlay" orientation="right" width={42} />
                        )}
                        <Tooltip
                            formatter={(value, _name, item) => {
                                const unit = seriesUnits[Number(String(item.dataKey).slice(1))];
                                if (unit === 'B' && typeof value === 'number') {return formatByteMetricNumber(value);}
                                return unit && value != null ? `${value}${unit}` : String(value);
                            }}
                            cursor={{ fill: 'var(--sui-interactive-hover)', stroke: 'var(--sui-content-muted)' }}
                            contentStyle={{
                                background: 'var(--sui-background-popup)', color: 'var(--sui-content-active)',
                                borderColor: 'var(--sui-border)', borderRadius: 'var(--sui-border-radius)',
                            }}
                            itemStyle={{ color: 'var(--sui-content-default)' }}
                        />
                        {series.filter(item => item.bridge && !item.isolated).map(({ dataKey, color, overlay }) =>
                            <Line key={`bridge-${dataKey}`} dataKey={dataKey} stroke={color} strokeDasharray="3 5"
                                connectNulls dot={false} activeDot={false} tooltipType="none" legendType="none"
                                yAxisId={overlay ? 'overlay' : 0} isAnimationActive={false} />)}
                        {series.map(({ name, dataKey, color, overlay, isolated }, index) => {
                            const props = { name, dataKey, isAnimationActive: false };
                            const stackId = panel.stacked ? 'total' : undefined;
                            if (isolated && (trend || overlay)) {
                                return <Bar key={dataKey} {...props} fill={color} maxBarSize={22}
                                    yAxisId={overlay ? 'overlay' : 0} stackId={stackId} />;
                            }
                            if (overlay) {
                                return <Line key={dataKey} {...props} yAxisId="overlay" stroke={color}
                                    strokeWidth={2} strokeDasharray="5 3" dot={false} />;
                            }
                            if (panel.kind === 'area') {
                                return <Area key={dataKey} {...props} stroke={color} strokeWidth={2} fill={color}
                                    fillOpacity={0.17} stackId={stackId} dot={false} />;
                            }
                            if (panel.kind === 'line') {
                                return <Line key={dataKey} {...props} stroke={color} strokeWidth={2}
                                    strokeDasharray={['', '6 3', '2 3', '8 3 2 3'][index % 4]}
                                    dot={false} />;
                            }
                            return <Bar key={dataKey} {...props} fill={color} maxBarSize={22} stackId={stackId}
                                cursor={canSelectSite ? 'pointer' : undefined}
                                onClick={canSelectSite ? (_bar, row, event) => {
                                    const site = rows[row]?.Site;
                                    if (typeof site === 'string' && site) {pivot?.('readinessSite', site, event.currentTarget);}
                                } : undefined} />;
                        })}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <div className="cc-legend">
                {series.map(({ name, dataKey, color, overlay }) => (
                    <span key={dataKey}><i style={{ background: color }} />{name}{overlay && ' (right)'}</span>
                ))}
                {gaps && <span>{series.some(item => item.bridge && !item.isolated)
                    ? 'Dotted bridges span a missing reading' : 'Gaps indicate missing readings'}</span>}
                {truncated && <span>Preview · Use View table for all results</span>}
            </div>
        </PlotSurface>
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
    panel, result, title, pivot, action, expand,
}: { expand?: () => void; panel?: CenterPanel; result: CenterSearchState; title: string; pivot?: Pivot; action?: CenterPanel['pivot'] }) {
    if (result.loading) {return <LoadingPlot />;}
    if (result.hint) {return <div className="cc-empty">{result.hint}</div>;}
    if (result.error || !result.rows.length) {
        return (
            <div className="cc-empty">
                {result.error ? <AlertTriangle aria-hidden="true" /> : <BarChart3 aria-hidden="true" />}
                <span>{result.error ?? 'No results in this time range'}</span>
            </div>
        );
    }
    if (!panel) {
        return <ResultTable rows={result.rows} title={title} action={action} pivot={pivot} />;
    }
    if (['linkgraph', 'sankey', 'map', 'punchcard'].includes(panel.kind)) {
        return <SpecialtyPlot expand={expand} panel={panel} rows={result.rows} />;
    }
    const chart = preview(panel, result.rows);
    return <Plot expand={expand} panel={chart.panel} rows={chart.rows} pivot={panel.kind === 'table' ? undefined : pivot} />;
}

export default React.memo(PanelResult);
