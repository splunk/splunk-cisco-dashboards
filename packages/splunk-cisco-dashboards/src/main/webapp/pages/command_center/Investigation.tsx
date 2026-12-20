import React, { useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Select from '@splunk/react-ui/Select';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { AiCanvasDialog, useAiCanvasEligibility } from '@/common/components/AiCanvasDialog';
import { SplSyntax } from '@/common/components/SplSyntax';
import { SearchbaseDrilldownGuidance } from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { ArrowLeft, X } from '@/common/icons/SuiIcon';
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
    value?: string;
    onChange: (value?: string) => void;
    related?: boolean;
}

export function InvestigationSelector({ ids, value, onChange, related }: SelectorProps) {
    if (!ids.length) {return null;}
    return (
        <div className="cc-selector">
            <ControlGroup label={related ? 'Related investigations' : 'Drilldown results'} labelPosition="top">
                <Select value={value ?? ''} onChange={(_event, data) => onChange(String(data.value) || undefined)}
                    filter={ids.length > 6}>
                    <Select.Option value="" label={related ? 'IPv6 and interface evidence' : 'Panel results'} />
                    {ids.map(id => <Select.Option key={id} label={searchTitles[id] ?? id} value={id} />)}
                </Select>
            </ControlGroup>
        </div>
    );
}

interface InvestigationProps {
    route: CenterRoute;
    result: CenterSearchState;
    onChange: (value?: string) => void;
    onBack: () => void;
    pivot: Pivot;
}

export default function Investigation({ route, result, onChange, onBack, pivot }: InvestigationProps) {
    const { tab, section, panel, detail, range } = route;
    const { record, spl, app } = result;
    const title = (detail && (record?.searchName || searchTitles[detail])) || panel?.title || section.label;
    const ids = panel?.drilldownIds ?? section.relatedIds ?? [];
    return (
        <section className="cc-investigation" aria-labelledby="cc-investigation-title">
            <header className="cc-row">
                <Button label={`Back to ${tab.label}`} icon={<ArrowLeft aria-hidden="true" />}
                    appearance="subtle" onClick={onBack} />
                <Button label="Close investigation" hideLabel appearance="subtle" icon={<X aria-hidden="true" />}
                    onClick={onBack} />
            </header>
            <div className="cc-detail-body">
                <div className="cc-row">
                    <Heading level={2} id="cc-investigation-title" tabIndex={-1}>{title}</Heading>
                    <div className="cc-actions">
                        {spl && <Button label="Open in Search" appearance="primary"
                            to={splunkSearchAppUrl(spl, range, app)} openInNewContext rel="noopener noreferrer" />}
                        {record && <Button label="Open in Searchbase" to={splunkSearchbaseUrl(record.id)}
                            openInNewContext rel="noopener noreferrer" />}
                        <CanvasAction title={title} result={result} range={range} />
                    </div>
                </div>
                {!detail && panel?.description && <p>{panel.description}</p>}
                <InvestigationSelector ids={ids} value={detail} onChange={onChange} related={!panel} />
                <PanelResult result={result} title={title} action={detail ? undefined : panel?.pivot} pivot={pivot} />
                {result.rowLimitReached && <p>Showing up to 1,000 rows. Open in Search for the full results.</p>}
                {spl && <CollapsiblePanel title="View SPL"><SplSyntax spl={spl} /></CollapsiblePanel>}
                {record && (
                    <CollapsiblePanel title="Search guidance">
                        <SearchbaseDrilldownGuidance metadata={{ ...record, title }} appearance="inline" />
                    </CollapsiblePanel>
                )}
            </div>
        </section>
    );
}
