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

export function sparkPath(values: (number | null)[]) {
    const points = values.filter((n): n is number => n !== null && Number.isFinite(n));
    if (points.length < 2) {return '';}
    const low = Math.min(...points);
    const span = Math.max(...points) - low;
    let pen = 'M';
    return values.map((value, i) => {
        if (value === null || !Number.isFinite(value)) {pen = 'M'; return '';}
        const x = (100 * i / (values.length - 1)).toFixed(2);
        const y = span ? 35 - 30 * (value - low) / span : 20;
        const segment = pen + x + ' ' + y.toFixed(2);
        pen = 'L';
        return segment;
    }).join('');
}
