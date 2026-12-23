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
import { SplSyntax } from '@/common/components/SplSyntax';
import { SearchbaseDrilldownGuidance } from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { splunkSearchAppUrl, splunkSearchbaseUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import { CANVAS_PREVIEW_ROWS, prepareWorkspaceTable } from '../dashboardbuilder/aiCanvasIntegration';

import { searchTitles } from './catalog';
import type { Pivot } from './ResultTable';
import PanelResult from './PanelResult';
import { resultColumns } from './presentation';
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
    route: CenterRoute;
    rangeLabel: string;
    result: CenterSearchState;
    onChange: (value?: string) => void;
    onBack: () => void;
    returnFocus: () => void;
    pivot: Pivot;
}

export default function Investigation({ route, result, rangeLabel, onChange, onBack, returnFocus, pivot }: InvestigationProps) {
    const { section, panel, detail, range } = route;
    const { record, spl, app } = result;
    const title = (detail && (record?.searchName || searchTitles[detail])) || panel?.title || section.label;
    const ids = panel?.drilldownIds ?? section.relatedIds ?? [];
    return (
        <Modal open returnFocus={returnFocus} onRequestClose={onBack} style={{ width: 'min(1280px, 96vw)' }}>
            <Modal.Header title={panel?.title ?? section.label}
                subtitle={`${ids.length ? 'Diagnostic deep dive' : 'Panel results'} · ${rangeLabel || [range.earliest, range.latest].join(' – ')}`} />
            <Modal.Body className="scd-insights-layer-content">
                <div className="cc-investigation">
                    {ids.length > 0 && (
                        <nav aria-label="Investigation" className="cc-investigation-nav">
                            <strong>Investigation · {ids.length}</strong>
                            {panel && (
                                <Clickable className="cc-investigation-choice" aria-current={!detail ? 'true' : undefined} onClick={() => onChange()}>
                                    Panel results
                                </Clickable>
                            )}
                            {ids.map((id, index) => (
                                <Clickable className="cc-investigation-choice" key={id} aria-current={detail === id ? 'true' : undefined}
                                    onClick={() => onChange(id)}>
                                    <span className="cc-investigation-number">{index + 1}</span>{searchTitles[id] ?? id}
                                </Clickable>
                            ))}
                        </nav>
                    )}
                    <section className="cc-detail-body" aria-labelledby="cc-investigation-title">
                        <div className="cc-row">
                            <Heading aria-live="polite" level={2} id="cc-investigation-title" tabIndex={-1}>{title}</Heading>
                            <div className="cc-actions">
                                {spl && <Button label="Open in Search" appearance="primary"
                                    to={splunkSearchAppUrl(spl, range, app)} openInNewContext rel="noopener noreferrer" />}
                                {record && <Button label="Open in Searchbase" to={splunkSearchbaseUrl(record.id)}
                                    openInNewContext rel="noopener noreferrer" />}
                                <CanvasAction key={detail ?? panel?.id} title={title} result={result} range={range} />
                            </div>
                        </div>
                        {!detail && panel?.description && <p>{panel.description}</p>}
                        <PanelResult key={detail ?? panel?.id} result={result} title={title} action={detail ? undefined : panel?.pivot} pivot={pivot} />
                        {result.rowLimitReached && <p>Showing up to 1,000 rows. Open in Search for the full results.</p>}
                        {spl && <CollapsiblePanel title="View SPL"><SplSyntax spl={spl} /></CollapsiblePanel>}
                        {record && (
                            <CollapsiblePanel title="Search guidance">
                                <SearchbaseDrilldownGuidance metadata={{ ...record, title }} appearance="inline" />
                            </CollapsiblePanel>
                        )}
                    </section>
                </div>
            </Modal.Body>
            <Modal.Footer>
                <Button label="Close" onClick={onBack} />
            </Modal.Footer>
        </Modal>
    );
}
