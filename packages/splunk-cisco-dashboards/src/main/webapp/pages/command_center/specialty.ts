import type { CenterRow } from './search';

function number(value: unknown) {
    if (typeof value === 'string' && value.trim()) {return Number(value);}
    return typeof value === 'number' ? value : NaN;
}

export function campuses(rows: CenterRow[]) {
    const sites = new Map<string, { position: [number, number]; labels: string[] }>();
    for (const row of rows) {
        const lat = number(row.lat);
        const lon = number(row.lon);
        const count = number(row.visitors);
        if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && Number.isFinite(count) && count >= 0)) {continue;}
        const key = [lat, lon].join(',');
        const site = sites.get(key) ?? { position: [lat, lon] as [number, number], labels: [] as string[] };
        site.labels.push([row.city, row.building, `${count.toLocaleString()} visitors`].filter(Boolean).join(' · '));
        sites.set(key, site);
    }
    return Array.from(sites.values());
}

export const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function occupancy(rows: CenterRow[]) {
    return rows.flatMap(row => {
        const day = days.indexOf(String(row.dow));
        const hour = number(row.hour);
        const percent = number(row.occupancies);
        if (day < 0 || !Number.isInteger(hour) || hour < 0 || hour > 23 || !(percent >= 0 && percent <= 100)) {return [];}
        return [{ day, hour, percent }];
    });
}

// Keep the two sides distinct even when visitors travel both ways between campuses.
export function flowLayout(rows: CenterRow[], roles: boolean) {
    const edges = rows.flatMap(row => {
        const role = typeof row.Role === 'string' && row.Role.match(/^(.+) \((\d+)\)$/);
        const from = roles ? row.Site : row.source;
        const to = roles ? role && role[1] : row.target;
        const count = number(roles ? role && role[2] : row.value);
        if (typeof from !== 'string' || !from || typeof to !== 'string' || !to || !Number.isFinite(count) || count <= 0) {return [];}
        return [{ from, to, count }];
    }).sort((a, b) => b.count - a.count).slice(0, 20);
    const side = (field: 'from' | 'to') => {
        const totals = new Map<string, number>();
        for (const edge of edges) {
            totals.set(edge[field], (totals.get(edge[field]) ?? 0) + edge.count);
        }
        return totals;
    };
    const left = side('from');
    const right = side('to');
    const size = Math.max(left.size, right.size);
    const height = Math.max(190, size * 30);
    const total = edges.reduce((sum, edge) => sum + edge.count, 0);
    const scale = Math.min(height - size * 18, 42 * size) / (total || 1);
    function place(totals: Map<string, number>) {
        let offset = (height - size * 18 - total * scale) / 2;
        return new Map(Array.from(totals, ([name, count]) => {
            const top = offset + size * 9 / totals.size;
            const depth = count * scale;
            offset += depth + size * 18 / totals.size;
            return [name, { top, depth, cursor: top }];
        }));
    }
    const starts = place(left);
    const ends = place(right);
    const links = edges.map(edge => {
        const a = starts.get(edge.from)!;
        const b = ends.get(edge.to)!;
        const depth = edge.count * scale;
        const y1 = a.cursor + depth / 2;
        const y2 = b.cursor + depth / 2;
        a.cursor += depth;
        b.cursor += depth;
        return { ...edge, depth, y1, y2 };
    });
    return { starts, ends, height, links, total };
}
