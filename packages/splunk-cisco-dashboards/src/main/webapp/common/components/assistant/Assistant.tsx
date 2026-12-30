import React, { useLayoutEffect, useRef, useState } from 'react';
import Link from '@splunk/react-ui/Link';
import styled from 'styled-components';
import ArrowLeft from '@splunk/react-icons/ArrowLeft';
import ArrowRight from '@splunk/react-icons/ArrowRight';
import BookOpen from '@splunk/react-icons/BookOpen';
import ChevronRight from '@splunk/react-icons/ChevronRight';
import Clock from '@splunk/react-icons/Clock';
import LayersTriple from '@splunk/react-icons/LayersTriple';
import TerminalConsole from '@splunk/react-icons/TerminalConsole';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import TextArea from '@splunk/react-ui/TextArea';
import Message from '@splunk/react-ui/Message';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import AskAiIcon from '@/common/components/AskAiIcon';
import AskAiExplanation from '@/common/components/AskAiExplanation';
import AskAiSetup from '@/common/components/AskAiSetup';
import type { AskAiSettings, ToolkitConnection } from '@/common/services/askAiToolkit';
import { activeDraft, currentDraftSpl, currentExplanation, draftTitle, type ChatTurn } from './conversation';
import { Action, CardAction, Dialog, Ellipsis, Frame, Row, Stack, TextAction } from './surfaces';
import { Composer, Header, type PanelLayout } from './Chrome';
import { ConnectionDialog, ScopeDialog } from './Connection';
import { DraftButtons, DraftCode, DraftNotice, DraftSummary, DraftTabs, InvestigationInfo, type DraftActions } from './Draft';
import InlineSearch from './InlineSearch';
import { CompareDialog, DraftDialog } from './DraftDialogs';
import AnalysisCard from './AnalysisCard';
import { suggestion, topic } from './behavior';
import { History, nextQuestion, RelatedSearch, Sources, sourceCount, Starters, type Ask, type Reveal } from './Thread';

const Body = styled.div`
    flex: 1 1 0;
    overflow: auto;
    min-width: 0;
    position: relative;
    overscroll-behavior: contain;
    padding: 12px 18px 10px;
    scrollbar-gutter: auto;
    && pre {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    && p { font-size: inherit; }
    &&[data-wide="true"] { padding: 16px 21px 10px; }
    [data-ai-compact="true"] &&, [data-ai-compact="true"] &&[data-wide="true"] { padding-inline: 10px; }
`;

const Thread = styled(Stack)`
    gap: 13px;
    & article {
        padding: 0;
        background: transparent;
        margin: 0;
        display: grid;
        gap: 8px;
        grid-template-columns: minmax(0, 1fr);
    }
    & article[data-prior="true"] { color: var(--ai-muted); }
    & article > h3 {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        font-weight: 600;
        min-width: 0;
        color: var(--ai-text);
    }
    & article[data-wide="true"] > h3 {
        font-size: 20px;
        line-height: 26px;
        gap: 9px;
    }
    & article[data-wide="true"] {
        color: var(--ai-muted);
        gap: 12px;
    }
`;

const Question = styled.div`
    background: var(--ai-bubble);
    border-radius: 14px;
    justify-self: end;
    max-width: 92%;
    padding: 11px 14px;
    white-space: pre-wrap;
    font-weight: 500;
`;

const Earlier = styled(Row)`
    border-bottom: 1px solid var(--ai-rule);
    margin-bottom: 13px;
    padding-bottom: 13px;
    flex-wrap: nowrap;
    justify-content: space-between;
    & > button { flex-shrink: 0; }
    & > span {
        font-size: 12px;
        color: var(--ai-subtle);
    }
`;

const Suggestion = styled(CardAction)`
    && {
        min-height: 40px;
        padding: 8px 11px;
        background: var(--ai-soft);
        color: var(--ai-link);
        border-color: transparent;
    }
    &&:hover { border-color: currentColor; }
`;

function ChatClues({ value, save, close }: { value: string; save: (text: string) => void; close: () => void }) {
    const [text, setText] = useState(value);
    const tooLong = text.length > 1800;
    return <Dialog title="Chat clues" width={500} close={close}>
        <p>Keep field names, source details or sample SPL handy for follow-ups. For event searches, put each filter on its own line, such as <code>index=network</code>.</p>
        <ControlGroup label="Clues for this chat" error={tooLong} help={tooLong ? 'Shorten your clues to 1,800 characters.' : `${text.length} / 1,800 characters`}>
            <TextArea error={tooLong} rowsMin={4} rowsMax={9} value={text} onChange={(_, data) => setText(data.value)}
                onKeyDown={event => {
                    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        event.stopPropagation();
                        close();
                    }
                }} />
        </ControlGroup>
        <p>These clues go to the selected model with your next questions. Leave out secrets and raw events. New chat clears them.</p>
        <Row style={{ justifyContent: 'end' }}>
            {value && <Button appearance="subtle" label="Remove clues" onClick={() => save('')} />}
            <Button label="Cancel" onClick={close} />
            <Action appearance="primary" data-tone="primary" label="Pin clues" disabled={tooLong || !text.trim()} onClick={() => save(text.trim())} />
        </Row>
    </Dialog>;
}

type Overlay = { kind: 'guide' | 'clues' | 'models' | 'scope' | 'compare' | 'setup' | 'connections' | 'matches' }
    | { kind: 'new'; next?: string }
    | { kind: 'save' | 'edit' | 'view'; turn: ChatTurn };

interface Props {
    layout: PanelLayout;
    headingRef: React.Ref<HTMLHeadingElement>;
    focusComposer: () => void;
    close: () => void;
    context: string;
    tiles?: readonly NonNullable<ChatTurn['panel']>[];
    panel?: ChatTurn['panel'];
    range: string;
    choose: (tile?: ChatTurn['panel']) => void;
    reveal?: Reveal;
    settings: AskAiSettings;
    selectLocalModel: (id: string) => void;
    reasoning?: AskAiSettings['reasoning'];
    setReasoning: (value: NonNullable<AskAiSettings['reasoning']>) => void;
    connection: string;
    choices: ToolkitConnection[];
    needsChoice: boolean;
    clues: string;
    updateClues: (text: string) => void;
    reset: (next?: string) => void;
    refresh: (changed: boolean, writing?: Promise<void>) => void;
    form: React.ReactNode;
    send: React.ReactNode;
    ask: Ask;
    typing: boolean;
    turns: ChatTurn[];
    loading: boolean;
    activity: string;
    preview: string;
    feedback: React.ReactNode;
    failure: string;
    catalog: React.ReactNode;
    matches?: { count: number; content: React.ReactNode };
    actions: DraftActions;
}

export default function Assistant({
    layout, headingRef, focusComposer, close, context, panel, range, choose, reveal, tiles, settings, selectLocalModel, reasoning, setReasoning, connection, choices, needsChoice,
    clues, updateClues, reset, refresh, form, send, ask, typing, turns, loading, activity, preview, feedback, failure, catalog, matches, actions,
}: Props) {
    const [overlay, setDialog] = useState<Overlay>();
    const origin = useRef<HTMLElement | null>(null);
    const setOverlay = (value?: Overlay) => {
        if (value && !overlay && document.activeElement instanceof HTMLElement) {
            origin.current = document.activeElement;
        }
        setDialog(value);
    };
    // SUI returns focus on open -> closed. Our dialogs unmount on close
    // and the originating control can be replaced after a successful save.
    useLayoutEffect(() => {
        const button = origin.current;
        if (!overlay && button) {
            origin.current = null;
            if (button.isConnected && button !== document.body && !button.matches(':disabled, [aria-disabled="true"]')) {
                button.focus({ preventScroll: true });
            } else {
                focusComposer();
            }
        }
    }, [overlay, focusComposer]);
    const [history, setHistory] = useState(false);
    const nextFocus = useRef<string>();
    const switchHistory = (showHistory: boolean) => {
        nextFocus.current = showHistory ? '[data-history-back]' : '[data-history-open]';
        setHistory(showHistory);
    };
    const [initialTab, setInitialTab] = useState('draft');
    const body = useRef<HTMLDivElement>(null);
    const question = useRef<HTMLDivElement>(null);
    const turn = turns[turns.length - 1];
    const draft = activeDraft(turns);
    const previous = draft && [...turns].reverse().find(item => item.id < draft.id && item.draftNumber);
    const wide = layout.expanded && draft && !history;
    const metric = topic(panel?.title, turn?.question, turn?.recommendation?.searchName,
        turn?.answer?.search?.title, clues, panel?.spl, turn ? undefined : context,
        ...(turn || panel ? [] : (tiles ?? []).map(tile => tile.title)));
    const nextMode = turn?.analysis?.mode === 'forecast' ? 'compare' : 'anomaly';
    const follow = metric && suggestion(metric, turn?.analysis?.mode === 'anomaly' ? 'forecast' : nextMode);
    const cited = turn?.answer?.tiles?.[0];
    const citedTile = cited && tiles?.find(tile => tile.id === cited.id && tile.title === cited.title);
    const suggested = turn && draft && !typing ? nextQuestion(turn, draft) : undefined;
    const canSuggest = !typing && !actions.busy && !needsChoice && !suggested && !loading;
    const provider = settings.provider === 'toolkit' ? 'AI Toolkit' : 'Standalone AI';
    const name = settings.provider === 'toolkit' ? connection : settings.standaloneId;
    const selected = reasoning ? { name, provider, model: name.replace(/^ollama:/, ''), effort: reasoning }
        : choices.find(item => item.name === connection);
    const total = tiles?.length ?? 0;
    const sections = new Set(tiles?.map(item => item.section)).size;
    const scope = total ? `${total} ${total === 1 ? 'tile' : 'tiles'} ${sections === 1 ? 'in 1 section' : `across ${sections} sections`}` : 'No visible tiles';
    const earlier = turns.length - 2;
    const guide = () => setOverlay({ kind: 'guide' });
    const hide = () => setOverlay(undefined);
    const inspect = (tab: string) => {
        nextFocus.current = '[role="tab"][aria-selected="true"]';
        setInitialTab(tab);
        layout.setExpanded(true);
    };
    const clear = (next?: string) => {
        hide();
        setHistory(false);
        setInitialTab('draft');
        reset(next);
    };
    const show = (item: ChatTurn) => setOverlay({ kind: 'view', turn: item });
    const sources = (item: ChatTurn, detailed = false) => <Sources turn={item} tiles={tiles} reveal={reveal}
        searchbase={actions.searchbase} detailed={detailed} />;
    const buttons = draft && <DraftButtons turn={draft} actions={actions}
        save={() => setOverlay({ kind: 'save', turn: draft })} edit={() => setOverlay({ kind: 'edit', turn: draft })}
        explain={() => ask(`Explain the SPL for “${draftTitle(draft)}” and list its output fields.`, currentDraftSpl(draft))}
        compare={previous ? () => setOverlay({ kind: 'compare' }) : undefined}
        matches={matches && { count: matches.count, show: () => setOverlay({ kind: 'matches' }) }} />;

    useLayoutEffect(() => {
        setHistory(false);
        setInitialTab('draft');
    }, [turn?.id]);

    useLayoutEffect(() => {
        // Scroll only this panel, and only as far as the current question.
        // Long answers should start at the top, without scrolling the dashboard.
        const target = body.current;
        if (target) {
            target.scrollTop = history || wide ? 0 : Math.min(
                Math.max(0, (question.current?.offsetTop ?? 0) - 12),
                Math.max(0, target.scrollHeight - target.clientHeight),
            );
        }
        if (target && nextFocus.current) {
            const control = target.querySelector<HTMLElement>(nextFocus.current);
            nextFocus.current = undefined;
            if (control) {
                control.focus({ preventScroll: true });
                const region = target.getBoundingClientRect();
                const rect = control.getBoundingClientRect();
                if (rect.top < region.top + 6) {target.scrollTop += rect.top - region.top - 6;}
                else if (rect.bottom > region.bottom - 6) {target.scrollTop += rect.bottom - region.bottom + 6;}
            }
        }
    }, [history, wide, turn?.id, turn?.answer, turn?.modelFailed]);

    const notice = activity && <Row role="status" style={{ color: 'var(--ai-muted)', flexWrap: 'nowrap' }}>
        <AskAiIcon size={17} /><WaitSpinner screenReaderText={null} /><span>{activity}</span>
    </Row>;
    const explainTile = !history && turn && panel && !typing && !actions.busy && !draft && turn?.panel?.id !== panel.id;
    const adjustLayout = (expanded: boolean) => {
        setInitialTab('draft');
        setHistory(false);
        layout.setExpanded(expanded);
    };
    return <Frame className="scd-ask-ai" data-ai-compact={layout.width < 400} data-ai-small={layout.width < 316}>
        <Header guide={guide} headingRef={headingRef} layout={{ ...layout, setExpanded: adjustLayout }} close={close} busy={actions.busy} loading={loading}
            newChat={() => { if (turn || typing || clues) {setOverlay({ kind: 'new' });} else {clear();} }}
            configure={settings.writable ? () => setOverlay({ kind: 'setup' }) : undefined}
            tiles={tiles} panel={panel} context={context} range={range} choose={choose} />
        <Body ref={body} data-wide={Boolean(wide)}>
            <ScreenReaderContent role="status">{turn?.answer ? 'Ask AI reply ready.' : ''}</ScreenReaderContent>
            {!turn && <Starters exampleTile={tiles?.[0]} prompt={follow} guide={guide} panel={panel} hasTiles={Boolean(total)} disabled={typing || actions.busy || needsChoice} ask={ask} />}
            {history && <History turns={turns} back={() => switchHistory(false)} view={show} />}
            {!history && turn && <>
                {!wide && earlier > 0 && <Earlier>
                    <TextAction data-history-open="" onClick={() => switchHistory(true)}>
                        <Clock width={15} height={15} />{earlier} earlier {earlier === 1 ? 'exchange' : 'exchanges'}<ChevronRight width={13} height={13} />
                    </TextAction>
                    <Ellipsis title={turns[0].question}>{turns[0].question}</Ellipsis>
                </Earlier>}
                <Thread as="section" role="log" aria-label="Conversation" aria-live="off">
                    {turns.slice(wide ? -1 : -2).map(item => {
                        const latest = item.id === turn.id;
                        const text = currentExplanation(item);
                        return <React.Fragment key={item.id}>
                            <Question ref={latest ? question : undefined}><ScreenReaderContent>You</ScreenReaderContent>{item.question}</Question>
                            {item.answer && <article aria-label={latest ? 'Latest Ask AI reply' : 'Earlier Ask AI reply'}
                                data-prior={!latest} data-wide={Boolean(wide)}>
                                <h3 title={item.connectionLabel}><AskAiIcon size={wide ? 19 : 17} />
                                    {wide ? draftTitle(draft) : 'Ask AI'}</h3>
                                {!item.draftNumber && <RelatedSearch turn={item} ask={ask} actions={actions} />}
                                {item.answer.localExplanation && <small>The model didn’t return a usable answer. This explanation comes from the selected SPL.</small>}
                                <AskAiExplanation text={text || 'The SPL has changed. Ask AI to explain the updated draft.'}
                                    chart={text === item.answer.explanation ? item.answer.chart : undefined} />
                                {!latest && item.draftNumber && <TextAction onClick={() => show(item)}>
                                    <TerminalConsole width={15} height={15} />
                                    <Ellipsis>Draft {item.draftNumber} · {draftTitle(item)}</Ellipsis><ChevronRight width={14} height={14} />
                                </TextAction>}
                                {item.analysis && <AnalysisCard choice={item.analysis} />}
                                {!item.analysis && !item.draftNumber && !item.relatedDraftId && sources(item)}
                            </article>}
                            {item.modelFailed && <Message type="warning" role="alert">{latest ? failure : 'No answer for this question.'}</Message>}
                        </React.Fragment>;
                    })}
                    {loading && notice}
                    {loading && preview && <article aria-label="Answer in progress"><AskAiExplanation text={preview} /></article>}
                    {draft && <>
                        <DraftNotice turn={draft} actions={actions} />
                        {wide ? <DraftTabs key={draft.id} turn={draft} actions={actions} count={sourceCount(draft)}
                            sources={sources(draft, true)} initial={initialTab} edit={() => setOverlay({ kind: 'edit', turn: draft })} />
                            : <>
                                {turns.length === 1 ? <DraftCode turn={draft} actions={actions} expand={() => inspect('draft')} />
                                    : <DraftSummary turn={draft} expand={() => inspect('draft')} />}
                                {buttons}
                                {turns.length === 1 ? sources(draft) : <InvestigationInfo investigation={draft.investigation} />}
                            </>}
                        <InlineSearch onEdit={() => setOverlay({ kind: 'edit', turn: draft })}
                            key={JSON.stringify([draft.id, currentDraftSpl(draft), draft.investigation?.range, actions.range])}
                            spl={currentDraftSpl(draft)?.trim() ?? ''} title={draftTitle(draft)} disabled={actions.busy}
                            range={draft.investigation?.range ?? actions.range} target={actions.target} />
                    </>}
                    {!draft && catalog}
                    {canSuggest && !follow && citedTile && !panel && <Suggestion onClick={() => ask(
                        'Explain this tile and its output fields.', undefined, citedTile,
                    )}>Explain {citedTile.title}<ArrowRight /></Suggestion>}
                    {follow && canSuggest && !turns.some(item => item.question === follow) &&
                        <Suggestion onClick={() => ask(follow)}>{follow}<ArrowRight /></Suggestion>}
                </Thread>
            </>}
            {feedback}
        </Body>
        <Composer clueAction={<TextAction disabled={actions.busy} onClick={() => setOverlay({ kind: 'clues' })}>
            {clues ? 'Clues pinned' : 'Add clues'}
        </TextAction>} form={form} send={send} provider={provider} model={selected} name={name} busy={actions.busy}
            localModels={settings.localModels} selectLocalModel={selectLocalModel} reasoning={reasoning} setReasoning={setReasoning}
            needsChoice={needsChoice} failed={Boolean(turn?.modelFailed)} chooseModel={() => setOverlay({ kind: 'models' })}
            showScope={() => setOverlay({ kind: 'scope' })}>
            {!loading && notice}
            {history && <TextAction onClick={() => switchHistory(false)}><ArrowLeft />Back to latest reply</TextAction>}
            {wide && buttons}
            {!history && !wide && draft && suggested &&
                <Suggestion disabled={actions.busy} onClick={() => ask(suggested)}>{suggested}<ArrowRight /></Suggestion>}
            {!history && !wide && draft && !suggested && <Row>
                {previous && <Action appearance="subtle" data-tone="soft" icon={<LayersTriple />} label="Compare drafts"
                    onClick={() => setOverlay({ kind: 'compare' })} />}
                <Action appearance="subtle" data-tone="soft" icon={<BookOpen />} label="Explain SPL" onClick={() => inspect('explanation')} />
            </Row>}
            {explainTile && <Action appearance="subtle" data-tone="soft" label="Explain this tile" disabled={actions.busy}
                onClick={() => ask('Explain this tile and its output fields.')} />}
            {needsChoice && <Message type="warning">Choose an available model before sending.</Message>}
        </Composer>
        {overlay?.kind === 'guide' && <Dialog title="Ask AI quick guide" width={500} close={hide}>
            <Stack>
                <p><strong>Choose a focus.</strong> Ask about the workspace or select a tile and ask “How is this calculated?” Selecting an example sends it immediately.</p>
                <p><strong>Try a draft.</strong> Ask “Count ACI faults by fabric and severity.” Follow up in the same chat with “Show only critical faults.”</p>
                <p><strong>Keep context.</strong> Use Add clues to pin field names or filters. Leave out secrets and raw events. New chat clears clues and unsaved drafts.</p>
                <p><strong>Check history.</strong> Try “Is WAN packet loss unusual?” Review the scope, then select Run analysis. Results stay in Splunk.</p>
                <p><strong>Adjust reasoning.</strong> Select the model by the message box to see available options. Higher reasoning can take longer.</p>
                <p><strong>Review the SPL.</strong> Expand the draft to check its sources. Open in Search runs it. To keep it, choose Add to Searchbase, review the details and save.</p>
                <Link appearance="standalone" to="user_guide#ask-ai-quick-start" openInNewContext>View full guide</Link>
            </Stack>
        </Dialog>}
        {overlay?.kind === 'clues' && <ChatClues value={clues} close={hide} save={text => {updateClues(text); hide();}} />}
        {overlay?.kind === 'scope' && <ScopeDialog close={hide} context={context} panel={panel} range={range} scope={scope}
            connection={name} provider={provider} />}
        {overlay?.kind === 'models' && <ConnectionDialog reasoning={reasoning} setReasoning={setReasoning} close={hide} settings={settings} choices={choices} connection={name}
            manage={() => setOverlay({ kind: 'connections' })} select={next => {
                if (next === connection || actions.busy) {return;}
                if (turn || clues) {setOverlay({ kind: 'new', next });}
                else {clear(next);}
            }} />}
        {(overlay?.kind === 'setup' || overlay?.kind === 'connections') && settings.writable &&
            <AskAiSetup dialog={{ startAtConnections: overlay.kind === 'connections', close: (changed, writing) => {
                hide();
                refresh(changed, writing);
            } }} />}
        {overlay?.kind === 'new' && <Dialog close={hide} title="New chat" width={440}>
            <p>{overlay.next ? `Start a new chat with ${overlay.next}? This clears earlier messages, pinned clues and drafts. They won’t be sent to the new connection.`
                : 'Clear your questions, replies, pinned clues and unsaved drafts? Saved searches will remain in Searchbase.'}</p>
            <Row style={{ justifyContent: 'end' }}>
                <Button label="Cancel" onClick={hide} />
                <Action appearance="primary" data-tone="primary" label={overlay.next ? 'Switch and start new chat' : 'Clear conversation'}
                    onClick={() => clear(overlay.next)} />
            </Row>
        </Dialog>}
        {overlay?.kind === 'compare' && draft && previous && <CompareDialog previous={previous} current={draft} close={hide} />}
        {overlay?.kind === 'matches' && matches && <Dialog title={`Searchbase matches (${matches.count})`} width={640} close={hide}
            busy={actions.busy}>{matches.content}{feedback}</Dialog>}
        {overlay && 'turn' in overlay && <DraftDialog turn={turns.find(item => item.id === overlay.turn.id) ?? overlay.turn}
            mode={overlay.kind} range={overlay.turn.investigation?.scope.day ?? range} actions={actions} close={hide}
            related={!overlay.turn.draftNumber && <RelatedSearch turn={overlay.turn} ask={(...args) => {hide(); ask(...args);}} actions={actions} />} />}
    </Frame>;
}
