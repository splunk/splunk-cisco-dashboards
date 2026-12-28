import React, { useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Modal from '@splunk/react-ui/Modal';
import Clickable from '@splunk/react-ui/Clickable';
import Select from '@splunk/react-ui/Select';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { AiCanvasDialog, useAiCanvasEligibility } from '@/common/components/AiCanvasDialog';
import { SplViewer } from '@/common/components/SplViewer';
import { SearchbaseDrilldownGuidance } from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { ArrowDown, ArrowUp, Calendar, ChevronRight, ExternalLink, Layers, Search } from '@/common/icons/SuiIcon';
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

function DiagnosticRail({ ids, value, onChange, includePanel, names }: SelectorProps & {
    value?: string;
    names?: Record<string, string>;
    includePanel: boolean;
}) {
    const [order, setOrder] = useState(ids);
    const [editing, setEditing] = useState(false);
    const move = (from: number, to: number) => {
        const next = order.slice();
        next.splice(to, 0, ...next.splice(from, 1));
        setOrder(next);
    };
    return (
        <nav aria-label="Investigation" className="cc-investigation-nav">
            <div className="cc-row">
                <strong>Investigation · {ids.length}</strong>
                {ids.length > 1 && <Clickable className="cc-diag-link" onClick={() => setEditing(!editing)}>
                    {editing ? 'Done' : 'Reorder'}
                </Clickable>}
            </div>
            {editing && <small>Order applies while this window is open.</small>}
            {order.map((id, index) => {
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
                        {editing && <div className="cc-actions">
                            <Button hideLabel label={`Move ${name} up`} icon={<ArrowUp />} disabled={!index}
                                onClick={() => move(index, index - 1)} />
                            <Button hideLabel label={`Move ${name} down`} icon={<ArrowDown />} disabled={index === order.length - 1}
                                onClick={() => move(index, index + 1)} />
                        </div>}
                    </div>
                );
            })}
            {includePanel && <Clickable className="cc-investigation-choice" aria-current={!value ? 'true' : undefined}
                onClick={() => onChange()}>
                <Layers size={16} aria-hidden="true" /> Panel results
            </Clickable>}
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

export default function Investigation({ route, result, rangeLabel, onChange, onBack, returnFocus, pivot, names, customResult, severity }: InvestigationProps) {
    const { section, panel, detail, range } = route;
    const { record, spl, app } = result;
    const sourceName = record && (record.searchName?.trim() || searchTitles[record.id]);
    const title = (detail && (sourceName || searchTitles[detail])) || panel?.title || section.label;
    const ids = panel?.drilldownIds ?? section.relatedIds ?? [];
    const body = useRef<HTMLElement>(null);
    const [tableFor, setTableFor] = useState<string>();
    const select = (id?: string) => {
        body.current?.scrollTo(0, 0);
        setTableFor(undefined);
        onChange(id);
    };
    const original = !customResult && panel && panel.kind !== 'table' && !panel.summaryOnly ? panel : undefined;
    const chart = !customResult && detail ? diagnosticChart(detail, title, result) : original;
    const chartId = detail ?? panel?.id;
    const showChart = chart && tableFor !== chartId;
    const reading = !detail && panel ? severity ?? headline(panel, result.rows) : undefined;
    const name = panel?.title ?? section.label;
    return (
        <Modal open returnFocus={returnFocus} onRequestClose={onBack} aria-labelledby="cc-diagnostic-name"
            className="scd-insights-layer-content cc-diagnostic-modal" style={{ width: 'min(1120px, 96vw)', borderRadius: 6 }}>
            <Modal.Header style={{ padding: '12px 18px' }}>
                <div className="cc-diagnostic-head">
                    <span className="cc-diagnostic-icon"><Search size={18} aria-hidden="true" /></span>
                    <div>
                        <strong>{ids.length ? 'Diagnostic deep dive' : 'Panel results'}</strong>
                        <h2 id="cc-diagnostic-name">{name}</h2>
                    </div>
                </div>
            </Modal.Header>
            <Modal.Body style={{ padding: 0 }}>
                <div className="cc-investigation">
                    {ids.length > 0 && <DiagnosticRail key={panel?.id ?? section.id} ids={ids} names={names}
                        value={detail} onChange={select} includePanel={Boolean(panel)} />}
                    <section ref={body} className="cc-detail-body" aria-labelledby="cc-investigation-title">
                        <div className="cc-diagnostic-card">
                            <Heading aria-live="polite" level={2} id="cc-investigation-title" tabIndex={-1}>
                                <Layers aria-hidden="true" size={15} /> {title}
                            </Heading>
                            <div className="cc-diagnostic-data" key={detail ?? panel?.id}>
                                {customResult ?? <PanelResult panel={showChart ? chart : undefined} result={result} title={title}
                                    action={detail ? undefined : panel?.pivot} pivot={pivot} />}
                                {result.rowLimitReached && <p>Showing up to 1,000 rows. Open in Search for the full results.</p>}
                            </div>
                            <div id="cc-diagnostic-bar" className="cc-diagnostic-bar">
                                {record && <Clickable className="cc-diag-link" to={splunkSearchbaseUrl(record.id)}
                                    openInNewContext rel="noopener noreferrer">Open in Searchbase</Clickable>}
                                {chart && result.rows.length > 0 && <Clickable className="cc-diag-link"
                                    onClick={() => setTableFor(showChart ? chartId : undefined)}>
                                    {showChart ? 'View table' : 'View chart'}
                                </Clickable>}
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
                                    {result.loading ? 'Checking…' : reading?.status ?? 'Unscored'}
                                </span>
                                {!result.loading && <p>{reading?.status
                                    ? `${reading.exact} falls in the ${reading.status} range for this metric.`
                                    : 'No severity score is available for this search.'}</p>}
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
                </div>
            </Modal.Body>
            <Modal.Footer style={{ padding: '12px 18px' }}>
                <Button label="Close" appearance="subtle" onClick={onBack} />
            </Modal.Footer>
        </Modal>
    );
}
