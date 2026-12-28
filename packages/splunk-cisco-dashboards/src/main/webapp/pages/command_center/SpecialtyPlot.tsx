import React, { useEffect } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { defaultMapTileStyleId, MAP_TILE_STYLE_PRESETS } from '@/common/maps/mapTileStyles';
import { useAppThemeControls } from '@/common/theme/AppThemeProvider';
import PlotSurface from './PlotSurface';
import type { CenterPanel } from './catalog';
import type { CenterRow } from './search';

import { campuses, days, flowLayout, occupancy } from './specialty';

function FitSites({ points }: { points: [number, number][] }) {
    const map = useMap();
    useEffect(() => {
        const observer = new ResizeObserver(() => {
            map.invalidateSize({ pan: false });
            map.fitBounds(points, { padding: [32, 32], maxZoom: 10, animate: false });
        });
        observer.observe(map.getContainer());
        return () => observer.disconnect();
    }, [map, points]);
    return null;
}

function CampusMap({ sites }: { sites: ReturnType<typeof campuses> }) {
    const { colorScheme } = useAppThemeControls();
    const dark = colorScheme === 'dark';
    const tiles = MAP_TILE_STYLE_PRESETS.find(item => item.id === defaultMapTileStyleId(dark))!;
    const points = React.useMemo(() => sites.map(site => site.position), [sites]);
    return <MapContainer className="cc-campus-map" center={points[0]} zoom={3} zoomControl={false}
        dragging={false} keyboard={false} doubleClickZoom={false} touchZoom={false} boxZoom={false} scrollWheelZoom={false}>
        <TileLayer key={tiles.id} attribution={tiles.attribution} url={dark ? tiles.darkUrl : tiles.lightUrl} />
        <FitSites points={points} />
        {sites.map(site => <CircleMarker key={site.position.join()} center={site.position} radius={8}
            pathOptions={{ color: 'var(--cc-accent)', fillOpacity: 0.75 }}>
            <Tooltip>{site.labels.join(' · ')}</Tooltip>
        </CircleMarker>)}
    </MapContainer>;
}

export default function SpecialtyPlot({ panel, rows, expand }: { expand?: () => void; panel: CenterPanel; rows: CenterRow[] }) {
    const label = `${panel.title}. Use View table in Panel results for all values.`;
    const unavailable = <PlotSurface expand={expand} title={panel.title}>
        <span className="cc-empty">No plottable observations. See the rows in Panel results.</span>
    </PlotSurface>;
    if (panel.kind === 'map') {
        const sites = campuses(rows);
        if (!sites.length) {return unavailable;}
        return <PlotSurface expand={expand} title={panel.title}>
            <CampusMap sites={sites} />
            <div className="cc-legend"><span>{sites.map(site => site.labels.join(' · ')).join(' · ')}</span></div>
        </PlotSurface>;
    }
    if (panel.kind === 'punchcard') {
        const cells = occupancy(rows);
        if (!cells.length) {return unavailable;}
        return <PlotSurface expand={expand} title={panel.title}>
            <svg viewBox="0 0 528 190" className="cc-special" role="img" aria-label={label}>
                {days.map((day, i) => <text key={day} x={4} y={18 + i * 23}>{day.slice(0, 3)}</text>)}
                {Array.from({ length: 12 }, (_, i) => <text key={i} x={56 + i * 40} y={181} textAnchor="middle">
                    {String(i * 2).padStart(2, '0')}
                </text>)}
                {cells.map(({ day, hour, percent }) => <rect key={`${day}-${hour}`} x={47 + hour * 20}
                    y={3 + day * 23} width={18} height={20} rx={2} fillOpacity={percent / 100} stroke="var(--cc-accent)"
                    fill={percent ? 'var(--cc-accent)' : 'none'}>
                    <title>{days[day]} {hour}:00 · {percent}%</title>
                </rect>)}
            </svg>
            <div className="cc-legend">Stronger fill indicates higher occupancy. Outlines show 0%. Blanks have no samples.</div>
        </PlotSurface>;
    }
    const roles = panel.kind === 'linkgraph';
    const { starts, ends, links, height, total } = flowLayout(rows, roles);
    if (!links.length) {return unavailable;}
    return <PlotSurface expand={expand} title={panel.title}>
        <svg viewBox={`0 0 530 ${height}`} className="cc-special" role="img" aria-label={label}>
            {links.map(({ from, to, depth, count, y1, y2 }) =>
                <path key={JSON.stringify([from, to])} d={`M155 ${y1} C255 ${y1} 275 ${y2} 375 ${y2}`} fill="none"
                    stroke="var(--cc-accent)" strokeWidth={Math.max(1, depth)} strokeOpacity={0.82}>
                    <title>{from} → {to} · {count}</title>
                </path>)}
            {[starts, ends].map((side, i) => Array.from(side, ([name, { top, depth }]) =>
                <g key={name}>
                    <rect x={i ? 375 : 148} width={7} y={top} height={Math.max(1, depth)} fill="var(--cc-accent)" />
                    <text x={i ? 389 : 141} y={top + depth / 2 + 5} textAnchor={i ? 'start' : 'end'}>
                        <title>{name}</title>{name.length > 14 ? `${name.slice(0, 13)}…` : name}
                    </text>
                </g>))}
        </svg>
        <div className="cc-legend">{roles ? 'Site → role' : 'From → to'} · {total.toLocaleString()}
            {roles ? ' devices shown' : ' transitions shown'}
            {rows.length > links.length && ' · Largest valid links shown'}</div>
    </PlotSurface>;
}
