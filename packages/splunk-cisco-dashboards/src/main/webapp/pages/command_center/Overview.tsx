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

// Match the Inspect action in Insights Suite without requiring it at runtime.
function DiagnoseIcon() {
    return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
        <path d="M6.5 12s2.1-3.4 5.5-3.4 5.5 3.4 5.5 3.4-2.1 3.4-5.5 3.4S6.5 12 6.5 12Z" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </svg>;
}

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
                    <Clickable aria-haspopup="dialog" className="cc-kpi" key={panel.id} id={`cc-kpi-${panel.id}`}
                        onClick={event => inspect(panel, event.currentTarget.id)}
                        aria-label={`${panel.title}, ${result.loading ? 'Loading' : outcome} ${status ?? ''}. View results`}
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
                                {panel.drilldownIds.length > 0 && (
                                    <Button aria-haspopup="dialog" hideLabel appearance="subtle" id={`cc-drill-${panel.id}`}
                                        label={`Diagnose ${panel.title} · Open ${panel.drilldownIds.length} diagnostic ${panel.drilldownIds.length === 1 ? 'search' : 'searches'} over the page time range`}
                                        icon={<DiagnoseIcon />}
                                        onClick={event => inspect(panel, event.currentTarget.id, panel.drilldownIds[0])} />
                                )}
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
                            <span>{result.rowLimitReached && 'First 1,000 results'}</span>
                            <Clickable aria-haspopup="dialog" className="cc-details-link" id={`cc-link-${panel.id}`}
                                onClick={event => inspect(panel, event.currentTarget.id)}>
                                View results <ScreenReaderContent>for {panel.title}</ScreenReaderContent>
                                <ArrowRight size={14} aria-hidden="true" />
                            </Clickable>
                        </footer>
                    </article>
                );
            })}
        </div>
    </>;
}
