import type { MetricStatus, MetricThresholds } from '../hooks/useMetric';

type Row = Record<string, unknown>;

export function metricDefinition(options?: Row, field?: string): Row | undefined {
    if (!options || !field) {return undefined;}
    const entries = Array.isArray(options.overview) ? options.overview : [options.overview];
    return entries.find(entry => entry?.valueField === field) ??
        (options.valueField === field ? options : undefined);
}

export function metricBands(raw: unknown): MetricThresholds | undefined {
    const rule = raw as MetricThresholds | undefined;
    if (!rule || rule.enabled === false ||
        !['higher_is_better', 'lower_is_better'].includes(rule.direction) ||
        (rule.warning === undefined && rule.critical === undefined) ||
        [rule.warning, rule.critical].some(n => n !== undefined && !Number.isFinite(n))) {
        return undefined;
    }
    if (rule.warning !== undefined && rule.critical !== undefined &&
        (rule.direction === 'higher_is_better' ? rule.warning < rule.critical : rule.warning > rule.critical)) {
        return undefined;
    }
    return rule;
}

export function computeStatus(value: number, thresholds?: MetricThresholds, row?: Row): MetricStatus {
    const rule = metricBands(thresholds);
    if (!rule || !Number.isFinite(value)) {return 'unknown';}
    const { warning, critical, direction, minimumSamples, sampleField } = rule;
    if (minimumSamples !== undefined) {
        const count = Number(sampleField && row?.[sampleField]);
        if (!Number.isFinite(minimumSamples) || !Number.isFinite(count) || count < minimumSamples) {
            return 'unknown';
        }
    }
    const outside = (limit?: number) => limit !== undefined &&
        (direction === 'higher_is_better' ? value < limit : value > limit);
    if (outside(critical)) {return 'critical';}
    return outside(warning) ? 'warning' : 'healthy';
}
