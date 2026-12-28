import React, { useLayoutEffect, useRef, useState } from 'react';
import SpotLight from '@splunk/react-ui/SpotLight';
import { TransparencyToggleProvider } from '@splunk/react-ui/TransparencyToggle';
import Button from '@splunk/react-ui/Button';
import Clickable from '@splunk/react-ui/Clickable';
import Heading from '@splunk/react-ui/Heading';
import Badge from '@splunk/react-ui/Badge';
import { panelThresholds, panelUnit, countUpDuration, countUpValue, formatFrame, headline } from './presentation';
import { deriveThresholdLines } from '@/common/hooks/useMetric';
import { DiagnoseIcon, buildOverviewInfoSections } from '@/common/components/workspace/DiagnosticInfo';
import { OneCdGlassCard } from '@/common/components/workspace/OneCdPrimitives';
import AskAiIcon from '@/common/components/AskAiIcon';
import { InfoTooltip } from '@/common/components/workspace/InfoTooltip';
import { ArrowRight, ExternalLink, Maximize2 } from '@/common/icons/SuiIcon';
import { splunkSearchAppUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { Pivot } from './ResultTable';
import type { CenterSearchState } from './search';
import PanelResult from './PanelResult';

const badges = { Healthy: 'severityNormal', Warning: 'severityNotice', Critical: 'severityAlert' } as const;

interface OverviewProps {
    panels: CenterPanel[];
    results: Record<string, CenterSearchState>;
    range: SplunkSearchTimeRange;
    pivot: Pivot;
    inspect: (panel: CenterPanel, openerId: string, detail?: string) => void;
    ask?: (panel: CenterPanel, trigger: HTMLElement) => void;
}

// Stay mounted through loading so each metric can resume from its last visible frame.
function MetricReading({ panel, reading, loading }: {
    panel: CenterPanel;
    reading: ReturnType<typeof headline>;
    loading: boolean;
}) {
    const { target, label, exact, status } = reading;
    const previous = useRef(0);
    const [shown, setShown] = useState(0);
    useLayoutEffect(() => {
        if (loading) {return undefined;}
        if (target === null || Math.abs(target) > Number.MAX_SAFE_INTEGER) {
            previous.current = 0;
            setShown(0);
            return undefined;
        }
        const from = previous.current;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const draw = (value: number) => {
            previous.current = value;
            setShown(value);
        };
        if (from === target || motion.matches || document.hidden) {
            draw(target);
            return undefined;
        }
        const start = performance.now();
        let frame: number;
        function stop() {
            cancelAnimationFrame(frame);
            document.removeEventListener('visibilitychange', finish);
            motion.removeEventListener('change', finish);
        }
        const finish = () => {
            stop();
            draw(target);
        };
        const tick = (now: number) => {
            const elapsed = now - start;
            if (elapsed >= countUpDuration) {finish(); return;}
            draw(countUpValue(from, target, elapsed));
            frame = requestAnimationFrame(tick);
        };
        document.addEventListener('visibilitychange', finish);
        motion.addEventListener('change', finish);
        frame = requestAnimationFrame(tick);
        return stop;
    }, [target, loading]);

    if (loading) {return <span className="cc-kpi-pending" />;}
    const moving = target !== null && Math.abs(target) <= Number.MAX_SAFE_INTEGER && shown !== target;
    return (
        <span className="cc-reading" aria-hidden="true">
            <strong title={exact}>{moving ? formatFrame(panel, shown, target) : label}</strong>
            {status && <Badge type={badges[status]} label={status} />}
        </span>
    );
}

function Summary({ panels, results, inspect }: Pick<OverviewProps, 'panels' | 'results' | 'inspect'>) {
    const metrics = panels.filter(panel => panel.metric);
    if (!metrics.length) {return null;}
    return (
        <TransparencyToggleProvider enabled>
            <div className="cc-glass" role="group" aria-label="Key metrics" data-count={metrics.length}>
                <div className="cc-spotlight" aria-hidden="true">
                    <SpotLight variant="page-top" intensity="low" scale={0.5} />
                </div>
                {metrics.map(panel => {
                    const result = results[panel.id];
                    const reading = headline(panel, result.rows);
                    const { label, status, exact, unit } = reading;
                    let note = unit;
                    if (result.error) {note = 'Search unavailable';}
                    else if (!result.rows.length) {note = 'No results';}
                    else if (label === '—') {note = 'No current reading';}
                    const outcome = label === '—' ? note : exact;
                    return (
                        <OneCdGlassCard key={panel.id} className="cc-metric-card">
                            <Clickable aria-haspopup="dialog" className="cc-kpi" id={`cc-kpi-${panel.id}`}
                                onClick={event => inspect(panel, event.currentTarget.id)}
                                aria-label={`${panel.title}, ${result.loading ? 'Loading' : outcome} ${status ?? ''}. View results`}
                                data-tone={status}>
                                <span className="cc-kpi-title">{panel.title}</span>
                                <MetricReading panel={panel} reading={reading} loading={result.loading} />
                                <span className="cc-unit">{!result.loading && note}</span>
                                <ArrowRight className="cc-kpi-arrow" aria-hidden="true" size={14} />
                            </Clickable>
                        </OneCdGlassCard>
                    );
                })}
            </div>
        </TransparencyToggleProvider>
    );
}

export default function Overview({ panels, results, range, ask, inspect, pivot }: OverviewProps) {
    return <>
        <Summary panels={panels} results={results} inspect={inspect} />
        <div className="cc-panels">
            {panels.filter(panel => !panel.summaryOnly).map(panel => {
                const result = results[panel.id];
                const resultsId = `cc-link-${panel.id}`;
                const interactive = panel.kind === 'map' || panel.kind === 'table' || panel.pivot?.[1] === 'readinessSite';
                const expand = () => inspect(panel, `cc-card-${panel.id}`);
                const rule = panelThresholds(panel);
                const thresholds = rule && (rule.direction === 'higher-is-better'
                    ? { direction: 'higher_is_better' as const, warning: rule.healthyMin, critical: rule.warningMin }
                    : { direction: 'lower_is_better' as const, warning: rule.healthyMax, critical: rule.warningMax });
                const overview = result.record?.vizOptions?.overview;
                const definition = (Array.isArray(overview) ? overview : [overview]).find(item =>
                    item && panel.metric && item.valueField === panel.metric);
                return (
                    <article id={`cc-card-${panel.id}`} key={panel.id} tabIndex={-1}
                        className="cc-panel" aria-labelledby={`cc-heading-${panel.id}`}>
                        <header>
                            <div className="cc-panel-title">
                                <Heading level={2} variant="title4" id={`cc-heading-${panel.id}`}>{panel.title}</Heading>
                                {panel.description && <InfoTooltip title={panel.title} description={panel.description}
                                    detailSections={result.record ? buildOverviewInfoSections(result.record) : undefined}
                                    thresholdLines={deriveThresholdLines(thresholds, panelUnit(panel))}
                                    thresholdNote={rule && typeof definition?.thresholdNote === 'string' ? definition.thresholdNote : undefined}
                                    iconAriaLabel={`What does ${panel.title} measure?`} />}
                            </div>
                            <div className="cc-tools">
                                {panel.drilldownIds.length > 0 && (
                                    <Button aria-haspopup="dialog" hideLabel appearance="subtle" id={`cc-drill-${panel.id}`}
                                        label={`Diagnose ${panel.title} · Open ${panel.drilldownIds.length} diagnostic ${panel.drilldownIds.length === 1 ? 'search' : 'searches'} over the page time range`}
                                        icon={<DiagnoseIcon />}
                                        onClick={event => inspect(panel, event.currentTarget.id, panel.drilldownIds[0])} />
                                )}
                                <Button aria-haspopup="dialog" id={resultsId} appearance="subtle" hideLabel
                                    label={`View results for ${panel.title}`} icon={<Maximize2 size={16} aria-hidden="true" />}
                                    onClick={() => inspect(panel, resultsId)} />
                                {ask && result.spl && (
                                    <Button label={`Ask AI about ${panel.title}`} hideLabel appearance="subtle"
                                        icon={<AskAiIcon size={16} />} onClick={event => ask(panel, event.currentTarget)} />
                                )}
                                {result.spl && (
                                    <Button appearance="subtle" label={`Open ${panel.title} in Search (opens in new window)`} hideLabel
                                        to={splunkSearchAppUrl(result.spl, range, result.app)}
                                        target="_blank" rel="noopener noreferrer" icon={<ExternalLink aria-hidden="true" />} />
                                )}
                            </div>
                        </header>
                        {panel.spl?.includes('$site_tok$') && <span className="cc-scope-note">
                            {panel.spl.includes('$client_type_tok$') ? 'Site and client type filters' : 'Site filter'}
                        </span>}
                        {result.rowLimitReached && <small>First 1,000 results</small>}
                        <PanelResult expand={interactive ? undefined : expand} title={panel.title} panel={panel} result={result} pivot={pivot} />
                    </article>
                );
            })}
        </div>
    </>;
}
