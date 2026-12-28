const COMPACT_SUFFIXES = [
    { value: 1_000_000_000_000, suffix: 'T' },
    { value: 1_000_000_000, suffix: 'B' },
    { value: 1_000_000, suffix: 'M' },
    { value: 1_000, suffix: 'K' },
] as const;

const BYTE_UNITS = [
    { value: 1_000_000_000_000, suffix: 'TB' },
    { value: 1_000_000_000, suffix: 'GB' },
    { value: 1_000_000, suffix: 'MB' },
    { value: 1_000, suffix: 'KB' },
] as const;

const NON_COMPACT_UNITS = new Set(['%', 'ms', 'Mbps', 's', 'min', '×', '/100', '°C', '°F', 'W']);

// Resolve measurements from the output field, never from titles or descriptions.
// In particular, a "failure rate" panel can plot counts of successes and failures.
const fieldUnits = new Map<string, string>([
    ['AdoptionRate', '%'], ['WindowAdoptionRate', '%'], ['WindowAttainability', '%'],
    ['WindowRetainability', '%'], ['Attainability', '%'], ['Retainability', '%'],
    ['WindowPeakPortUtilization', '%'], ['peak_port_utilization', '%'],
    ['WindowRiskMultiplier', '×'], ['D_risk', '×'], ['WindowQuality', '/100'],
    ['SNAS', '/100'], ['WindowBytesOut', 'B'], ['Bytes Out', 'B'], ['WindowBytes', 'B'],
    ['Bytes', 'B'], ['DataAgeMinutes', 'min'], ['age_minutes', 'min'],
]);

export function metricUnit(field?: string, configured?: string): string {
    const unit = configured?.trim();
    if (unit) {
        if (unit === 'x') {return '×';}
        if (unit === '/ 100') {return '/100';}
        return unit;
    }
    if (!field) {return '';}
    if (/(?:%|Pct|_pct)(?:_trend)?$/.test(field) || field === 'pct') {return '%';}
    if (/(?:Ms|_ms| ms)(?:_trend)?$/.test(field)) {return 'ms';}
    return fieldUnits.get(field) ?? '';
}

export const toFiniteMetricNumber = (value: string | number): number | null => {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
};

const formatScaled = (value: number, divisor: number): string => {
    const scaled = value / divisor;
    const decimals = Math.abs(scaled) >= 10 ? 0 : 1;
    return scaled.toFixed(decimals).replace(/\.0$/, '');
};

export const formatPlainMetricNumber = (value: number): string =>
    Number.isInteger(value)
        ? value.toLocaleString()
        : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export const formatCompactMetricNumber = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '--';
    }
    const abs = Math.abs(value);
    for (const entry of COMPACT_SUFFIXES) {
        if (abs >= entry.value) {
            return `${formatScaled(value, entry.value)}${entry.suffix}`;
        }
    }
    return formatPlainMetricNumber(value);
};

export const formatByteMetricNumber = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '--';
    }
    const abs = Math.abs(value);
    for (const entry of BYTE_UNITS) {
        if (abs >= entry.value) {
            return `${formatScaled(value, entry.value)} ${entry.suffix}`;
        }
    }
    return `${formatPlainMetricNumber(value)} B`;
};

/** Format a complete metric value, including its configured unit. */
export const formatMetricNumber = (value: number, unit = ''): string => {
    if (!Number.isFinite(value)) {
        return '--';
    }
    if (unit === 'B') {
        return formatByteMetricNumber(value);
    }
    if (NON_COMPACT_UNITS.has(unit)) {
        return `${formatPlainMetricNumber(value)}${unit}`;
    }
    return `${formatCompactMetricNumber(value)}${unit}`;
};

/** Display rounding only; preserve nonnumeric labels and the original search values. */
export const formatMetricDisplayValue = (value: string | number, unit = '', abbreviate = true): string => {
    const numeric = toFiniteMetricNumber(value);
    if (numeric === null) {
        return String(value);
    }
    return abbreviate
        ? formatMetricNumber(numeric, unit)
        : `${formatPlainMetricNumber(numeric)}${unit}`;
};
