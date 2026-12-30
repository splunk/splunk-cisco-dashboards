import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';

// Keep Splunk's hour/day snapping. Never guess a comparison for custom expressions.
export function priorWindow({ earliest, latest }: SplunkSearchTimeRange) {
    const match = /^-(\d+)([mhdw])(@\2)?$/.exec(earliest);
    if (latest === 'now' && match && Number(match[1]) > 0) {
        return { earliest: '-' + Number(match[1]) * 2 + match[2] + (match[3] ?? ''), latest: earliest };
    }
    const start = Number(earliest);
    const end = Number(latest);
    if (start > 0 && end > start && Number.isFinite(end) && 2 * start >= end) {
        return { earliest: String(2 * start - end), latest: earliest };
    }
    return undefined;
}

export function sparkPoints(values: (number | null)[]) {
    const points = values.filter((n): n is number => n !== null && Number.isFinite(n));
    if (points.length < 2) {return [];}
    const low = Math.min(...points);
    const span = Math.max(...points) - low;

    return values.map((value, i) => {
        if (value === null || !Number.isFinite(value)) {return null;}
        const x = 100 * i / (values.length - 1);
        const y = span ? 35 - 30 * (value - low) / span : 20;
        return { x, y, value };
    });
}

export function sparkPath(values: (number | null)[]) {
    const points = sparkPoints(values);
    return points.map((point, i) => point
        ? (points[i - 1] ? 'L' : 'M') + point.x.toFixed(2) + ' ' + point.y.toFixed(2)
        : '').join('');
}

export function nearestReading(points: ReturnType<typeof sparkPoints>, x: number) {
    let best = -1;
    let distance = Infinity;
    points.forEach((point, index) => {
        if (point && Math.abs(point.x - x) < distance) {
            distance = Math.abs(point.x - x);
            best = index;
        }
    });
    return best;
}

export function priorOffset(range: SplunkSearchTimeRange) {
    const prior = priorWindow(range);
    if (!prior) {return undefined;}
    const relative = /^-(\d+)([mhdw])/.exec(range.earliest);
    if (!relative) {return Number(prior.latest) - Number(prior.earliest);}
    const units: Record<string, number> = { m: 60, h: 3600, d: 86400, w: 604800 };
    return Number(relative[1]) * units[relative[2]];
}

/** Keep every destination reachable, including a deep link into overflow. */
export function sectionChoices<T extends { id: string }>(items: T[], active: T, limit: number) {
    const shown = items.slice(0, limit);
    if (!shown.some(item => item.id === active.id)) {shown[limit - 1] = active;}
    return { shown, more: items.filter(item => !shown.some(s => s.id === item.id)) };
}

export function readingNote(result: { loading: boolean; error: string | null; rowLimitReached: boolean },
    value: { label: string; insufficient?: boolean }) {
    if (result.loading) {return 'Loading…';}
    if (result.error) {return 'Search unavailable';}
    if (result.rowLimitReached) {return 'Result limit reached';}
    if (value.label === '—') {return 'No reading';}
    return value.insufficient ? 'Insufficient data to score' : '';
}
