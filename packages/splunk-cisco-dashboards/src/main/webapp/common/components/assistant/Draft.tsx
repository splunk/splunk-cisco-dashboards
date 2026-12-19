import React, { useId, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import BookOpen from '@splunk/react-icons/BookOpen';
import ChevronsOut from '@splunk/react-icons/ChevronsOut';
import ChevronRight from '@splunk/react-icons/ChevronRight';
import Clipboard from '@splunk/react-icons/Clipboard';
import DotsThreeHorizontal from '@splunk/react-icons/DotsThreeHorizontal';
import LayersTriple from '@splunk/react-icons/LayersTriple';
import Pencil from '@splunk/react-icons/Pencil';
import Plus from '@splunk/react-icons/Plus';
import TerminalConsole from '@splunk/react-icons/TerminalConsole';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Dropdown from '@splunk/react-ui/Dropdown';
import Menu from '@splunk/react-ui/Menu';
import Message from '@splunk/react-ui/Message';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import TabLayout from '@splunk/react-ui/TabLayout';
import TextArea from '@splunk/react-ui/TextArea';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { SplSyntax } from '@/common/components/SplSyntax';
import { canValidateDraft } from '@/common/services/askAiToolkit';
import { splunkSearchAppUrl, splunkSearchbaseUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import { currentDraftSpl, draftTitle, type ChatTurn, type DraftReview } from './conversation';
import { CardAction, Action, Ellipsis, IconAction, Row, Stack } from './surfaces';
import { explanationSteps, outputFields, stages } from './pipeline';

export interface DraftActions {
    writable: boolean;
    busy: boolean;
    searchbase: boolean;
    range?: SplunkSearchTimeRange;
    update: (id: number, review: DraftReview) => void;
    review: (turn: ChatTurn, save: boolean, button: HTMLElement) => void;
    copy: (id: number, spl: string, button: HTMLElement) => void;
}

const CodeBox = styled.div`
    background: var(--ai-code);
    border-radius: 9px;
    border: 1px solid var(--ai-rule);
    padding: 0 14px 11px;
    min-width: 0;
    color: var(--ai-text);
    > div:first-child {
        min-height: 42px;
        border-bottom: 1px solid var(--ai-rule);
        gap: 7px;
        font-size: 13px;
    }
    > div:first-child > svg { color: var(--ai-link); }
    && pre, && code, && textarea {
        color: inherit;
        font-family: ${variables.monoFontFamily};
        font-size: 13px;
        line-height: 23px;
    }
    && pre, && code {
        display: block;
        margin: 0;
        padding: 0;
        border: 0;
        background: transparent;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        word-break: normal;
    }
    && pre { margin-top: 9px; }
    && pre[data-compact] {
        max-height: min(25vh, 210px);
        font-size: 12.5px;
        line-height: 21px;
        overflow: auto;
        overscroll-behavior: contain;
    }
    && pre[data-compact] code {
        font-size: inherit;
        line-height: inherit;
    }
    & [data-spl-token="command"] { color: var(--ai-link); }
    & [data-spl-token="number"], & [data-spl-token="macro"] { color: var(--ai-number); }
    & [data-spl-token="keyword"], & [data-spl-token="function"] { color: var(--ai-fn); }
    & [data-spl-token="string"] { color: var(--ai-ok); }
    & [data-spl-token="operator"] { color: var(--ai-text); }
    & [data-spl-token="comment"] { color: var(--ai-muted); }
    & code[data-numbered] {
        padding-inline-start: 1.8em;
        position: relative;
    }
    & code[data-numbered]::before {
        position: absolute;
        left: 0;
        content: attr(data-numbered);
        color: var(--ai-subtle);
        font-size: 12px;
        user-select: none;
    }
`;

const Tag = styled.span`
    display: inline-block;
    background: var(--ai-chip);
    border-radius: 5px;
    padding: 3px 8px;
    font-size: 12px;
    line-height: 17px;
    color: var(--ai-muted);
`;
const SummaryCard = styled(CardAction)`
    && {
        gap: 12px;
        background: var(--ai-code);
        min-height: 66px;
        padding: 10px 13px;
    }
    && > svg:first-child {
        background: var(--ai-soft);
        padding: 7px;
        border-radius: 6px;
        box-sizing: content-box;
    }
    && > svg:last-child, && b { color: var(--ai-link); }
    && > span {
        display: grid;
        gap: 3px;
        flex: 1;
        min-width: 0;
        font-size: 14px;
    }
    && small { font-weight: 400; }
    [data-ai-compact="true"] && > svg:first-child { display: none; }
    [data-ai-compact="true"] && {
        gap: 6px;
        padding: 10px;
    }
`;
const Actions = styled(Row)`
    && { row-gap: 6px; }
    & > :last-child { margin-inline-start: auto; }
    [data-ai-compact="true"] && { gap: 5px; }
    [data-ai-compact="true"] && > a, [data-ai-compact="true"] && > button {
        padding-inline: 6px;
        font-size: 12px;
    }
    [data-ai-small="true"] && > :first-child { flex-basis: 100%; }
`;

const Steps = styled.ol`
    margin: 0;
    padding: 0;
    list-style: none;
    & li {
        display: flex;
        align-items: center;
        gap: 12px;
        border-bottom: 1px solid var(--ai-rule);
        padding-block: 12px;
    }
    & li > span {
        color: var(--ai-link);
        background: var(--ai-soft);
        flex: none;
    }
    & li p {
        padding-top: 4px;
        color: var(--ai-muted);
        white-space: pre-wrap;
    }
`;

const Tabs = styled(TabLayout)`
    && [role="tab"] { color: var(--ai-muted); }
    [data-ai-compact="true"] && [role="tab"] {
        padding-inline: 6px;
        font-size: 12px;
    }
    [data-ai-compact="true"] && [role="tab"] svg { display: none; }
    && [role="tab"][aria-selected="true"] { color: var(--ai-link); }
    && [role="tab"][aria-selected="true"] > div:last-child:empty { background: var(--ai-link); }
    && [role="tab"] [data-test="count"] {
        border-radius: 5px;
        color: var(--ai-muted);
        background: var(--ai-chip);
        min-width: 24px;
    }
`;

const Detail = styled(Stack)`
    padding: 16px 0;
    gap: 12px;
`;

export function DraftSummary({ turn, expand }: { turn: ChatTurn; expand: () => void }) {
    const status = useId();
    const count = (currentDraftSpl(turn) ?? '').split('\n').length;
    return <SummaryCard onClick={expand} aria-describedby={status} aria-label={`View SPL for draft ${turn.draftNumber}, ${draftTitle(turn)}`}>
        <TerminalConsole width={19} height={19} />
        <span><Ellipsis title={draftTitle(turn)}>{draftTitle(turn)}</Ellipsis>
            <small id={status}>Draft {turn.draftNumber} · {count} {count === 1 ? 'line' : 'lines'} of SPL · {turn.draftReview?.saved ? 'Saved' : 'Not run'}</small>
        </span>
        <b>View SPL</b><ChevronRight width={14} height={14} />
    </SummaryCard>;
}

export function DraftNotice({ turn, actions }: { turn: ChatTurn; actions: DraftActions }) {
    const review = turn.draftReview;
    const spl = currentDraftSpl(turn);
    const syntax = review?.validatedSpl || review?.saved || review?.editedSpl !== undefined ? undefined : turn.check;
    let warning;
    if (syntax === 'invalid') {warning = 'Splunk rejected the syntax. Edit the draft before running.';}
    else if (syntax === 'unavailable') {warning = 'Couldn’t check the syntax. Review the SPL or try again.';}
    else if (syntax === 'corrected') {warning = 'Ask AI corrected the syntax. Review the draft before running.';}
    else if (!review?.saved && spl && !canValidateDraft(spl)) {
        warning = 'Review this SPL manually. Open in Search runs it with the selected time range.';
    }
    return <>
        {turn.investigation?.range && <small>{turn.investigation.scope.day ?? turn.investigation.range.earliest} (Splunk time)</small>}
        {warning && <Message type="warning">{warning}</Message>}
        {syntax === 'unavailable' && spl && canValidateDraft(spl) && <Action label="Validate SPL" disabled={actions.busy}
            onClick={event => actions.review(turn, false, event.currentTarget)} />}
        {review?.error && <Message type="error" role="alert">{review.error}</Message>}
        {review?.id && !review.saved && !actions.busy && <p>Retry Save to Searchbase to confirm the previous attempt before editing.</p>}
        {review?.validatedSpl && !review.saved && <small role="status">SPL syntax validated</small>}
        {syntax === 'valid' && <ScreenReaderContent>Splunk accepted the syntax. Review before running.</ScreenReaderContent>}
        {review?.copyStatus && <small role="status">{review.copyStatus}</small>}
    </>;
}

export function DraftCode({ turn, actions, expand, edit, editing, onEdit, readOnly }: {
    turn: ChatTurn;
    actions: DraftActions;
    expand?: () => void;
    edit?: () => void;
    editing?: boolean;
    onEdit?: (spl: string) => void;
    readOnly?: boolean;
}) {
    const spl = currentDraftSpl(turn) ?? '';
    const saved = turn.draftReview?.saved;
    const title = draftTitle(turn);
    const lines = spl.split('\n');
    let position = 0;
    return <CodeBox>
        <Row>
            <TerminalConsole width={15} height={15} />
            <strong>Draft {turn.draftNumber}</strong>
            <Tag>{saved ? 'Saved' : 'Not run'}</Tag>
            <span style={{ flexGrow: 1 }} />
            {expand ? <IconAction appearance="subtle" label="View SPL" hideLabel icon={<ChevronsOut />} onClick={expand} /> : <>
                {!readOnly && !saved && !turn.draftReview?.id && edit && <IconAction appearance="subtle" label={editing ? 'Preview SPL' : 'Edit draft'}
                    hideLabel icon={editing ? <TerminalConsole /> : <Pencil />} disabled={actions.busy} onClick={edit} />}
                <IconAction appearance="subtle" label="Copy SPL" hideLabel icon={<Clipboard />}
                    disabled={!spl.trim()} onClick={event => actions.copy(turn.id, spl, event.currentTarget)} />
            </>}
        </Row>
        {editing && onEdit ? <TextArea aria-label="Search SPL" value={spl} autoFocus rowsMin={5} rowsMax={14}
            style={{ marginTop: 10 }} spellCheck={false} autoCorrect="off" autoCapitalize="off"
            onChange={(_, { value }) => onEdit(value)} disabled={actions.busy} /> :
            <pre data-compact={expand ? '' : undefined} tabIndex={0} aria-label={`${saved ? 'Saved search' : 'Draft'} SPL for ${title}`}>
                {expand ? <code><SplSyntax spl={spl} /></code> : lines.map((line, index) => {
                    const offset = position;
                    position += line.length + 1;
                    return <code key={offset} data-numbered={index + 1}><SplSyntax spl={line} />{index < lines.length - 1 && '\n'}</code>;
                })}
            </pre>}
    </CodeBox>;
}

export function DraftButtons({ turn, actions, save, edit, explain, compare, matches }: {
    turn: ChatTurn;
    actions: DraftActions;
    save: () => void;
    edit: () => void;
    explain: () => void;
    compare?: () => void;
    matches?: { count: number; show: () => void };
}) {
    const { draftReview: review } = turn;
    const spl = currentDraftSpl(turn)?.trim() ?? '';
    const saved = review?.saved;
    const canCheck = Boolean(spl && canValidateDraft(spl));
    const requestCheck = canCheck && !saved && !review?.validatedSpl &&
        (review?.editedSpl !== undefined || (turn.check !== 'valid' && turn.check !== 'corrected'));
    const url = splunkSearchAppUrl(addLeadingSearchCommand(spl), turn.investigation?.range ?? actions.range,
        saved?.dispatchContext ?? (!canCheck ? 'search' : undefined));
    return <Actions>
        <Action appearance="primary" data-tone="primary" label="Open in Search" openInNewContext
            to={spl ? url : undefined} disabled={!spl} />
        {saved && actions.searchbase && <Action appearance="secondary" to={splunkSearchbaseUrl(saved.id, 'edit')}
            label="Open in Searchbase" openInNewContext />}
        {saved && !actions.searchbase && <small>Saved to Searchbase</small>}
        {!saved && actions.writable && <Action appearance="secondary" label="Add to Searchbase" disabled={actions.busy}
            icon={<Plus />} onClick={save} />}
        <Dropdown align="end" toggle={<IconAction appearance="subtle" label="More draft actions" hideLabel icon={<DotsThreeHorizontal />} />}>
            <Menu>
                <Menu.Item disabled={!spl} onClick={event => actions.copy(turn.id, spl, event.currentTarget)}>Copy SPL</Menu.Item>
                {!saved && !review?.id && <Menu.Item disabled={actions.busy} onClick={edit}>Edit draft</Menu.Item>}
                {requestCheck && <Menu.Item disabled={actions.busy}
                    onClick={event => actions.review(turn, false, event.currentTarget)}>Validate SPL</Menu.Item>}
                <Menu.Item disabled={actions.busy || !spl} onClick={explain}>Ask AI to explain this SPL</Menu.Item>
                {compare && <Menu.Item onClick={compare}>Compare drafts</Menu.Item>}
                {matches && <Menu.Item onClick={matches.show}>Searchbase matches ({matches.count})</Menu.Item>}
            </Menu>
        </Dropdown>
    </Actions>;
}

export function DraftTabs({ turn, actions, sources, count, edit, initial }: {
    turn: ChatTurn;
    actions: DraftActions;
    sources: React.ReactNode;
    count: number;
    edit: () => void;
    initial: string;
}) {
    const [tab, setTab] = useState(initial);
    const spl = currentDraftSpl(turn) ?? '';
    const parts = stages(spl);
    const columns = outputFields(parts);
    return <Tabs activePanelId={tab} inset={false} autoActivate={false}
        onChange={(_, data) => {if (data.activePanelId) {setTab(data.activePanelId);}}}>
        <TabLayout.Panel panelId="draft" label="Draft SPL" icon={<TerminalConsole />}>
            <Detail>
                <DraftCode turn={turn} actions={actions} edit={edit} />
                {columns.length > 0 && <Row style={{ gap: 6, fontSize: 13, color: 'var(--ai-muted)' }}>
                    Fields{columns.map(field => <Tag style={{ color: 'var(--ai-link)' }} key={field}>{field}</Tag>)}
                </Row>}
            </Detail>
        </TabLayout.Panel>
        <TabLayout.Panel panelId="explanation" label="Explanation" icon={<BookOpen />}>
            <Steps>
                {explanationSteps(parts).map(({ title, text }, index) => {
                    // The position is the step identity, including repeated pipeline commands.
                    return <li key={`${index + 1}. ${title}`}>
                        <Tag>{String(index + 1).padStart(2, '0')}</Tag>
                        <div><strong>{title}</strong><p>{text}</p></div>
                    </li>;
                })}
            </Steps>
        </TabLayout.Panel>
        <TabLayout.Panel panelId="sources" label="Sources" icon={<LayersTriple />} count={count}>
            <Detail>{sources}</Detail>
        </TabLayout.Panel>
    </Tabs>;
}

export function InvestigationInfo({ investigation }: Pick<ChatTurn, 'investigation'>) {
    if (!investigation) {return null;}
    return <CollapsiblePanel appearance="subtle" inset={false} title={investigation.sourceHints?.length
        ? 'Sources and checks · MCP sourcetypes used' : 'Sources and checks'}>
        <p>Shared definitions suggest possible sources. Field names come from a sample of up to 100 events. The draft has not run.</p>
        {investigation.sources.map(name => <p key={name}>{name}</p>)}
        <p>Indexes · {investigation.indexes.join(', ') || 'Unconfirmed'}</p>
        <p>Sourcetypes · {investigation.types.join(', ') || 'Unconfirmed'}</p>
        <p>Sampled fields · {investigation.fields.join(', ') || 'Unconfirmed'}</p>
        {investigation.notes.map(note => <p key={note}>{note}</p>)}
    </CollapsiblePanel>;
}
