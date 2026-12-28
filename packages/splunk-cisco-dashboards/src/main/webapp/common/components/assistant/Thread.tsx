import React from 'react';
import styled from 'styled-components';
import ArrowLeft from '@splunk/react-icons/ArrowLeft';
import ArrowRight from '@splunk/react-icons/ArrowRight';
import ArrowSquareTopRight from '@splunk/react-icons/ArrowSquareTopRight';
import BookOpen from '@splunk/react-icons/BookOpen';
import ChartLine from '@splunk/react-icons/ChartLine';
import ChevronRight from '@splunk/react-icons/ChevronRight';
import FileText from '@splunk/react-icons/FileText';
import Magnifier from '@splunk/react-icons/Magnifier';
import TerminalConsole from '@splunk/react-icons/TerminalConsole';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Link from '@splunk/react-ui/Link';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { splunkSearchAppUrl, splunkSearchbaseUrl } from '@/common/lib/splunkSearchUrl';
import type { SearchbaseRecord } from '@/common/services/searchbaseCatalogue';
import AskAiIcon from '@/common/components/AskAiIcon';
import { SplViewer } from '@/common/components/SplViewer';
import { CardAction, IconAction, Row, Stack, TextAction } from './surfaces';
import { stages } from './pipeline';
import { currentDraftSpl, describeTurn, shortTitle, type ChatTurn } from './conversation';
import { type DraftActions, InvestigationInfo } from './Draft';

export type Ask = (question: string, explicitSpl?: string, panel?: ChatTurn['panel']) => void;
export type Reveal = (tile: NonNullable<ChatTurn['panel']>) => void;

const Welcome = styled.section`
    padding: clamp(14px, 6vh, 58px) 4px 12px;
    && h3 {
        padding: 14px 0 12px;
        font-size: 22px;
        font-weight: 600;
        line-height: 30px;
    }
    && p {
        padding-bottom: 28px;
        color: var(--ai-muted);
    }
    @media (height <= 620px) {
        padding-top: 0;
        && h3 {
            padding: 4px 0;
            font-size: 18px;
        }
        && p { padding-bottom: 12px; }
    }
`;

const HistoryItem = styled(CardAction)`
    && {
        flex-direction: column;
        align-items: stretch;
        gap: 5px;
        font-weight: 400;
        font-size: 14px;
    }
    && > span:first-child {
        display: flex;
        align-items: center;
        color: var(--ai-link);
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
    }
    && > span > svg:last-child { margin-inline-start: auto; }
    && > small {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
`;

const SourceCard = styled(CardAction)`
    && {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 8px;
        padding: 16px;
        font-size: 14px;
    }
    && > span {
        display: flex;
        align-items: center;
        gap: 7px;
        color: var(--ai-muted);
        font-weight: 400;
    }
    && > span:first-child {
        font-size: 13px;
        font-weight: 500;
    }
    && > span > svg:last-child {
        margin-inline-start: auto;
        color: var(--ai-link);
    }
`;

export function Starters({ guide, panel, hasTiles, disabled, ask, prompt: historical, exampleTile }: {
    exampleTile?: ChatTurn['panel'];
    prompt?: string;
    guide: () => void; panel?: ChatTurn['panel']; hasTiles: boolean; disabled: boolean; ask: Ask;
}) {
    const iseAuth = panel && /\bise\b/i.test(panel.title) && /auth/i.test(panel.title);
    const draftPrompt = panel ? 'Draft a search to break down this tile by device' : 'Draft SPL for failed logins by hour';
    const draft = iseAuth ? 'Which ISE devices had the most failed logins?' : draftPrompt;
    const find = 'Find a search for WAN packet loss';
    const starters = [
        { label: draft, icon: <TerminalConsole />, prompt: iseAuth ? draft : `${draft}.` },
        ...(panel ? [{ label: `Explain ${panel.title}`, icon: <ChartLine />, prompt: 'Explain this tile and its output fields.' }] : []),
        ...(!panel && hasTiles ? [{ label: 'What does this workspace show?', icon: <ChartLine />, prompt: 'What does this workspace show?' }] : []),
        ...(historical ? [{ label: historical, icon: <ChartLine />, prompt: historical }] : []),
        { label: find, icon: <Magnifier />, prompt: `${find}.` },
    ];
    const examples = panel ? [
        'Explain this tile’s handling of missing values.',
        'Draft SPL to show this metric in 15-minute intervals.',
        'Explain this tile’s filters. Which events do they exclude?',
    ] : [
        'Is ACI fault volume unusual?',
        'Forecast average WAN packet loss.',
        'Check Spaces temperature with my saved model.',
        'Draft SPL to count ACI faults by fabric and severity.',
        'Draft SPL to rank Meraki networks by offline device count.',
        'Find a search for Catalyst Center device health.',
        'Draft SPL for the top 10 firewall destinations by blocked connection count.',
        'Find a search for Duo authentication failures.',
        'Draft SPL to chart average WAN packet loss by transport every 15 minutes.',
    ];
    return <Welcome aria-label="Suggested questions">
        <AskAiIcon size={36} />
        <h3>What would you like to explore?</h3>
        <p>{hasTiles ? 'Ask about a tile, find a saved search or draft SPL.' : 'Find a saved search or draft SPL.'}</p>
        <Stack style={{ gap: 12 }}>
            {starters.map(item => <CardAction key={item.label} disabled={disabled}
                onClick={() => ask(item.prompt)}>
                {item.icon} {item.label} <ArrowRight />
            </CardAction>)}
            <CollapsiblePanel appearance="subtle" inset={false} title="More examples">
                <Stack style={{ gap: 8 }}>
                    <small>Select a question to send it now.</small>
                    {!panel && exampleTile && <CardAction disabled={disabled}
                        onClick={() => ask('Explain this tile and its output fields.', undefined, exampleTile)}>
                        Explain {exampleTile.title}<ArrowRight />
                    </CardAction>}
                    {examples.map(prompt => <CardAction key={prompt} disabled={disabled} onClick={() => ask(prompt)}>
                        {prompt} <ArrowRight />
                    </CardAction>)}
                </Stack>
            </CollapsiblePanel>
            <TextAction onClick={guide}>Ask AI quick guide</TextAction>
        </Stack>
    </Welcome>;
}

// Offer refinements only for metrics the actual draft contains. The user
// always sees the full question that will be sent, including any threshold.
export function nextQuestion(turn: ChatTurn, draft: ChatTurn) {
    const spl = currentDraftSpl(draft) ?? '';
    const parts = stages(spl);
    const stats = parts.find(part => /^\|\s*stats\b/i.test(part));
    if (!stats || !/\bfail(?:ed|ures?)\b/i.test(spl.replace(/_/g, ' '))) {return undefined;}
    // A quoted value like "Failed_Attempts" is not a denominator. Follow
    // the actual count alias (e.g. total_auths) through subsequent commands.
    const attempts = stats.match(/\bcount\s+as\s+([a-z_]\w*)\b/i)?.[1];
    const rate = parts.map(part =>
        part.match(/^\|\s*eval\s+["']?([\w ]*(?:rate|pct|percentage)(?:\s*%)?)["']?\s*=/i)?.[1]
    ).find(Boolean);
    if (!rate) {return 'Include the failure rate too.';}
    if (!attempts) {return undefined;}
    const minimum = parts.some(part => /^\|\s*(?:where|search)\s/i.test(part)
        && new RegExp(`\\b${attempts}\\s*>=?\\s*\\d`, 'i').test(part));
    if (!minimum) {
        if (!turn.relatedDraftId) {return 'Why include total attempts?';}
        if (/device/i.test(stats)) {return 'Only include devices with at least 100 attempts.';}
    } else if (!parts.some(part => /^\|\s*sort\s/i.test(part) && part.toLowerCase().includes(rate.toLowerCase()))) {
        return 'Rank them by failure rate instead.';
    }
    return undefined;
}

export function History({ turns, back, view }: {
    turns: ChatTurn[]; back: () => void; view: (turn: ChatTurn) => void;
}) {
    return <Stack style={{ gap: 10 }}>
        <Row>
            <IconAction appearance="subtle" hideLabel label="Back to chat" data-history-back="" icon={<ArrowLeft />} onClick={back} />
            <h3 style={{ fontSize: 17, fontWeight: 600 }}>Conversation history</h3>
            <small style={{ marginInlineStart: 'auto' }}>{turns.length} questions</small>
        </Row>
        {turns.map((turn, index) => {
            const current = index === turns.length - 1;
            return <HistoryItem key={turn.id} aria-current={current} onClick={() => view(turn)}>
                <span>{turn.draftNumber ? <TerminalConsole /> : <BookOpen />}{describeTurn(turn)}
                    {current && <small>· Current</small>}<ChevronRight /></span>
                <span>{turn.question}</span>
                <small>{shortTitle(turn)}</small>
            </HistoryItem>;
        })}
    </Stack>;
}

type Tile = NonNullable<ChatTurn['panel']>;
interface SourcesProps {
    turn: ChatTurn;
    tiles?: readonly Tile[];
    reveal?: Reveal;
    searchbase: boolean;
    detailed?: boolean;
}

function SourceLink({ record, ambiguous, detailed }: { record: SearchbaseRecord; ambiguous?: boolean; detailed?: boolean }) {
    const target = splunkSearchbaseUrl(ambiguous ? undefined : record.id);
    const label = ambiguous ? 'Browse Searchbase' : 'Searchbase';
    if (detailed) {
        return <SourceCard to={target} openInNewContext>
            <span><FileText />{label}<ArrowSquareTopRight /></span>
            <strong>{record.searchName}</strong>
            <span>{ambiguous ? 'Several apps use this ID. Find the definition by name and app.' :
                [record.category, record.subCategory].filter(Boolean).join(' · ') || 'Cited search definition'}</span>
        </SourceCard>;
    }
    return <Link appearance="standalone" to={target} openInNewContext>
        <FileText /> {ambiguous ? `Browse Searchbase for ${record.searchName}` : record.searchName}
    </Link>;
}

export function sourceCount(turn: ChatTurn) {
    return (turn.panel ? 1 : turn.answer?.tiles?.length ?? 0) + Number(Boolean(turn.recommendation)) +
        (turn.investigation?.sources.length ?? 0);
}

export function Sources({ turn, tiles, reveal, searchbase, detailed }: SourcesProps) {
    const cited = turn.panel ? [turn.panel] : turn.answer?.tiles ?? [];
    const record = turn.recommendation;
    const hasReference = sourceCount(turn) > 0;
    if (!detailed && !hasReference && !turn.investigation) {return null;}
    return <>
        {detailed && <>
            <h3 style={{ fontSize: 20, fontWeight: 600 }}>What informed this draft</h3>
            <p>{hasReference ? 'These definitions and source names were available for the original draft. Event results stay in Splunk.'
                : 'No workspace tile or saved search was cited. Check the index and field names before running this draft.'}</p>
        </>}
        {cited.map(tile => {
            const visible = tiles?.find(item => item.id === tile.id && item.title === tile.title &&
                item.section === tile.section && (!turn.panel || item.spl === turn.panel.spl));
            if (!visible || !reveal) {return <small key={tile.id}>{tile.title}{!visible && ' · No longer visible'}</small>;}
            const label = `Show ${tile.title} in ${tile.section}`;
            if (detailed) {
                return <SourceCard key={tile.id} aria-label={label} onClick={() => reveal(visible)}>
                    <span><ChartLine />Workspace tile<ArrowSquareTopRight /></span>
                    <strong>{tile.title}</strong><span>{tile.section} · View the source tile in this workspace.</span>
                </SourceCard>;
            }
            return <TextAction key={tile.id} aria-label={label} onClick={() => reveal(visible)}><ChartLine />{tile.title}<ArrowRight /></TextAction>;
        })}
        {record && (searchbase ? <SourceLink record={record} ambiguous={turn.ambiguousSource} detailed={detailed} /> :
            <small>Searchbase example · {record.searchName}</small>)}
        <InvestigationInfo investigation={turn.investigation} />
    </>;
}

export function RelatedSearch({ turn, ask, actions }: { turn: ChatTurn; ask: Ask; actions: DraftActions }) {
    const record = turn.recommendation;
    if (record) {
        const searchUrl = /\$[\w.]+\$/.test(record.search) ? undefined
            : splunkSearchAppUrl(addLeadingSearchCommand(record.search), actions.range, record.dispatchContext);
        return <>
            <strong>{record.searchName}</strong>
            <Row>
                {searchUrl && <Link appearance="standalone" openInNewContext to={searchUrl}>
                    Open in Search
                </Link>}
                <Button appearance="secondary" label="Explain this search" disabled={actions.busy}
                    onClick={() => ask(`Explain the SPL for “${record.searchName}” and list its output fields.`, record.search)} />
            </Row>
            <CollapsiblePanel appearance="subtle" inset={false} title="View SPL">
                <SplViewer spl={record.search} label={`SPL for ${record.searchName}`} externalActions searchUrl={searchUrl} />
            </CollapsiblePanel>
        </>;
    }
    return turn.panel && !turn.draftNumber && !turn.relatedDraftId ? (
        <CollapsiblePanel appearance="subtle" inset={false} title={`Tile SPL · ${turn.panel.title}`}>
            <SplViewer spl={turn.panel.spl} label={`SPL for ${turn.panel.title}`} />
        </CollapsiblePanel>
    ) : null;
}
