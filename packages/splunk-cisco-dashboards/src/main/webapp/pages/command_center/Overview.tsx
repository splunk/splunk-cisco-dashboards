import React from 'react';
import SpotLight from '@splunk/react-ui/SpotLight';
import { TransparencyToggleProvider } from '@splunk/react-ui/TransparencyToggle';
import Dropdown from '@splunk/react-ui/Dropdown';
import Menu from '@splunk/react-ui/Menu';
import Button from '@splunk/react-ui/Button';
import Clickable from '@splunk/react-ui/Clickable';
import Heading from '@splunk/react-ui/Heading';
import Badge from '@splunk/react-ui/Badge';
import ZtaPlot, { type Views } from './ZtaPlot';
import { metricDefinition, metricBands } from '@/common/lib/metricSeverity';
import { panelUnit, headline } from './presentation';
import { deriveThresholdLines } from '@/common/hooks/useMetric';
import { DiagnoseIcon, buildOverviewInfoSections } from '@/common/components/workspace/DiagnosticInfo';
import { OneCdGlassCard } from '@/common/components/workspace/OneCdPrimitives';
import AskAiIcon from '@/common/components/AskAiIcon';
import { InfoTooltip } from '@/common/components/workspace/InfoTooltip';
import { ArrowRight, ExternalLink, Maximize2, MoreVertical } from '@/common/icons/SuiIcon';
import { splunkSearchAppUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { Pivot } from './ResultTable';
import type { CenterSearchState } from './search';
import AnimatedMetric from './AnimatedMetric';
import ZtaOverview, { type ZtaOptions } from './ZtaOverview';
import PanelResult from './PanelResult';

const badges = { Healthy: 'severityNormal', Warning: 'severityNotice', Critical: 'severityAlert' } as const;

interface OverviewProps {
    zta?: ZtaOptions & { views: Views };
    panels: CenterPanel[];
    results: Record<string, CenterSearchState>;
    range: SplunkSearchTimeRange;
    pivot: Pivot;
    inspect: (panel: CenterPanel, openerId: string, detail?: string) => void;
    ask?: (panel: CenterPanel, trigger: HTMLElement) => void;
}

function MetricReading({ panel, reading, loading }: {
    panel: CenterPanel;
    reading: ReturnType<typeof headline>;
    loading: boolean;
}) {
    const { status } = reading;
    return (
        <span className={loading ? "cc-kpi-pending" : "cc-reading"} aria-hidden="true">
            <AnimatedMetric panel={panel} reading={reading} loading={loading} />
            {!loading && status && <Badge type={badges[status]} label={status} />}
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
                    const reading = headline(panel, result.rows, result.record?.vizOptions);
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

export default function Overview({ panels, results, range, ask, inspect, pivot, zta }: OverviewProps) {
    const visible = panels.filter(panel => !panel.summaryOnly);
    const renderInfo = (panel: CenterPanel) => {
        const result = results[panel.id];
        const definition = metricDefinition(result.record?.vizOptions, panel.metric);
        const thresholds = metricBands(definition?.thresholds);
        const bands = panel.studioBands;
        const bandNote = bands && [
            panel.id === 'q5_at_risk_count' ? 'Based on saturated AP count.' : '',
            `${bands.labels[0] ?? 'Unscored'  } below ${  bands.bounds[0]  }.`,
            `${bands.labels[1]  } from ${  bands.bounds[0]  } to below ${  bands.bounds[1]  }.`,
            `${bands.labels[2]  } at ${  bands.bounds[1]  } or above.`,
        ].filter(Boolean).join(' ');
        const description = panel.description || result.record?.description?.replace(/<[^>]*>/g, '').trim() ||
            `Review ${panel.title} for the selected time range. Open View results for the search and its returned fields.`;
        return <InfoTooltip title={panel.title} description={description}
            detailSections={result.record ? buildOverviewInfoSections(result.record) : undefined}
            thresholdLines={deriveThresholdLines(thresholds, panelUnit(panel))}
            thresholdNote={bandNote ?? (typeof definition?.thresholdNote === 'string' ? definition.thresholdNote : undefined)}
            iconAriaLabel={`What does ${panel.title} measure?`} />;
    };
    const renderPanel = (panel: CenterPanel) => {
        const result = zta?.views.get(panel) === 'By device' && zta.views.device ? zta.views.device : results[panel.id];
        const resultsId = zta ? `cc-actions-${panel.id}` : `cc-link-${panel.id}`;
        const interactive = panel.kind !== 'table' && panel.pivot?.[1] === 'readinessSite';
        const expand = () => inspect(panel, `cc-card-${panel.id}`);
        return (
            <article id={`cc-card-${panel.id}`} key={panel.id} tabIndex={-1}
                className="cc-panel" aria-labelledby={`cc-heading-${panel.id}`}>
                <header>
                    <div className="cc-panel-title">
                        <Heading level={2} variant="title4" id={`cc-heading-${panel.id}`}>{panel.title}</Heading>
                        {renderInfo(panel)}
                    </div>
                    <div className="cc-tools">
                        {!zta && panel.drilldownIds.length > 0 && (
                            <Button aria-haspopup="dialog" hideLabel appearance="subtle" id={`cc-drill-${panel.id}`}
                                label={`Diagnose ${panel.title} · Open ${panel.drilldownIds.length} diagnostic ${panel.drilldownIds.length === 1 ? 'search' : 'searches'} over the page time range`}
                                icon={<DiagnoseIcon />}
                                onClick={event => inspect(panel, event.currentTarget.id, panel.drilldownIds[0])} />
                        )}
                        {!zta && <Button aria-haspopup="dialog" id={resultsId} appearance="subtle" hideLabel
                            label={`View results for ${panel.title}`} icon={<Maximize2 size={16} aria-hidden="true" />}
                            onClick={() => inspect(panel, resultsId)} />}
                        {ask && result.spl && (
                            <Button label={`Ask AI about ${panel.title}`} hideLabel appearance="subtle"
                                icon={<AskAiIcon size={16} />} onClick={event => ask(panel, event.currentTarget)} />
                        )}
                        {zta && <Dropdown focusToggleReasons={['escapeKey', 'tabKey', 'toggleClick']}
                            toggle={<Button appearance="subtle" id={resultsId} hideLabel
                                label={`Actions for ${panel.title}`} icon={<MoreVertical aria-hidden="true" />} />}>
                            <Menu>
                                <Menu.Item onClick={() => inspect(panel, resultsId)}>View results</Menu.Item>
                                {panel.drilldownIds.length > 0 && <Menu.Item
                                    onClick={() => inspect(panel, resultsId, panel.drilldownIds[0])}>
                                    Diagnose
                                </Menu.Item>}
                                {result.spl && <Menu.Item to={splunkSearchAppUrl(result.spl, range, result.app)}
                                    openInNewContext rel="noopener noreferrer">
                                    Open in Search
                                </Menu.Item>}
                            </Menu>
                        </Dropdown>}
                        {!zta && result.spl && (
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
                {zta && !interactive ? <ZtaPlot panel={panel} result={result} views={zta.views} pivot={pivot} expand={expand} />
                    : <PanelResult expand={interactive ? undefined : expand} title={panel.title} panel={panel} result={result} pivot={pivot} />}
            </article>
        );
    };
    if (zta) {
        return <ZtaOverview {...zta} panels={panels} results={results} range={range}
            inspect={inspect} renderInfo={item => <>
                {renderInfo(item)}
                {ask && results[item.id].spl && <Button label={`Ask AI about KPI ${item.title}`} hideLabel
                    appearance="subtle" icon={<AskAiIcon size={16} />} onClick={event => ask(item, event.currentTarget)} />}
            </>} renderPanel={renderPanel} />;
    }
    return <>
        <Summary panels={panels} results={results} inspect={inspect} />
        <div className="cc-panels">{visible.map(panel => renderPanel(panel))}</div>
    </>;
}
