import React from 'react';
import Button from '@splunk/react-ui/Button';
import Clickable from '@splunk/react-ui/Clickable';
import Heading from '@splunk/react-ui/Heading';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Badge from '@splunk/react-ui/Badge';
import AskAiIcon from '@/common/components/AskAiIcon';
import { InfoTooltip } from '@/common/components/workspace/InfoTooltip';
import { ArrowRight, ExternalLink } from '@/common/icons/SuiIcon';
import { splunkSearchAppUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import type { CenterPanel } from './catalog';
import type { Pivot } from './ResultTable';
import type { CenterSearchState } from './search';
import { headline } from './presentation';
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

function Summary({ panels, results, inspect }: Pick<OverviewProps, 'panels' | 'results' | 'inspect'>) {
    const metrics = panels.filter(panel => panel.metric);
    if (!metrics.length) {return null;}
    return (
        <div className="cc-glass" role="group" aria-label="Key metrics" data-count={metrics.length}>
            {metrics.map(panel => {
                const result = results[panel.id];
                const { label, status, exact, unit } = headline(panel, result.rows);
                let note = unit;
                if (result.error) {note = 'Search unavailable';}
                else if (!result.rows.length) {note = 'No results';}
                else if (label === '—') {note = 'No current reading';}
                const outcome = label === '—' ? note : exact;
                return (
                    <Clickable className="cc-kpi" key={panel.id} id={`cc-kpi-${panel.id}`}
                        onClick={event => inspect(panel, event.currentTarget.id)}
                        aria-label={`${panel.title}, ${result.loading ? 'Loading' : outcome} ${status ?? ''}. View details`}
                        data-tone={status}>
                        <span className="cc-kpi-title">{panel.title}</span>
                        {result.loading ? <span className="cc-kpi-pending" /> : (
                            <span className="cc-reading">
                                <strong title={exact}>{label}</strong>
                                {status && <Badge type={badges[status]} label={status} />}
                            </span>
                        )}
                        <span className="cc-unit">{!result.loading && note}</span>
                        <ArrowRight className="cc-kpi-arrow" aria-hidden="true" size={14} />
                    </Clickable>
                );
            })}
        </div>
    );
}

export default function Overview({ panels, results, range, ask, inspect, pivot }: OverviewProps) {
    return <>
        <Summary panels={panels} results={results} inspect={inspect} />
        <div className="cc-panels">
            {panels.filter(panel => !panel.summaryOnly).map(panel => {
                const result = results[panel.id];
                return (
                    <article id={`cc-card-${panel.id}`} key={panel.id} tabIndex={-1}
                        className="cc-panel" aria-labelledby={`cc-heading-${panel.id}`}>
                        <header>
                            <div className="cc-panel-title">
                                <Heading level={2} variant="title4" id={`cc-heading-${panel.id}`}>{panel.title}</Heading>
                                {panel.description && <InfoTooltip title={panel.title} description={panel.description}
                                    iconAriaLabel={`About ${panel.title}`} />}
                            </div>
                            <div className="cc-tools">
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
                        <PanelResult title={panel.title} panel={panel} result={result} pivot={pivot} />
                        <footer>
                            {panel.drilldownIds.length ? (
                                <Clickable className="cc-details-link" id={`cc-drill-${panel.id}`}
                                    onClick={event => inspect(panel, event.currentTarget.id, panel.drilldownIds[0])}>
                                    Drill down{panel.drilldownIds.length > 1 && ` (${panel.drilldownIds.length})`}
                                    <ScreenReaderContent>for {panel.title}</ScreenReaderContent>
                                </Clickable>
                            ) : <span>{result.rowLimitReached && 'First 1,000 results'}</span>}
                            <Clickable className="cc-details-link" id={`cc-link-${panel.id}`}
                                onClick={event => inspect(panel, event.currentTarget.id)}>
                                Details <ScreenReaderContent>for {panel.title}</ScreenReaderContent>
                                <ArrowRight size={14} aria-hidden="true" />
                            </Clickable>
                        </footer>
                    </article>
                );
            })}
        </div>
    </>;
}
