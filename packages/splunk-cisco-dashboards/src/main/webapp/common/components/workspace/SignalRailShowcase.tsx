import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { createStaticURL } from '@splunk/splunk-utils/url';
import { Dot, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ExternalLink } from '@/common/icons/SuiIcon';
import type { SignalRailKpi } from './SignalRailTicker';
import { formatSignalRailTime } from '@/common/lib/signalRailSeries';

export type SignalRailShowcaseVariant = 'prism-pulse' | 'signal-orbit' | 'event-horizon';
const imageURL = (name: string) => createStaticURL(`app/splunk-cisco-dashboards/images/signal-rail/${name}.png`);
const colors = { healthy: '#78e0c2', warning: '#ffbd55', critical: '#ff4869', unknown: '#bdc8d8' };
const statuses = { healthy: 'Healthy', warning: 'Warning', critical: 'Critical', unknown: 'Watching' };

const Showcase = styled.div`
    width: 100%; min-width: 0; color: #edf5ff;
    background-color: #060d17; border: 1px solid #3d556b; border-radius: 9px;
    background-position: center; background-size: 100% 100%;
    &[data-showcase="prism-pulse"] {
        display: flex;
        align-items: stretch;
        container-type: inline-size;
        background-size: 100% 200%;
        background-color: transparent;
        border: 0;
        border-radius: 0;
    }
    .showcase-scroll {
        overflow-x: auto;
        scrollbar-width: thin;
        padding: 6px 8px;
    }
    .showcase-grid {
        display: grid;
        width: 100%;
        gap: 0;
        align-items: stretch;
    }
    .showcase-grid[data-moving="true"] {
        display: flex;
        width: max-content;
    }
    .showcase-grid[data-moving="true"] > article {
        width: 190px;
        flex: 0 0 auto;
    }
    .showcase-grid[data-moving="true"] > article[data-featured="true"] { width: 230px; }
    article {
        min-width: 0;
        padding: 4px 8px;
        border-inline-end: 1px solid #334153;
    }
    article:last-child { border: 0; }
    .showcase-label-row {
        display: flex;
        align-items: start;
        gap: 4px;
        min-height: 32px;
    }
    .showcase-label {
        flex: 1;
        min-width: 0;
        font-size: var(--rail-label-size);
        line-height: 1.2;
        font-weight: 650;
        overflow-wrap: anywhere;
    }
    a {
        color: #c7deec;
        flex: 0 0 auto;
        padding: 2px;
        border-radius: 3px;
    }
    a:hover {
        color: #fff;
    }
    a:focus-visible {
        outline: 2px solid #7bddff;
        outline-offset: 3px;
    }
    .showcase-readout {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 6px;
    }
    .showcase-value {
        display: block;
        min-width: 0;
        font-size: var(--rail-value-size);
        font-weight: 750;
        line-height: 1.1;
        letter-spacing: -.03em;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
    }
    .showcase-value[data-loading="true"] { font-size: 16px; }
    [data-featured="true"] .showcase-value { font-size: calc(var(--rail-value-size) * 1.1); }
    [data-featured="true"] .showcase-value[data-loading="true"] { font-size: 16px; }
    [data-featured="true"] { box-shadow: inset 3px 0 0 var(--signal-color); }
    .showcase-status {
        display: inline-flex;
        flex: 0 0 auto;
        white-space: nowrap;
        color: var(--signal-color);
        border: 1px solid currentColor;
        border-radius: 12px;
        padding: 1px 5px;
        font-size: 10px;
        line-height: 1.4;
        font-weight: 750;
        letter-spacing: .02em;
        text-transform: uppercase;
    }
    .showcase-trend {
        height: 12px;
        width: 100%;
        min-width: 0;
    }
    &[data-showcase="prism-pulse"] .showcase-scroll {
        flex: 1;
        min-width: 0;
        padding: 4px 0 6px;
    }
    &[data-showcase="prism-pulse"] article {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 80px;
        padding: 4px;
        padding-inline: 1.49cqw .68cqw;
    }
    &[data-showcase="prism-pulse"] .showcase-label-row { min-height: clamp(28px, calc(30px + (100cqw - 1254px) * .018), 38px); }
    &[data-showcase="prism-pulse"] .showcase-label {
        font-size: clamp(12px, calc(var(--rail-label-size) + .5px + (100cqw - 1254px) * .006), 17px);
        line-height: 1.1;
        text-transform: capitalize;
        text-wrap: balance;
    }
    &[data-showcase="prism-pulse"] .showcase-readout {
        flex-direction: row;
        align-items: center;
        gap: 6px;
    }
    &[data-showcase="prism-pulse"] .showcase-value { font-size: clamp(24px, calc(var(--rail-value-size) + (100cqw - 1254px) * .02), 40px); }
    &[data-showcase="prism-pulse"] .showcase-value[data-loading="true"] { font-size: 16px; }
    &[data-showcase="prism-pulse"] .showcase-status {
        color: #f3f8ff;
        border: 1px solid var(--signal-color);
        border-radius: 12px;
        padding: 1px 6px;
        font-size: 10px;
        background: #16382c;
    }
    &[data-showcase="prism-pulse"] [data-status="warning"] .showcase-status { background: #493611; }
    &[data-showcase="prism-pulse"] [data-status="critical"] .showcase-status { background: #4d1c2d; }
    &[data-showcase="prism-pulse"] [data-status="unknown"] .showcase-status { background: #273343; }
    &[data-showcase="prism-pulse"] .showcase-trend {
        height: clamp(12px, calc(14px + (100cqw - 1254px) * .013), 20px);
        margin-top: auto;
    }
    &[data-showcase="prism-pulse"] [data-featured="true"] {
        position: relative;
        isolation: isolate;
        padding-inline: 2.65cqw 1.63cqw;
        box-shadow: none;
    }
    &[data-showcase="prism-pulse"] [data-featured="true"][data-status="critical"]::before {
        content: "";
        position: absolute;
        inset: -4px 0 -6px 0;
        z-index: -1;
        background-image: var(--featured-image);
        background-size: 100% 100%;
        background-repeat: no-repeat;
        pointer-events: none;
    }
    &[data-showcase="prism-pulse"] [data-featured="true"] .showcase-label-row { align-items: center; }
    &[data-showcase="prism-pulse"] article a {
        position: absolute;
        top: 4px;
        right: 4px;
        opacity: 0;
    }
    &[data-showcase="prism-pulse"] article:hover a, &[data-showcase="prism-pulse"] article:focus-within a { opacity: 1; }
    &[data-showcase="prism-pulse"] [data-featured="true"] .showcase-label { font-size: clamp(13px, calc(var(--rail-label-size) + 2px + (100cqw - 1254px) * .012), 19px); }
    &[data-showcase="prism-pulse"] [data-featured="true"] .showcase-value { font-size: clamp(28px, calc(var(--rail-value-size) * 1.2 + (100cqw - 1254px) * .03), 46px); }
    &[data-showcase="prism-pulse"] [data-featured="true"] .showcase-value[data-loading="true"] { font-size: 16px; }
    &[data-showcase="prism-pulse"] .showcase-grid[data-moving="true"] > article { width: 180px; }
    &[data-showcase="prism-pulse"] .showcase-grid[data-moving="true"] > article[data-featured="true"] { width: 254px; }
    .showcase-integrated-controls {
        display: flex;
        flex: 0 0 13%;
        min-width: 160px;
        align-items: center;
        justify-content: center;
        padding: 8px;
    }
    .showcase-no-trend {
        display: flex;
        align-items: center;
        height: 100%;
        font-size: 10px;
        line-height: 1;
        white-space: nowrap;
        color: #b6c5d4;
    }
    .showcase-orb {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        width: var(--rail-orbit-size);
        height: var(--rail-orbit-size);
        background-size: contain;
        background-position: center;
        background-repeat: no-repeat;
        padding: 5px;
    }
    .showcase-orbit-copy {
        flex: 1;
        min-width: 0;
    }
    &[data-showcase="signal-orbit"] article {
        display: flex;
        align-items: center;
        gap: 4px;
        padding-inline: 5px;
    }
    &[data-showcase="signal-orbit"] .showcase-label-row {
        min-height: 0;
        gap: 2px;
    }
    &[data-showcase="signal-orbit"] .showcase-value {
        font-size: min(calc(var(--rail-value-size) * .8), calc((var(--rail-orbit-size) - 10px) / var(--rail-value-chars) * 1.3));
        white-space: nowrap;
        text-align: center;
    }
    &[data-showcase="signal-orbit"] .showcase-value[data-loading="true"] { font-size: 11px; }
    &[data-showcase="signal-orbit"] .showcase-status { margin: 2px 0; }
    &[data-showcase="event-horizon"] .showcase-trend { filter: drop-shadow(0 0 2px var(--signal-color)); }
    &[data-showcase="event-horizon"] .showcase-no-trend { filter: none; }
    @media (forced-colors: active) { background-image: none !important; article::before { background-image: none !important; } color: CanvasText; .showcase-status { color: CanvasText; } }
`;

const TrendTooltip = styled.div<{ $themeAware: boolean }>`
    background: ${({ $themeAware }) => $themeAware ? variables.backgroundColorPopup : '#101c2a'};
    color: ${({ $themeAware }) => $themeAware ? variables.contentColorDefault : '#edf5ff'};
    border: 1px solid ${({ $themeAware }) => $themeAware ? variables.borderColor : '#637588'};
`;

function LatestSampleDot({ lastIndex, index, color, cx, cy }: {
    lastIndex: number; index?: number; color: string; cx?: number; cy?: number;
}) {
    if (index !== lastIndex) {return null;}
    return <Dot cx={cx} cy={cy} r={3} fill={color} style={{ filter: `drop-shadow(0 0 3px ${color})` }} />;
}

export function SignalRailTrend({ kpi, stroke, themeAware = false, compact = false, emphasizeLatest = false }: { kpi: SignalRailKpi; stroke?: string; themeAware?: boolean; compact?: boolean; emphasizeLatest?: boolean }) {
    const anchor = useRef<HTMLDivElement>(null);
    const points = kpi.series ?? [];
    return <div ref={anchor} className="showcase-trend" style={themeAware ? { height: '100%' } : undefined} aria-label={points.length > 1 ? `${kpi.label}: ${points.length} observed trend samples` : `${kpi.label}: trend unavailable`}>
        {points.length > 1 ? <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: compact ? 2 : 6, bottom: compact ? 1 : 4, left: 2, right: 2 }}>
                <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} hide />
                <YAxis domain={['auto', 'auto']} hide />
                <Tooltip content={({ active, payload, label }) => {
                    if (!active || !payload?.length || !anchor.current || typeof document === 'undefined') {
                        return null;
                    }
                    const rect = anchor.current.getBoundingClientRect();
                    return createPortal(<TrendTooltip $themeAware={themeAware} role="tooltip" style={{
                        position: 'fixed', zIndex: 100000, pointerEvents: 'none', width: 'min(240px, calc(100vw - 16px))',
                        left: Math.max(8, Math.min(rect.left, window.innerWidth - 256)), top: Math.max(8, rect.top - 84),
                        borderRadius: 5, padding: 8,
                        fontSize: 12, lineHeight: 1.4, overflowWrap: 'anywhere',
                    }}><div>{formatSignalRailTime(Number(label))}</div><div>{kpi.label}: <strong>{String(payload[0].value)}{kpi.unit ?? ''}</strong></div></TrendTooltip>, document.body);
                }} />
                <Line type="linear" dataKey="value" stroke={stroke ?? colors[kpi.status]} strokeWidth={2} dot={emphasizeLatest && <LatestSampleDot lastIndex={points.length - 1} color={stroke ?? colors[kpi.status]} />} activeDot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
        </ResponsiveContainer> : <span className="showcase-no-trend">{compact ? 'No trend' : 'Trend unavailable'}</span>}
    </div>;
}

const ShowcaseItem = ({ kpi, variant, featured, duplicate }: {
    kpi: SignalRailKpi; variant: SignalRailShowcaseVariant; featured: boolean; duplicate: boolean;
}) => {
    const value = <span className="showcase-value" data-loading={kpi.value === 'Loading'}>{kpi.value}{kpi.unit ?? ''}</span>;
    const trend = <SignalRailTrend kpi={kpi} compact stroke={variant === 'prism-pulse' && kpi.status === 'healthy' ? '#7de21b' : undefined} emphasizeLatest={variant === 'prism-pulse' && featured && kpi.status === 'critical'} />;
    const label = <div className="showcase-label-row">
            <span className="showcase-label">{kpi.label}</span>
            {kpi.canOpen !== false && kpi.href && <a href={kpi.href} target="_blank" rel="noopener noreferrer" tabIndex={duplicate ? -1 : 0} aria-label={`Open ${kpi.label} in Search`} title={`Open ${kpi.label} in Search`}><ExternalLink style={{ width: 13, height: 13 }} aria-hidden="true" /></a>}
        </div>;
    const status = <span className="showcase-status">{statuses[kpi.status]}</span>;
    return <article data-status={kpi.status} data-featured={featured} style={{ '--signal-color': colors[kpi.status], '--rail-value-chars': Math.max(1, `${kpi.value}${kpi.unit ?? ''}`.length), '--featured-image': featured && kpi.status === 'critical' ? `url("${imageURL('prism-critical-facet')}")` : undefined } as React.CSSProperties}>
        {variant === 'signal-orbit' ? <>
            <div className="showcase-orb" style={{ backgroundImage: `url("${imageURL('signal-orbit')}")` }}>{value}</div>
            <div className="showcase-orbit-copy">{label}{status}{trend}</div>
        </> : <>{label}<div className="showcase-readout">{value}{status}</div>{trend}</>}
    </article>;
};

export default function SignalRailShowcase({ kpis, variant, fontSize, density, rows, durationSeconds, paused, onOverflowChange, controls }: {
    kpis: SignalRailKpi[]; variant: SignalRailShowcaseVariant; fontSize: string;
    density: string; rows: number; durationSeconds: number; paused: boolean;
    onOverflowChange?: (overflow: boolean) => void;
    controls?: React.ReactNode;
}) {
    const scrollArea = useRef<HTMLDivElement>(null);
    const [hasOverflow, setHasOverflow] = useState(false);
    const ordered = useMemo(() => {
        if (variant !== 'prism-pulse') {
            return kpis;
        }
        const i = kpis.findIndex(k => k.status === 'critical');
        if (i <= 0) {
            return kpis;
        }
        return [kpis[i], ...kpis.slice(0, i), ...kpis.slice(i + 1)];
    }, [kpis, variant]);
    const groups = rows === 2 && ordered.length > 3
        ? [ordered.filter((_, i) => i % 2 === 0), ordered.filter((_, i) => i % 2 === 1)] : [ordered];
    let cardMin;
    if (variant === 'signal-orbit') {
        cardMin = 176;
    } else if (variant === 'prism-pulse') {
        cardMin = 148;
    } else if (density === 'compact') {
        cardMin = 154;
    } else {
        cardMin = 160;
    }
    const requiredWidth = Math.max(...groups.map((g, r) => variant === 'prism-pulse' && r === 0 && g.length === 6
        ? 254 + 4 * 148 + 136
        : g.length * cardMin + (variant === 'prism-pulse' && r === 0 ? 254 - cardMin : 0))) + (variant === 'prism-pulse' ? 0 : 18);
    useEffect(() => {
        const node = scrollArea.current;
        if (!node) {
            return undefined;
        }
        const measure = () => {
            const overflow = requiredWidth > node.clientWidth;
            setHasOverflow(overflow); onOverflowChange?.(overflow);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [requiredWidth, onOverflowChange]);
    const moving = durationSeconds > 0 && hasOverflow;
    let size;
    if (fontSize === 'large') {
        size = [14, 32, 64];
    } else if (fontSize === 'small') {
        size = [12, 24, 52];
    } else {
        size = [13, 28, 60];
    }
    const background = variant === 'signal-orbit' ? undefined : `url("${imageURL(variant)}")`;
    return <Showcase data-showcase={variant} style={{ backgroundImage: background, '--rail-label-size': `${size[0]}px`, '--rail-value-size': `${size[1]}px`, '--rail-orbit-size': `${size[2]}px` } as React.CSSProperties}>
        <div ref={scrollArea} className="showcase-scroll" tabIndex={0} role="region" aria-label="Signal cards; scroll horizontally for more signals">
            {groups.map((group, r) => {
                // Preserve the selected slim concept's six-column proportions; other counts use the general layout.
                const referenceRow = variant === 'prism-pulse' && r === 0 && group.length === 6;
                const columns = group.map((_, i) => {
                    if (referenceRow) {
                        return `minmax(${[254, 148, 148, 148, 148, 136][i]}px,${[304, 209, 189, 207, 207, 167][i]}fr)`;
                    } if (variant === 'prism-pulse' && r === 0 && i === 0) {
                        return 'minmax(254px,1.6fr)';
                    }
                        return `minmax(${cardMin}px,1fr)`;

                }).join(' ');
                const pass = (duplicate: boolean) => <div key={String(duplicate)} className="showcase-grid" data-moving={moving} aria-hidden={duplicate || undefined} style={{ gridTemplateColumns: columns }}>
                    {group.map((kpi, i) => <ShowcaseItem key={kpi.id} kpi={kpi} variant={variant} featured={variant === 'prism-pulse' && i === 0 && r === 0} duplicate={duplicate} />)}
                </div>;
                return <div key={group[0]?.id ?? "empty"} className={moving ? 'scd-signal-rail-marquee-track flex' : ''} data-paused={paused} style={{ animationDuration: `${durationSeconds}s` }}>
                    {pass(false)}{moving && pass(true)}
                </div>;
            })}
        </div>
        {controls && variant === 'prism-pulse' && <div className="showcase-integrated-controls">{controls}</div>}
    </Showcase>;
}
