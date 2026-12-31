import React, { useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Modal from '@splunk/react-ui/Modal';
import Clickable from '@splunk/react-ui/Clickable';
import Select from '@splunk/react-ui/Select';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import ZtaPlot, { type Views } from './ZtaPlot';
import { AiCanvasDialog, useAiCanvasEligibility } from '@/common/components/AiCanvasDialog';
import ZtaLinkEditor, { type ZtaControls } from './ZtaLinkEditor';
import { resultsCsv } from './ztaLinks';
import AskAiIcon from '@/common/components/AskAiIcon';
import { copySpl, SplViewer } from '@/common/components/SplViewer';
import { SearchbaseDrilldownGuidance } from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { Calendar, ChevronRight, ExternalLink, Layers, Search } from '@/common/icons/SuiIcon';
import { splunkSearchAppUrl, splunkSearchbaseUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import { CANVAS_PREVIEW_ROWS, prepareWorkspaceTable } from '../dashboardbuilder/aiCanvasIntegration';

import { searchTitles, type CenterPanel } from './catalog';
import type { Pivot } from './ResultTable';
import PanelResult from './PanelResult';
import { headline, resultColumns } from './presentation';
import type { CenterRoute } from './route';
import type { CenterSearchState } from './search';

function CanvasAction({ title, result, range }: {
    title: string;
    result: CenterSearchState;
    range: SplunkSearchTimeRange;
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const eligible = useAiCanvasEligibility(Boolean(result.spl && result.rows.length && !result.error));
    if (!eligible) {return null;}
    const preparePanel = async () => prepareWorkspaceTable({
        query: addLeadingSearchCommand(result.spl),
        earliest: range.earliest,
        latest: range.latest,
        columns: resultColumns(result.rows).map(field => ({ field })),
        rows: result.rows,
    });
    return <>
        <Button label="Open in AI Canvas" elementRef={trigger} onClick={() => setOpen(true)} />
        <AiCanvasDialog
            draft={open ? { cardTitle: title, preparePanel } : null}
            returnFocus={trigger}
            transferNotice={`The search, time range, and up to ${CANVAS_PREVIEW_ROWS} rows will be sent to the selected AI Canvas as a table.`}
            onClose={() => setOpen(false)}
        />
    </>;
}

interface SelectorProps {
    ids: string[];
    onChange: (value?: string) => void;
}

export function InvestigationSelector({ ids, onChange }: SelectorProps) {
    if (!ids.length) {return null;}
    return (
        <div className="cc-selector">
            <ControlGroup label="Related investigations" labelPosition="top">
                <Select value="" onChange={(_event, data) => onChange(String(data.value) || undefined)}
                    filter={ids.length > 6}>
                    <Select.Option value="" label="IPv6 and interface evidence" />
                    {ids.map(id => <Select.Option key={id} label={searchTitles[id] ?? id} value={id} />)}
                </Select>
            </ControlGroup>
        </div>
    );
}

interface InvestigationProps {
    views?: Views;
    zta?: ZtaControls;
    route: Pick<CenterRoute, 'section' | 'panel' | 'range' | 'detail'>;
    names?: Record<string, string>;
    customResult?: React.ReactNode;
    severity?: { status?: string; exact: string };
    rangeLabel: string;
    result: CenterSearchState;
    onChange: (value?: string) => void;
    onBack: () => void;
    returnFocus: () => void;
    pivot?: Pivot;
}

function DiagnosticRail({ ids, value, onChange, includePanel, names, zta }: SelectorProps & {
    value?: string;
    names?: Record<string, string>;
    zta?: ZtaControls;
    includePanel: boolean;
}) {
    return (
        <nav aria-label="Investigation" className="cc-investigation-nav">
            <div className="cc-row">
                <strong>Investigation · {ids.length}</strong>
            </div>
            {ids.map((id, index) => {
                const name = names?.[id] ?? searchTitles[id] ?? id;
                return (
                    <div key={id} className="cc-rail-item">
                        <Clickable className="cc-investigation-choice" aria-current={value === id ? 'true' : undefined}
                            title={name} onClick={() => onChange(id)}>
                            <span className="cc-investigation-number">{index + 1}</span>
                            <span className="cc-rail-name">{name}</span>
                            {value === id && <ChevronRight size={14} aria-hidden="true" />}
                            <span className="cc-rail-source">Linked</span>
                        </Clickable>
                    </div>
                );
            })}
            {includePanel && <Clickable className="cc-investigation-choice" aria-current={!value ? 'true' : undefined}
                onClick={() => onChange()}>
                <Layers size={16} aria-hidden="true" /> Panel results
            </Clickable>}
            {zta?.updateLinks && <ZtaLinkEditor config={zta} ids={ids} selected={value} />}
        </nav>
    );
}

function diagnosticChart(id: string, title: string, result: CenterSearchState): CenterPanel | undefined {
    const kind = result.record?.defaultViz?.replace(/^splunk\./, '');
    if (kind !== 'line' && kind !== 'area' && kind !== 'column' && kind !== 'bar') {return undefined;}
    const fields = resultColumns(result.rows);
    if (fields.length < 2) {return undefined;}
    return { id, title, description: '', kind, x: fields.includes('_time') ? '_time' : fields[0], y: [], drilldownIds: [] };
}

export default function Investigation({ views, route, result, rangeLabel, onChange, onBack, returnFocus, pivot, names, customResult, severity, zta }: InvestigationProps) {
    const { section, panel, detail, range } = route;
    const { record, spl, app } = result;
    const sourceName = record && (record.searchName?.trim() || searchTitles[record.id]);
    const title = (detail && (sourceName || searchTitles[detail])) || panel?.title || section.label;
    const ids = panel?.drilldownIds ?? section.relatedIds ?? [];
    const [wide, setWide] = useState(false);
    const [hidden, setHidden] = useState(false);
    const [copied, setCopied] = useState('');
    const index = detail ? ids.indexOf(detail) : -1;
    const exportCsv = () => {
        const url = URL.createObjectURL(new Blob([resultsCsv(result.rows)], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'command-center-results.csv';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const body = useRef<HTMLElement>(null);
    const [tableFor, setTableFor] = useState<string>();
    const select = (id?: string) => {
        body.current?.scrollTo(0, 0);
        setCopied('');
        setTableFor(undefined);
        onChange(id);
    };
    // Workspace tables without a command-center chart recipe open directly as full results.
    const original = !customResult && panel && !panel.summaryOnly &&
        (panel.kind !== 'table' || panel.searchId || panel.spl) ? panel : undefined;
    const chart = !customResult && detail ? diagnosticChart(detail, title, result) : original;
    const chartId = detail ?? panel?.id;
    const showChart = chart && tableFor !== chartId;
    const deviceView = panel && views?.get(panel) === 'By device';
    const reading = !detail && panel && !deviceView ? severity ?? headline(panel, result.rows, result.record?.vizOptions) : undefined;
    const insufficient = reading && (reading.status === 'Unknown' || ('insufficient' in reading && reading.insufficient));
    const diagnosis = insufficient ? 'Unknown' : reading?.status ?? 'Unscored';
    let guidance = 'No severity score is available for this search.';
    if (insufficient) {
        guidance = 'Insufficient observations to assign severity for this time range.';
    } else if (reading?.status) {
        guidance = `${reading.exact} falls in the ${reading.status} range for this metric.`;
    }
    const name = panel?.title ?? section.label;
    return (
        <Modal open returnFocus={returnFocus} onRequestClose={onBack} aria-labelledby="cc-diagnostic-name"
            className="scd-insights-layer-content cc-diagnostic-modal" style={{ width: wide ? '100vw' : zta ? 'min(1440px, 96vw)' : 'min(1120px, 96vw)',
                ...(zta ? { display: 'flex', flexDirection: 'column', height: wide ? '100dvh' : '90dvh' } as const : {}),
                ...(wide ? { maxWidth: '100vw', maxHeight: '100dvh', margin: 0 } : {}), borderRadius: wide ? 0 : 6 }}>
            <Modal.Header style={{ padding: '12px 18px' }}>
                <div className="cc-diagnostic-head">
                    <span className="cc-diagnostic-icon"><Search size={18} aria-hidden="true" /></span>
                    <div>
                        <strong>{ids.length ? 'Diagnostic deep dive' : 'Panel results'}</strong>
                        <h2 id="cc-diagnostic-name">{name}</h2>
                    </div>
                    {zta && <div className="zta-tools zta-investigation-actions">
                        {(ids.length > 0 || zta.updateLinks) && <Button aria-expanded={!hidden} label={hidden ? 'Show searches' : 'Hide searches'}
                            appearance="subtle" onClick={() => setHidden(!hidden)} />}
                        {ids.length > 1 && <div className="zta-tools" role="group" aria-label="Browse linked searches"
                            onKeyDown={event => {
                                const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                                if (by && !event.altKey && !event.metaKey && !event.ctrlKey && ids[index + by]) {
                                    event.preventDefault();
                                    select(ids[index + by]);
                                }
                            }}>
                            <Button label="Previous search" hideLabel icon={<span aria-hidden="true">←</span>}
                                disabled={index <= 0 ? 'dimmed' : false} onClick={() => select(ids[index - 1])} />
                            <span aria-live="polite">{index < 0 ? 'Panel' : (index + 1) + ' of ' + ids.length}</span>
                            <Button label="Next search" hideLabel icon={<span aria-hidden="true">→</span>}
                                disabled={index === ids.length - 1 ? 'dimmed' : false} onClick={() => select(ids[index + 1])} />
                        </div>}
                        {zta.ask && <Button label="Ask AI" icon={<AskAiIcon size={16} />}
                            onClick={event => zta.ask?.(event.currentTarget)} />}
                        <Button aria-pressed={wide} label="Full screen" onClick={() => setWide(!wide)} />
                    </div>}
                </div>
            </Modal.Header>
            <Modal.Body style={{ padding: 0, ...(zta ? { minHeight: 0, flex: 1 } : {}) }}>
                <div className="cc-investigation" data-zta-size={zta ? wide ? 'full' : 'normal' : undefined}>
                    {!hidden && (ids.length > 0 || zta?.updateLinks) && <DiagnosticRail zta={zta} key={panel?.id ?? section.id} ids={ids} names={names}
                        value={detail} onChange={select} includePanel={Boolean(panel)} />}
                    <section ref={body} className="cc-detail-body" aria-labelledby="cc-investigation-title">
                        <div className="cc-diagnostic-card">
                            <Heading aria-live="polite" level={2} id="cc-investigation-title" tabIndex={-1}>
                                <Layers aria-hidden="true" size={15} /> {title}
                            </Heading>
                            {zta?.parent && <div className="zta-parent">Parent KPI · {zta.parent.label} {zta.parent.status}</div>}
                            <div className="cc-diagnostic-data" key={detail ?? panel?.id}>
                                {views && panel && !detail && showChart && !customResult
                                    ? <ZtaPlot panel={panel} result={result} views={views} pivot={pivot} />
                                    : customResult ?? <PanelResult panel={showChart ? chart : undefined} result={result} title={title}
                                    action={detail ? undefined : panel?.pivot} pivot={pivot} />}
                                {result.rowLimitReached && <p>Showing up to 1,000 rows. Open in Search for the full results.</p>}
                            </div>
                            <div id="cc-diagnostic-bar" className="cc-diagnostic-bar">
                                {record && <Clickable className="cc-diag-link" to={splunkSearchbaseUrl(record.id)}
                                    openInNewContext rel="noopener noreferrer">Open in Searchbase</Clickable>}
                                {chart && !(panel && !detail && views?.get(panel) === 'Table') && result.rows.length > 0 && <Clickable className="cc-diag-link"
                                    onClick={() => setTableFor(showChart ? chartId : undefined)}>
                                    {showChart ? 'View table' : 'View chart'}
                                </Clickable>}
                                {views && <Button appearance="subtle" label="Copy link" onClick={event =>
                                    copySpl(window.location.href, event.currentTarget).then(() => setCopied('Link copied'),
                                        () => setCopied('Copy failed. Copy the browser address.'))} />}
                                {views && result.rows.length > 0 && <Button appearance="subtle" label="Print / PDF"
                                    onClick={() => window.print()} />}
                                {zta && spl && <Button appearance="subtle" label="Copy SPL"
                                    onClick={event => copySpl(spl, event.currentTarget).then(
                                        () => setCopied('Copied'), () => setCopied('Copy failed. Select the text in View SPL.'))} />}
                                {zta && copied && <span role="status">{copied}</span>}
                                {zta && !!result.rows.length && <Button appearance="subtle" label="Export CSV" onClick={exportCsv} />}
                                <CanvasAction key={detail ?? panel?.id} title={title} result={result} range={range} />
                                <span><Calendar aria-hidden="true" size={16} />{rangeLabel || [range.earliest, range.latest].join(' – ')}</span>
                                {spl && <Button label="Open in Search (opens in new window)" hideLabel icon={<Search size={16} />}
                                    to={splunkSearchAppUrl(spl, range, app)} target="_blank" rel="noopener noreferrer" />}
                            </div>
                        </div>
                        <div className="cc-diagnostic-meta">
                            <section className="cc-diagnostic-card">
                                <h3>About This Search</h3>
                                {record && sourceName && (
                                    <div className="cc-diagnostic-source">
                                        <h4>Source in Searchbase</h4>
                                        <Clickable className="cc-diag-link" to={splunkSearchbaseUrl(record.id)}
                                            openInNewContext rel="noopener noreferrer">
                                            <span className="cc-source-name">
                                                {sourceName}{'\u00a0'}<ExternalLink size={13} aria-hidden="true" />
                                            </span>
                                        </Clickable>
                                    </div>
                                )}
                                {record && <SearchbaseDrilldownGuidance appearance="inline"
                                    metadata={{ ...record, title, solution: '', executionPlan: '' }} />}
                                {!record?.description && !record?.explanation && (
                                    <p>{(!detail && panel?.description) || 'No description available.'}</p>
                                )}
                            </section>
                            <section className="cc-diagnostic-card">
                                <div className="cc-row"><h3>Diagnosis by Severity</h3><small>Selected time range</small></div>
                                <span className="cc-diagnostic-status" data-tone={reading?.status}>
                                    {result.loading ? 'Checking…' : diagnosis}
                                </span>
                                {!result.loading && <p>{guidance}</p>}
                                {record && <SearchbaseDrilldownGuidance appearance="inline"
                                    metadata={{ ...record, title, description: '', explanation: '', relatedInfo: '' }} />}
                            </section>
                        </div>
                        {spl && (
                            <CollapsiblePanel appearance="subtle" inset={false} title="View SPL">
                                <SplViewer key={chartId} spl={spl} label={`SPL for ${title}`}
                                    searchUrl={splunkSearchAppUrl(spl, range, app)} />
                            </CollapsiblePanel>
                        )}
                    </section>
                    {zta && <div ref={zta.setDock} className="zta-investigation-dock" />}
                </div>
            </Modal.Body>
            <Modal.Footer style={{ padding: '12px 18px' }}>
                <Button label="Close" appearance="subtle" onClick={onBack} />
            </Modal.Footer>
        </Modal>
    );
}
