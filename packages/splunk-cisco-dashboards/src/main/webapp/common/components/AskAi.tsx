import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Button from '@splunk/react-ui/Button';
import Chip from '@splunk/react-ui/Chip';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Drawer from '@splunk/react-ui/Drawer';
import Heading from '@splunk/react-ui/Heading';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Resize from '@splunk/react-ui/Resize';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import TextArea from '@splunk/react-ui/TextArea';
import Tooltip from '@splunk/react-ui/Tooltip';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { variables } from '@splunk/themes';
import styled from 'styled-components';
import AskAiIcon from '@/common/components/AskAiIcon';
import AskAiExplanation from '@/common/components/AskAiExplanation';
import SearchbaseDrilldownGuidance from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { SplSyntax } from '@/common/components/SplSyntax';
import { WORKSPACE_ADD_HELP, type WorkspaceAddScope } from '@/common/components/workspace/workspaceAddHelp';
import { getCurrentSplunkUsername, userScopedStorageKey } from '@/common/config/insightsWorkspaces';
import { ArrowUp, Maximize2, Minimize2, Plus } from '@/common/icons/SuiIcon';
import { isSearchBaseInstalled } from '@/common/lib/searchbase';
import { splunkSearchAppUrl, splunkSearchbaseUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import {
    askAiSetupUrl, askAiIntent, askModel, askWorkspace, isWorkspaceQuestion, canValidateDraft, checkGeneratedDraft, createAskAiDraftId, draftNexusAccountCount, explainSimpleStats, getAskAiSettings, isNexusAccountCountQuestion,
    isTileExplanation, saveDraftToSearchbase, validateDraft,
    type AskAiSettings, type AssistantTurn, type AssistantPanel, type DraftCheck,
} from '@/common/services/askAiToolkit';
import { applyScope, discover, eventSearch, investigationScope, type Investigation } from '@/common/services/askInvestigation';
import { ASK_SEARCHBASE_QUESTION_LIMIT, rankAssistantSearchMatches, rankSearchbaseMatches } from '@/common/services/askSearchbase';
import { getSearchbaseCatalogue, type SearchbaseRecord } from '@/common/services/searchbaseCatalogue';

const Content = styled.div`
    display: grid;
    gap: ${variables.spacingMedium};
    min-width: 0;
`;

const SearchCard = styled.article`
    display: grid;
    gap: ${variables.spacingSmall};
    min-width: 0;
    padding: ${variables.spacingMedium};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    overflow-wrap: anywhere;

    p, pre { margin: 0; }

    pre {
        max-height: 14rem;
        overflow: auto;
        white-space: pre-wrap;
    }
`;

const SearchDetailsBody = styled.div`
    min-width: 0;
    padding: ${variables.spacingMedium};
    background: ${variables.backgroundColorSection};
    border-radius: ${variables.borderRadius};
`;

const ActionRow = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${variables.spacingSmall};
`;

const CatalogueTags = styled.ul`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall};
    padding: 0;
    margin: 0;
    list-style: none;

    li { min-width: 0; }
`;

const WorkspacePanel = styled.aside`
    display: flex;
    height: 100%;
    color: ${variables.contentColorDefault};
    outline: 1px solid ${variables.borderColorWeak};
    outline-offset: -1px;
    overflow-wrap: anywhere;
`;

// Long replies scroll inside the body without taking space from the controls.
const ChatBody = styled(Drawer.Body)`
    flex: 1 1 0;
    min-height: 0;

    /* Keep absolutely positioned screen-reader labels inside the transcript.
       Otherwise focusing a reply can scroll the outer Resize and hide Close. */
    position: relative;
`;

const DockBody = styled(ChatBody)`
    min-height: min(8rem, 30%);
    overscroll-behavior: contain;
`;

const DrawerStack = styled.div`
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    overflow: clip;
`;

const DrawerTitle = styled.div`
    flex: 1;
    min-width: 0;
    align-self: center;
    overflow-wrap: anywhere;

    h2 { margin: 0; }
    span {
        display: block;
        color: ${variables.contentColorMuted};
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
`;

const ChatComposer = styled.div`
    flex: 0 1 auto;
    min-height: 0;
    display: grid;
    gap: ${variables.spacingSmall};
    min-width: 0;
    padding: ${variables.spacingMedium};
    border-block-start: 1px solid ${variables.borderColorWeak};
    max-height: 50%;
    overflow-y: auto;

    & strong {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    box-sizing: border-box;
`;

const ModelChoice = styled.div`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    & > div { min-width: 0; }
    & small { display: block; font-size: inherit; color: ${variables.contentColorDefault}; }
    min-width: 0;
    max-width: 100%;
    margin-inline-end: auto;
    color: ${variables.contentColorMuted};
    overflow-wrap: anywhere;
    & > *, & button { max-width: 100%; }
`;

const ComposerActions = styled(ActionRow)`
    justify-content: flex-end;

    &:empty { display: none; }
`;

const ChatQuestion = styled.div`
    justify-self: end;
    max-width: 85%;
    padding: ${variables.spacingMedium};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    background: ${variables.backgroundColorPage};
    box-sizing: border-box;
    overflow-wrap: anywhere;

    p {
        margin: ${variables.spacingXSmall} 0 0;
        white-space: pre-wrap;
    }
`;

const ChatReply = styled(SearchCard)`
    border: 0;
    padding: ${variables.spacingXSmall} 0;
    line-height: ${variables.lineHeightNormal};
`;

const Transcript = styled.section`
    display: grid;
    gap: ${variables.spacingMedium};
`;

const ChatStarters = styled.section`
    display: grid;
    gap: ${variables.spacingSmall};
    min-width: 0;

    p { margin: 0; }
`;

const ContextBar = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: ${variables.spacingSmall} ${variables.spacingMedium};
    border-bottom: 1px solid ${variables.borderColorWeak};
    overflow: auto;
    max-height: 35%;
    dl { margin: 0; }
    dl > div {
        display: grid;
        grid-template-columns: 6.5em minmax(0, 1fr);
        gap: ${variables.spacingSmall};
        margin-block: ${variables.spacingXSmall};
    }
    dt { color: ${variables.contentColorMuted}; }
    dd { margin: 0; min-width: 0; }
    flex: 0 1 auto;
    box-sizing: border-box;

    p {
        border-top: 1px solid ${variables.borderColorWeak};
        padding-top: ${variables.spacingSmall};
        margin: ${variables.spacingSmall} 0 0;
    }
`;

const SearchStatus = styled.div`
    &:empty {
        position: absolute;
    }
`;

const ActivityStatus = styled(SearchStatus)`
    &:not(:empty) {
        display: flex;
        align-items: center;
        gap: ${variables.spacingSmall};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        background: ${variables.backgroundColorSection};
        border-radius: ${variables.borderRadius};

        > :first-child { flex-shrink: 0; }
        > span {
            min-width: 0;
            overflow-wrap: anywhere;
        }
    }

`;

const QUESTION_STORAGE_KEY = 'scd:ask-ai:question';
const SEARCHBASE_LISTING_URL = 'https://splunkbase.splunk.com/app/7188';
const RESULT_BATCH_SIZE = 5;
const FIND_SEARCHES_DELAY_MS = 350;
const CHAT_TURN_LIMIT = 12;

function readQuestion(): string {
    if (!getCurrentSplunkUsername()) {
        return '';
    }
    try {
        return window.sessionStorage.getItem(userScopedStorageKey(QUESTION_STORAGE_KEY))?.slice(0, ASK_SEARCHBASE_QUESTION_LIMIT) ?? '';
    } catch {
        return '';
    }
}

function rememberQuestion(question: string): void {
    if (!getCurrentSplunkUsername()) {
        return;
    }
    try {
        const key = userScopedStorageKey(QUESTION_STORAGE_KEY);
        if (question) {window.sessionStorage.setItem(key, question);}
        else {window.sessionStorage.removeItem(key);}
    } catch {
        // Search remains available when the browser blocks session storage.
    }
}

interface Destination {
    id: string;
    title: string;
    add: (record: SearchbaseRecord, scope: WorkspaceAddScope) => Promise<'added' | 'already-present'>;
}

interface AskAiProps {
    context: string;
    contextId?: string;
    dock?: HTMLElement | null;
    onReady?: (ready: boolean) => void;
    tileRequest?: { id: string; trigger: HTMLElement | null };
    onReveal?: (id: string) => boolean;
    range?: SplunkSearchTimeRange & { label?: string };
    panels?: readonly (AssistantPanel & { id: string })[];
    destinations?: readonly Destination[];
    canManageWorkspace?: boolean;
    showLabel?: boolean;
}

interface Result {
    question: string;
    records: SearchbaseRecord[];
    ambiguousIds: Set<string>;
    visibleCount: number;
}

function describeMatches(result: Result, canAskAi: boolean): string {
    const count = result.records.length;
    if (count === 0) {
        return `No close matches for “${result.question}”. Try a product name, metric, or data source.`;
    }
    if (canAskAi) {
        return `Showing ${result.visibleCount} of ${count} matches.`;
    }
    return `Showing ${result.visibleCount} of ${count} ${count === 1 ? 'match' : 'matches'} for “${result.question}”.`;
}

interface DraftReview {
    addingToSearchbase?: boolean;
    description?: string;
    category?: string;
    subCategory?: string;
    tags?: string;
    id?: string;
    validatedSpl?: string;
    editedSpl?: string;
    title?: string;
    saved?: SearchbaseRecord;
    error?: string;
    copyStatus?: string;
}

interface ChatTurn extends AssistantTurn {
    connectionLabel?: string;
    investigation?: Investigation;
    id: number;
    overview?: boolean;
    modelFailed?: 'timeout' | 'unreadable' | 'unavailable';
    check?: DraftCheck;
    panel?: AssistantPanel & { id: string };
    explanationSpl?: string;
    recommendation?: SearchbaseRecord;
    draftReview?: DraftReview;
}

function currentDraftSpl(turn: ChatTurn) {
    const review = turn.draftReview;
    return review?.saved?.search ?? review?.validatedSpl ?? review?.editedSpl ?? turn.answer?.search?.spl;
}

function currentExplanation(turn: ChatTurn) {
    const original = turn.answer?.search?.spl;
    const current = currentDraftSpl(turn);
    if (!original || current === undefined || addLeadingSearchCommand(original.trim()) === addLeadingSearchCommand(current.trim())) {
        return turn.answer?.explanation ?? '';
    }
    return explainSimpleStats(current) ?? '';
}

function conversationTurn(turn: ChatTurn): AssistantTurn {
    const draft = turn.answer?.search;
    if (!turn.answer || !draft) {
        // The active tile is supplied separately. Clearing it must also stop
        // follow-ups from selecting its SPL through the conversation history.
        return {
            question: turn.question,
            answer: turn.answer,
            recommendation: turn.recommendation && { search: turn.recommendation.search },
            explanationSpl: turn.panel ? undefined : turn.explanationSpl,
        };
    }
    return { question: turn.question, answer: {
        explanation: currentExplanation(turn),
        search: { title: turn.draftReview?.title ?? draft.title, spl: currentDraftSpl(turn) ?? draft.spl },
    } };
}

function draftMetadata(turn: ChatTurn) {
    const review = turn.draftReview;
    // A ranked match may share only a keyword. Inherit classification only
    // from the specific catalogue entry cited by the answer.
    const reference = turn.recommendation;
    return {
        description: review?.description ?? currentExplanation(turn),
        category: review?.category ?? (reference?.category.trim() || 'Custom'),
        subCategory: review?.subCategory ?? (reference?.subCategory.trim() || 'Search'),
        tags: review?.tags ?? [...new Set(['Ask AI', ...(reference?.tags ?? [])])].join(', '),
    };
}

const DEFAULT_WIDTH = 560;
const DOCK_WIDTH = 380;
const DOCK_MAX = 720;
const DOCK_THRESHOLD = 1100;
const WIDTH_KEY = 'scd:ask-ai:width';
const DOCK_WIDTH_KEY = 'scd:ask-ai:dock-width';

function readDrawerWidth(minimum: number, key: string): number {
    try {
        if (getCurrentSplunkUsername()) {
            const value = Number(window.localStorage.getItem(userScopedStorageKey(key)));
            if (Number.isSafeInteger(value) && value >= minimum) {return value;}
        }
    } catch {
        // Storage is optional in restricted browsers.
    }
    return minimum;
}

// Keep drag updates local so large conversations and SPL previews don't rerender.
function SearchDrawer({ open, close, trigger, title, context, children, dock, panelId, headingRef, headerAction }: {
    dock?: HTMLElement | null;
    panelId: string;
    headingRef: React.Ref<HTMLHeadingElement>;
    headerAction?: React.ReactNode;
    open: boolean;
    close: () => void;
    trigger: React.MutableRefObject<HTMLButtonElement | null>;
    title: string;
    context: string;
    children: React.ReactNode;
}) {
    const minimum = dock !== undefined ? DOCK_WIDTH : DEFAULT_WIDTH;
    const widthKey = dock !== undefined ? DOCK_WIDTH_KEY : WIDTH_KEY;
    const [preferred, setPreferred] = useState(() => readDrawerWidth(minimum, widthKey));
    const [viewport, setViewport] = useState(window.innerWidth);
    // Reserve room for the workspace on desktop. The slot floats on smaller screens.
    const limit = dock
        ? Math.min(DOCK_MAX, viewport >= DOCK_THRESHOLD ? viewport - (DOCK_THRESHOLD - DOCK_WIDTH) : viewport)
        : Math.max(DEFAULT_WIDTH, Math.floor(viewport * 0.8));
    const width = Math.min(preferred, limit, viewport);
    const canResize = limit > minimum;
    const description = useId();

    useEffect(() => {
        if (!open) {return undefined;}
        const shell = dock?.parentElement;
        const measure = () => setViewport(shell?.clientWidth || window.innerWidth);
        measure();
        const observer = shell && new ResizeObserver(measure);
        if (shell) {observer?.observe(shell);}
        window.addEventListener('resize', measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [open, dock]);

    // Only persist deliberate changes, never the clamp applied on smaller screens.
    const pendingWidth = useRef<number>();
    const saveWidth = useCallback(() => {
        const value = pendingWidth.current;
        pendingWidth.current = undefined;
        if (value === undefined || !getCurrentSplunkUsername()) {return;}
        try {
            const key = userScopedStorageKey(widthKey);
            if (value === minimum) {window.localStorage.removeItem(key);}
            else {window.localStorage.setItem(key, String(value));}
        } catch {
            // Keep the new width in memory even if persistence is blocked.
        }
    }, [minimum, widthKey]);
    useEffect(() => {
        if (!open) {return undefined;}
        window.addEventListener('mouseup', saveWidth);
        return () => {
            window.removeEventListener('mouseup', saveWidth);
            saveWidth();
        };
    }, [open, saveWidth]);

    const resize = (requested: number, dragging = false) => {
        const value = Math.max(minimum, Math.min(Math.round(requested), limit));
        setPreferred(value);
        pendingWidth.current = value;
        if (!dragging) {saveWidth();}
    };

    const WidthIcon = width === minimum ? Maximize2 : Minimize2;
    const header = <>
        {dock && <AskAiIcon />}
        <DrawerTitle>
            <Heading level={2} variant="title3" elementRef={headingRef} tabIndex={-1}>{title}</Heading>
            <span id={description} title={context}>{context}</span>
        </DrawerTitle>
        {headerAction}
        {canResize && <Button appearance="subtle"
            label={width === minimum ? 'Widen' : 'Reset width'}
            hideLabel={Boolean(dock)}
            icon={dock ? <WidthIcon aria-hidden="true" /> : undefined}
            onClick={() => resize(width === minimum ? Math.min(800, limit) : minimum)} />}
    </>;
    const content = (
        <Resize appearance="separator" resizeHandles={canResize ? ['w'] : []} keyIncrement={dock ? 24 : 32}
            style={{ height: '100%' }}
            onRequestResize={(event, size) => resize(size.width, event.type === 'mousemove')}>
            <DrawerStack>
                <Drawer.Header>{header}</Drawer.Header>
                {children}
            </DrawerStack>
        </Resize>
    );
    if (dock !== undefined) {
        if (!open || !dock) {return null;}
        return createPortal(
            <WorkspacePanel id={panelId} style={{ width }} aria-label={title} aria-describedby={description}
                onKeyDown={(event) => {
                    if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing &&
                        event.currentTarget.contains(event.target as Node)) {
                        event.stopPropagation();
                        close();
                    }
                }}>
                <Drawer open position="inline" width={`${width}px`} onRequestClose={close}>
                    {content}
                </Drawer>
            </WorkspacePanel>, dock,
        );
    }
    return (
        <Drawer open={open} onRequestClose={close} returnFocus={trigger} width={`${width}px`}
            aria-label={title} aria-describedby={description}>
            {content}
        </Drawer>
    );
}

export default function AskAi({
    context,
    contextId = context,
    dock,
    onReady,
    tileRequest,
    onReveal,
    panels,
    range,
    destinations,
    canManageWorkspace = false,
    showLabel = false,
}: AskAiProps) {
    const dockId = useId();
    const Body = dock ? DockBody : ChatBody;
    const panelHeading = useRef<HTMLHeadingElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const trigger = useRef<HTMLButtonElement | null>(null);
    const nextResultToFocus = useRef<number | null>(null);
    const pending = useRef<object | null>(null);
    const finderTimer = useRef<number>();
    const composing = useRef(false);
    const compositionEnter = useRef(false);
    const activeContext = useRef(contextId);
    const [open, setOpen] = useState(false);
    const [searchbaseInstalled, setSearchbaseInstalled] = useState<boolean | null>();
    const [question, setQuestion] = useState('');
    const [rememberedQuestion] = useState(readQuestion);
    const resumedQuestion = useRef(rememberedQuestion);
    const chatInput = useRef<HTMLTextAreaElement>(null);
    const finderInput = useRef<HTMLInputElement>(null);
    const transferFocus = useRef(false);
    const drawerContent = useRef<HTMLDivElement>(null);
    const latestChatQuestion = useRef<HTMLDivElement>(null);
    const modelWarning = useRef<HTMLDivElement>(null);
    const latestReplyHeading = useRef<HTMLHeadingElement>(null);
    const conversationSequence = useRef(0);
    const [result, setResult] = useState<Result | null>(null);
    const [focusTile, setFocusTile] = useState<ChatTurn['panel']>();
    const selectedPanel = focusTile && panels?.find(panel =>
        panel.id === focusTile.id && panel.title === focusTile.title &&
        panel.section === focusTile.section && panel.spl === focusTile.spl);
    const [preview, setPreview] = useState('');
    const [phase, setPhase] = useState<'discovery' | 'catalogue' | 'configuration' | 'model' | 'receiving' | 'checking' | 'repairing' | null>(null);
    const loading = phase !== null;
    const [classifications, setClassifications] = useState<Map<string, Set<string>>>(new Map());

    const [destinationId, setDestinationId] = useState('');
    const [adding, setAdding] = useState(false);
    const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

    const [settings, setSettings] = useState<AskAiSettings>();
    const [selection, setSelection] = useState('');
    const [confirmClear, setConfirmClear] = useState(false);
    const [switchTo, setSwitchTo] = useState('');
    const toolkit = settings?.provider === 'toolkit';
    const approvedNames = toolkit ? [settings.connection, ...(settings.additional ?? [])]
        .filter(name => !settings.available || settings.available.some(item => item.name === name)) : [];
    const connection = selection || settings?.connection || '';
    const currentModel = settings?.available?.find(item => item.name === connection);
    const modelChoices = approvedNames.map(name => settings?.available?.find(item => item.name === name)
        ?? { name, model: '', effort: '', provider: '' });
    // Each choice is an approved connection. Do not synthesize model parameters
    // or group unknown connections together when Toolkit metadata is unavailable.
    const family = (item: typeof modelChoices[number]) => item.model ? JSON.stringify([item.provider, item.model]) : item.name;
    const families = new Map<string, typeof modelChoices>();
    for (const item of modelChoices) {
        const key = family(item);
        families.set(key, [...(families.get(key) ?? []), item]);
    }
    const currentPreset = modelChoices.find(item => item.name === connection);
    const presets = currentPreset ? families.get(family(currentPreset)) ?? [] : [];
    const detail = toolkit ? [currentModel?.provider || 'AI Toolkit', connection, currentModel?.model, currentModel?.effort].filter(Boolean).join(' · ')
        : `Standalone AI · ${settings?.standaloneId}`;
    const needsChoice = toolkit && !approvedNames.includes(connection);
    const [conversation, setConversation] = useState<ChatTurn[]>([]);
    const reviewingClassification = open && conversation.some((turn) => turn.draftReview?.addingToSearchbase);
    useEffect(() => {
        if (!reviewingClassification) {
            return undefined;
        }
        let active = true;
        getSearchbaseCatalogue({ allApps: true, includeHidden: true }).then((records) => {
            const choices = new Map<string, Set<string>>();
            for (const record of records) {
                const category = record.category.trim();
                if (!category) {
                    continue;
                }
                const options = choices.get(category) ?? new Set<string>();
                if (record.subCategory.trim()) {options.add(record.subCategory.trim());}
                choices.set(category, options);
            }
            if (active) {setClassifications(choices);}
        }).catch(() => { /* The draft's existing classification remains available. */ });
        return () => { active = false; };
    }, [reviewingClassification]);
    const currentTurn = conversation[conversation.length - 1];
    const answer = currentTurn?.answer;
    const modelFailed = currentTurn?.modelFailed;
    const replyStatus = answer?.localExplanation ? 'Explanation ready from the selected SPL. The model did not return a usable answer.' : 'AI response ready.';
    let modelFailureMessage;
    if (currentTurn?.overview) {
        modelFailureMessage = 'Ask AI couldn’t summarize this workspace. Try again or ask for a Searchbase search.';
    } else if (currentTurn?.explanationSpl !== undefined) {
        modelFailureMessage = 'Ask AI couldn’t explain this SPL. Try again or review the original search.';
        if (modelFailed === 'timeout') {
            modelFailureMessage = 'The explanation timed out. Try again or review the original search.';
        } else if (modelFailed === 'unreadable') {
            modelFailureMessage = 'The model returned an empty or unreadable explanation. Try again or review the original search.';
        }
    } else if (result?.records.length) {
        modelFailureMessage = 'Ask AI couldn’t answer. Use the Searchbase matches below or try Ask AI again.';
    } else {
        modelFailureMessage = 'Ask AI couldn’t answer, and Searchbase found no close matches. Try a shorter question or a product name.';
    }

    const [showCatalogMatches, setShowCatalogMatches] = useState(false);
    const [draftOperation, setDraftOperation] = useState<'validate' | 'save' | null>(null);
    const draftBusy = draftOperation !== null;
    const drawerRevision = useRef(0);
    const returnFocusToAction = useRef<number | null>(null);
    const modelRequest = useRef<AbortController | null>(null);
    const canAskAi = Boolean(settings?.enabled && settings.canUseModel && (!toolkit || approvedNames.length));
    const settingsEnabled = useRef(false);
    const hasChat = useRef(false);
    useEffect(() => { hasChat.current = conversation.length > 0; }, [conversation]);
    useEffect(() => { settingsEnabled.current = canAskAi; onReady?.(canAskAi); }, [canAskAi, onReady]);
    const launcherLabel = canAskAi ? 'Ask AI' : 'Find searches';

    const cancelFinderTimer = useCallback(() => {
        window.clearTimeout(finderTimer.current);
        finderTimer.current = undefined;
    }, []);

    useEffect(() => cancelFinderTimer, [canAskAi, cancelFinderTimer]);

    useEffect(() => {
        if (open && canAskAi && currentTurn?.id !== undefined) {
            latestChatQuestion.current?.scrollIntoView({ block: 'nearest' });
        }
    }, [open, canAskAi, currentTurn?.id]);

    useEffect(() => {
        if (!open || !canAskAi || drawerContent.current?.contains(document.activeElement)) {
            return;
        }
        const viewport = drawerContent.current?.parentElement?.getBoundingClientRect();
        const questionBounds = latestChatQuestion.current?.getBoundingClientRect();
        if (!viewport || !questionBounds || questionBounds.bottom < viewport.top || questionBounds.top > viewport.bottom) {
            return;
        }
        if (answer) {
            const heading = latestReplyHeading.current;
            const replyBottom = heading?.parentElement?.getBoundingClientRect().bottom;
            if (replyBottom && replyBottom > viewport.bottom) {heading?.scrollIntoView({ block: 'start' });}
            return;
        }
        if (modelFailed) {modelWarning.current?.scrollIntoView({ block: 'nearest' });}
    }, [open, canAskAi, answer, modelFailed]);

    useEffect(() => {
        let active = true;
        let requestId = 0;
        const refresh = async (initial = false) => {
            requestId += 1;
            const id = requestId;
            const current = await getAskAiSettings().catch(() => undefined);
            if (active && current && requestId === id && (initial || (!hasChat.current && !pending.current))) {
                transferFocus.current = document.activeElement === finderInput.current;
                setSettings(current);
            }
        };
        void refresh(true);
        const returned = () => {
            if (!settingsEnabled.current || (!hasChat.current && !pending.current)) {void refresh();}
        };
        window.addEventListener('focus', returned);
        return () => {
            window.removeEventListener('focus', returned);
            active = false;
            pending.current = null;
            modelRequest.current?.abort();
        };
    }, []);

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        let active = true;
        void isSearchBaseInstalled().then((installed) => {
            if (active) {setSearchbaseInstalled(installed);}
        });
        return () => { active = false; };
    }, [open]);
    useEffect(() => {
        if (activeContext.current !== contextId) {
            pending.current = null;
            modelRequest.current?.abort();
            cancelFinderTimer();
            setPhase(null);
            setConversation([]);
            setSelection('');
            setConfirmClear(false);
            setSwitchTo('');
            setQuestion('');
            setFocusTile(undefined);
            setResult(null);
            setShowCatalogMatches(false);
        }
        activeContext.current = contextId;
        setDestinationId('');
        setFeedback(null);
    }, [contextId, cancelFinderTimer]);

    async function findMatches(query: string, useModel = false, selectedSpl?: string, focusedPanel = selectedPanel) {
        const submitted = query.trim();
        if (confirmClear || !submitted || pending.current || adding || draftBusy || composing.current) {
            return;
        }
        cancelFinderTimer();
        const request = {};
        pending.current = request;
        nextResultToFocus.current = null;
        if (useModel && canAskAi && (needsChoice || switchTo)) {
            pending.current = null;
            setFeedback({ error: true, text: 'Choose an available connection before sending.' });
            return;
        }
        const modelMode = useModel && canAskAi && settings && { ...settings, connection };
        if (modelMode) {
            conversationSequence.current += 1;
        }
        const turnId = modelMode ? conversationSequence.current : undefined;
        const retrying = currentTurn?.modelFailed && submitted === currentTurn.question &&
            currentTurn.panel?.id === focusedPanel?.id && currentTurn.panel?.spl === focusedPanel?.spl;
        const explicitSpl = selectedSpl ?? (retrying && !currentTurn.panel ? currentTurn.explanationSpl : undefined);
        const panel = explicitSpl === undefined ? focusedPanel : undefined;
        const overview = Boolean(modelMode && dock && !panel && !explicitSpl && panels &&
            isWorkspaceQuestion(submitted, currentTurn?.overview));
        setPreview('');
        if (overview && !panels?.length) {
            setFeedback({ error: true, text: 'No eligible tiles are visible. Return to the workspace or expand a section, then ask again.' });
            pending.current = null;
            return;
        }
        // Tile explanations already have the exact search. Skip catalog lookup
        // on the initial request and on retry, just as for an explicit draft.
        const explanationSpl = explicitSpl ?? (panel && isTileExplanation(submitted) ? panel.spl : undefined);
        if (modelMode && panel && JSON.stringify(panel.spl).length > 9000) {
            setFeedback({ text: 'This tile’s SPL is too long to send in full. Choose another tile or ask without a tile.', error: true });
            pending.current = null;
            return;
        }
        const controller = new AbortController();
        modelRequest.current = controller;
        const countNexusAccounts = Boolean(modelMode && explanationSpl === undefined && isNexusAccountCountQuestion(submitted));
        if (overview) {
            setPhase('model');
        } else if (countNexusAccounts) {
            setPhase('configuration');
        } else {
            setPhase(explanationSpl === undefined ? 'catalogue' : 'model');
        }
        if (explanationSpl === undefined) {
            setResult(null);
            setShowCatalogMatches(false);
        }
        setFeedback(null);
        if (turnId !== undefined) {
            setConversation((turns) => [
                ...(retrying ? turns.slice(0, -1) : turns),
                { id: turnId, question: submitted, explanationSpl, panel, overview,
                    connectionLabel: countNexusAccounts ? undefined : detail },
            ].slice(-CHAT_TURN_LIMIT));
            if (selectedSpl === undefined) {setQuestion('');}
            chatInput.current?.focus({ preventScroll: selectedSpl === undefined });
        } else {
            rememberQuestion(submitted);
        }
        try {
            if (overview && modelMode && panels) {
                try {
                    const response = await askWorkspace(
                        submitted, context, panels, range, conversation, modelMode,
                        AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
                        (text) => {
                            if (pending.current === request) {
                                setPreview(text);
                                setPhase('receiving');
                            }
                        },
                    );
                    if (pending.current === request) {
                        setConversation(turns => turns.map(turn => turn.id === turnId ? { ...turn, answer: response } : turn));
                    }
                } catch {
                    if (pending.current === request) {
                        setQuestion(typed => typed || submitted);
                        setConversation(turns => turns.map(turn => turn.id === turnId ? { ...turn, modelFailed: 'unavailable' } : turn));
                    }
                }
                return;
            }
            if (countNexusAccounts) {
                const response = await draftNexusAccountCount(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
                if (pending.current === request) {
                    setConversation((turns) => turns.map((turn) => turn.id === turnId
                        ? { ...turn, answer: response }
                        : turn));
                }
                return;
            }
            const catalogue = explanationSpl === undefined
                ? await getSearchbaseCatalogue({ allApps: true, includeHidden: true }).catch((error) => {
                    if (!modelMode) {throw error;}
                    if (pending.current === request) {
                        setFeedback({ error: true, text: 'Searchbase is unavailable. Ask AI will answer without catalog examples.' });
                    }
                    return [];
                })
                : [];
            if (pending.current === request) {
                const scope = modelMode && !panel && explanationSpl === undefined && askAiIntent(submitted) === 'draft'
                    ? investigationScope(submitted, currentTurn?.investigation?.scope) : undefined;
                const ranked = rankSearchbaseMatches(catalogue, submitted);
                const assistantMatches = modelMode ? rankAssistantSearchMatches(catalogue, scope?.topic ?? submitted) : undefined;
                const records = ranked.length ? ranked : assistantMatches?.matches ?? ranked;
                // Searchbase's editor route accepts a stanza ID without its owning app.
                const ownerById = new Map<string, string>();
                const ambiguousIds = new Set<string>();
                for (const { id, ownerApp } of catalogue) {
                    const firstOwner = ownerById.get(id);
                    if (firstOwner === undefined) {ownerById.set(id, ownerApp);}
                    else if (firstOwner !== ownerApp) {ambiguousIds.add(id);}
                }
                if (explanationSpl === undefined) {
                    setResult({ question: submitted, records, ambiguousIds, visibleCount: Math.min(RESULT_BATCH_SIZE, records.length) });
                }
                if (modelMode && turnId !== undefined && assistantMatches) {
                    try {
                        const examples = assistantMatches.examples.slice(0, conversation.length ? 3 : 5);
                        // Reserve context for the previous answer when refining a search.
                        const related = [...records, ...assistantMatches.examples, ...(scope ? [] : result?.records.slice(0, 2) ?? [])];
                        for (const record of related) {
                            if (examples.length === 5) {
                                break;
                            }
                            if (!examples.includes(record)) {examples.push(record);}
                        }
                        if (scope) {setPhase('discovery');}
                        const investigation = scope ? await discover(scope, catalogue, range, controller.signal, currentTurn?.investigation) : undefined;
                        if (pending.current !== request) {return;}
                        const eventBase = investigation && !investigation.problem ? eventSearch(investigation)?.search?.spl : undefined;
                        const scopedRange = investigation?.range ?? range;
                        setPhase('model');
                        const onPhase = (step: 'checking' | 'repairing' | 'receiving') => {
                            if (pending.current === request) {setPhase(step);}
                        };
                        const initial = investigation?.problem ? { explanation: investigation.problem } : await askModel(
                            submitted, examples, modelMode, conversation.map(conversationTurn),
                            AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
                            explanationSpl, { workspace: context, range: scopedRange, panel, eventBase, evidence: investigation && {
                                sourceHints: investigation.sourceHints, indexes: investigation.indexes, sourcetypes: investigation.types, fields: investigation.fields.slice(0, eventBase ? 100 : 45),
                                individualEvents: investigation.scope.events, filters: investigation.scope.filters,
                            } }, () => onPhase('receiving'),
                        ).catch((error) => {
                            if (!eventBase || controller.signal.aborted) {throw error;}
                            if (pending.current === request) {
                                setFeedback({ error: true, text: 'The model didn’t return field suggestions. Splunk source hints and your filters were used to build the event search.' });
                            }
                            return { explanation: '' };
                        });
                        if (pending.current !== request) {return;}
                        const scoped = investigation ? applyScope(initial, investigation) : initial;
                        const { answer: checked, check } = await checkGeneratedDraft(
                            scoped, submitted, modelMode, AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]), onPhase,
                        ).catch(() => ({ answer: scoped, check: 'unavailable' as const }));
                        const response = investigation && check === 'corrected' ? applyScope(checked, investigation) : checked;
                        if (pending.current !== request) {
                            return;
                        }
                        const recommendation = examples.find((record) =>
                            record.id === response.source?.id && record.ownerApp === response.source?.ownerApp);
                        if (recommendation) {
                            setResult((current) => {
                                if (!current) {
                                    return current;
                                }
                                const isRecommendation = ({ id, ownerApp }: SearchbaseRecord) =>
                                    id === recommendation.id && ownerApp === recommendation.ownerApp;
                                if (current.records.some(isRecommendation)) {
                                    return current;
                                }
                                return {
                                    ...current,
                                    records: [
                                        ...current.records.slice(0, current.visibleCount),
                                        recommendation,
                                        ...current.records.slice(current.visibleCount),
                                    ],
                                    visibleCount: current.visibleCount + 1,
                                };
                            });
                        }
                        setConversation((turns) => turns.map((turn) => turn.id === turnId
                            ? { ...turn, answer: response, investigation, check, recommendation }
                            : turn));
                    } catch (error) {
                        if (pending.current === request) {
                            setQuestion((typed) => typed || submitted);
                            let failure: ChatTurn['modelFailed'] = 'unavailable';
                            if (error instanceof Error && error.name === 'TimeoutError') {failure = 'timeout';}
                            if (error instanceof Error && error.name === 'UnreadableReply') {failure = 'unreadable';}
                            setConversation((turns) => turns.map((turn) => turn.id === turnId
                                ? { ...turn, modelFailed: failure }
                                : turn));
                            if (explanationSpl === undefined) {setShowCatalogMatches(records.length > 0);}
                        }
                    }
                }
            }
        } catch (error) {
            if (pending.current === request) {
                if (turnId !== undefined) {setQuestion((typed) => typed || submitted);}
                let text = 'Searchbase could not be loaded. Try again.';
                if (countNexusAccounts) {
                    text = error instanceof Error && error.name !== 'TimeoutError'
                        ? error.message : 'The Nexus Dashboard account list did not respond. Try again.';
                }
                setFeedback({ text, error: true });
            }
        } finally {
            if (pending.current === request) {
                modelRequest.current = null;
                pending.current = null;
                setPhase(null);
            }
        }
    }

    const destination = destinations?.find(({ id }) => id === destinationId);
    async function add(record: SearchbaseRecord, scope: WorkspaceAddScope) {
        if (!destination || adding || (scope === 'workspace' && !canManageWorkspace)) {
            return;
        }
        const targetContext = contextId;
        setAdding(true);
        setFeedback(null);
        try {
            const outcome = await destination.add(record, scope);
            if (activeContext.current === targetContext) {
                const visibility = scope === 'workspace' ? 'everyone' : 'you';
                const text = outcome === 'already-present'
                    ? `${record.searchName} is already in ${destination.title} for ${visibility}.`
                    : `Added ${record.searchName} to ${destination.title} for ${visibility}.`;
                setFeedback({ text });
            }
        } catch (error) {
            if (activeContext.current === targetContext) {
                const text = error instanceof Error ? error.message : `Could not add the search to ${destination.title}. Try again.`;
                setFeedback({ text, error: true });
            }
        } finally {
            setAdding(false);
        }
    }

    function updateDraftReview(turnId: number, review: DraftReview) {
        setConversation((turns) => turns.map((turn) => turn.id === turnId
            ? { ...turn, draftReview: { ...turn.draftReview, ...review } }
            : turn));
    }

    async function copyDraft(turnId: number, spl: string, button: HTMLElement) {
        try {
            const copied = await navigator.clipboard?.writeText(spl).then(() => true, () => false);
            if (!copied) {
                const previousFocus = document.activeElement;
                const field = document.createElement('textarea');
                field.value = spl;
                field.style.position = 'fixed';
                field.style.opacity = '0';
                button.parentElement?.appendChild(field);
                try {
                    field.select();
                    if (!document.execCommand('copy')) {
                        throw new Error('Copy failed');
                    }
                } finally {
                    field.remove();
                    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
                        previousFocus.focus({ preventScroll: true });
                    }
                }
            }
            updateDraftReview(turnId, { copyStatus: 'SPL copied.' });
        } catch {
            updateDraftReview(turnId, { copyStatus: 'Open View draft SPL to select and copy the query.' });
        }
    }

    async function reviewDraft(turn: ChatTurn, save: boolean, button: HTMLElement) {
        const reply = turn.answer;
        if (!reply?.search || draftBusy || loading || adding) {
            return;
        }
        const draft = {
            title: (turn.draftReview?.title ?? reply.search.title).trim(),
            spl: turn.draftReview?.validatedSpl ?? turn.draftReview?.editedSpl ?? reply.search.spl,
        };
        if (save) {setFeedback(null);}
        if (!draft.title || !draft.spl.trim()) {
            if (save) {setFeedback({ text: 'Enter a search name and SPL before saving.', error: true });}
            updateDraftReview(turn.id, { error: 'Enter a search name and SPL before continuing.' });
            return;
        }
        const requestDrawerRevision = drawerRevision.current;
        const actions = button.closest('[data-ask-ai-draft-card]');
        const actionsHadFocus = actions?.contains(document.activeElement);
        const signal = AbortSignal.timeout(20000);
        setDraftOperation(save ? 'save' : 'validate');
        updateDraftReview(turn.id, { error: undefined });
        try {
            let review: DraftReview;
            if (save) {
                const id = turn.draftReview?.id ?? createAskAiDraftId();
                const saved = await saveDraftToSearchbase(draft, id, {
                    ...draftMetadata(turn),
                    manuallyReviewed: turn.draftReview?.addingToSearchbase,
                }, signal, (spl) => {
                    if (spl !== undefined) {updateDraftReview(turn.id, { id, validatedSpl: spl });}
                    else if (!turn.draftReview?.id) {updateDraftReview(turn.id, { id: undefined });}
                });
                review = { saved };
                setResult((current) => {
                    if (!current) {return { question: turn.question, ambiguousIds: new Set(), records: [saved], visibleCount: 1 };}
                    if (current.records.some(({ id: recordId, ownerApp }) => recordId === saved.id && ownerApp === saved.ownerApp)) {
                        return current;
                    }
                    return {
                        ...current,
                        records: [
                            ...current.records.slice(0, current.visibleCount),
                            saved,
                            ...current.records.slice(current.visibleCount),
                        ],
                        visibleCount: current.visibleCount + 1,
                    };
                });
            } else {
                review = { validatedSpl: await validateDraft(draft.spl, signal) };
            }
            if (requestDrawerRevision === drawerRevision.current && actions?.isConnected &&
                (actions.contains(document.activeElement) || (actionsHadFocus && document.activeElement === document.body))) {
                returnFocusToAction.current = turn.id;
            }
            updateDraftReview(turn.id, review);
        } catch (error) {
            const reason = error instanceof Error ? error.message : 'The draft could not be checked.';
            updateDraftReview(turn.id, { error: reason });
            if (save && requestDrawerRevision === drawerRevision.current) {
                setFeedback({ text: `Save unconfirmed for “${draft.title}”. ${reason}`, error: true });
            }
        } finally {
            setDraftOperation(null);
        }
    }

    const stopRequest = () => {
        pending.current = null;
        modelRequest.current?.abort();
        modelRequest.current = null;
        setPhase(null);
        setQuestion((typed) => typed || currentTurn?.question || '');
        setConversation((turns) => turns.slice(0, -1));
        setShowCatalogMatches(Boolean(result?.records.length));
        chatInput.current?.focus({ preventScroll: true });
    };

    const clear = () => {
        setConfirmClear(false);
        setSwitchTo('');
        setFocusTile(undefined);
        cancelFinderTimer();
        pending.current = null;
        setPhase(null);
        resumedQuestion.current = '';
        nextResultToFocus.current = null;
        setQuestion('');
        setConversation([]);
        setShowCatalogMatches(false);
        setResult(null);
        setFeedback(null);
        if (!canAskAi) {rememberQuestion('');}
        chatInput.current?.focus({ preventScroll: true });
    };

    function updateQuestion(value: string) {
        setQuestion(value);
        if (canAskAi || composing.current) {
            return;
        }
        cancelFinderTimer();
        const submitted = value.trim();
        if (!submitted) {
            clear();
            return;
        }
        if (result?.question === submitted) {
            return;
        }
        // The catalogue request can be shared with other views. Ignore its old
        // result instead of aborting a fetch another view may still need.
        pending.current = null;
        setPhase(null);
        setResult(null);
        setFeedback(null);
        finderTimer.current = window.setTimeout(() => {
            void findMatches(submitted);
        }, FIND_SEARCHES_DELAY_MS);
    }

    const showMoreResults = () => {
        if (!result || result.visibleCount >= result.records.length) {
            return;
        }
        nextResultToFocus.current = result.visibleCount;
        setResult({ ...result, visibleCount: Math.min(result.visibleCount + RESULT_BATCH_SIZE, result.records.length) });
    };

    const focusComposer = useCallback(() => {
        const input = chatInput.current ?? finderInput.current;
        const target = input && !input.disabled && input.getAttribute('aria-disabled') !== 'true'
            ? input : panelHeading.current;
        target?.focus({ preventScroll: true });
    }, []);
    const handledRequest = useRef<AskAiProps['tileRequest']>();
    useEffect(() => {
        if (!tileRequest || handledRequest.current === tileRequest) {return;}
        handledRequest.current = tileRequest;
        const tile = panels?.find(({ id }) => id === tileRequest.id);
        if (!canAskAi || !tile) {return;}
        opener.current = tileRequest.trigger;
        setOpen(true);
        setFocusTile(tile);
        focusComposer();
    }, [tileRequest, panels, canAskAi, focusComposer]);

    useEffect(() => {
        if (focusTile && !selectedPanel) {setFocusTile(undefined);}
    }, [focusTile, selectedPanel]);

    useEffect(() => {
        if (!open || !dock) {return;}
        focusComposer();
    }, [open, dock, focusComposer]);

    useEffect(() => {
        if (canAskAi && transferFocus.current) {
            chatInput.current?.focus({ preventScroll: true });
        }
        transferFocus.current = false;
    }, [canAskAi]);

    const openDrawer = () => {
        opener.current = trigger.current;
        setOpen(true);
        if (canAskAi) {
            return;
        }
        const finderQuestion = question || resumedQuestion.current;
        resumedQuestion.current = '';
        if (finderQuestion.trim() && result?.question !== finderQuestion.trim()) {
            setQuestion(finderQuestion);
            void findMatches(finderQuestion);
        }
    };

    const dismiss = useCallback(() => {
        drawerRevision.current += 1;
        returnFocusToAction.current = null;
        cancelFinderTimer();
        composing.current = false;
        compositionEnter.current = false;
        if (!canAskAi) {
            pending.current = null;
            setPhase(null);
        }
        setConfirmClear(false);
        setOpen(false);
    }, [cancelFinderTimer, canAskAi]);

    // A keyboard user can tab out of the floating panel. Reveal a covered
    // dashboard control without moving focus back to the button that opened it.
    useEffect(() => {
        const shell = dock?.parentElement;
        if (!open || !shell || !dock) {return undefined;}
        const revealFocus = ({ target }: FocusEvent) => {
            if (shell.clientWidth < DOCK_THRESHOLD && target instanceof HTMLElement &&
                !dock.contains(target) && target.getBoundingClientRect().right > dock.getBoundingClientRect().left) {
                dismiss();
            }
        };
        shell.addEventListener('focusin', revealFocus);
        return () => shell.removeEventListener('focusin', revealFocus);
    }, [dock, open, dismiss]);

    const closeDrawer = () => {
        dismiss();
        if (!dock) {return;}
        const target = opener.current;
        if (target?.isConnected && !target.closest('[inert], [hidden], [aria-hidden="true"]')) {
            target.focus();
            if (document.activeElement === target) {return;}
        }
        trigger.current?.focus();
    };

    const askButtonLabel = modelFailed && question.trim() === currentTurn.question &&
        currentTurn.panel?.id === selectedPanel?.id && currentTurn.panel?.spl === selectedPanel?.spl
        ? 'Try Ask AI again'
        : 'Send';
    const sendAction = loading ? <Button appearance="secondary" label="Stop" onClick={stopRequest} /> :
        <Button appearance="primary" label={askButtonLabel}
            icon={dock && askButtonLabel === 'Send' ? <ArrowUp aria-hidden="true" /> : undefined}
            hideLabel={Boolean(dock && askButtonLabel === 'Send')}
            disabled={confirmClear || !question.trim() || adding || draftBusy || (canAskAi && (needsChoice || Boolean(switchTo)))}
            onClick={() => { void findMatches(question, true); }} />;
    const questionForm = (
        <form // eslint-disable-line jsx-a11y/no-noninteractive-element-interactions -- The form handles composition and Enter from either input.
            onSubmit={(event) => {
                event.preventDefault();
                if (!compositionEnter.current) {void findMatches(question, canAskAi);}
            }}
            onKeyDown={(event) => {
                // WebKit can end composition before the keydown that confirms it.
                compositionEnter.current = event.key === 'Enter' &&
                    (composing.current || event.nativeEvent.isComposing || event.keyCode === 229);
                if (canAskAi && event.target === chatInput.current && event.key === 'Enter' && !event.shiftKey && !compositionEnter.current) {
                    event.preventDefault();
                    void findMatches(question, true);
                }
            }}
            onKeyUp={() => { compositionEnter.current = false; }}
            onCompositionStart={() => {
                composing.current = true;
                cancelFinderTimer();
            }}
            onCompositionEnd={(event) => {
                composing.current = false;
                if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
                    updateQuestion(event.target.value);
                }
            }}
        >
            <ControlGroup hideLabel={Boolean(dock && canAskAi)} label={canAskAi ? 'Message Ask AI' : 'What are you looking for?'} help={canAskAi ? <>
                {!dock && !conversation.length && <>{settings?.provider === 'standalone' ? 'Standalone AI' : 'AI Toolkit'} receives your question, recent replies, workspace name, time range, selected definitions and relevant index, sourcetype and field names. Event results stay in Splunk.<br /></>}
                {(!dock || !conversation.length) && 'Enter to send. Shift+Enter for a new line.'}
            </> : 'Results update as you type. Try “WAN packet loss”.'}>
                {canAskAi ? (
                    <TextArea
                        inputRef={chatInput}
                        placeholder={selectedPanel ? `Ask about ${selectedPanel.title}…` : `Ask about ${context}…`}
                        endAdornment={dock && askButtonLabel === 'Send' ? sendAction : undefined}
                        rowsMin={dock ? 1 : 2}
                        rowsMax={4}
                        maxLength={ASK_SEARCHBASE_QUESTION_LIMIT}
                        value={question}
                        disabled={adding || draftBusy}
                        onChange={(_event, { value }) => updateQuestion(value)}
                    />
                ) : (
                    <Text
                        inputRef={finderInput}
                        maxLength={ASK_SEARCHBASE_QUESTION_LIMIT}
                        value={question}
                        disabled={adding || draftBusy ? 'dimmed' : false}
                        onChange={(_event, { value }) => updateQuestion(value)}
                    />
                )}
            </ControlGroup>
        </form>
    );

    const catalogResults = result && <>
        {!canAskAi && <Heading level={2} variant="title3">Searchbase matches</Heading>}
        <p>
            {describeMatches(result, canAskAi)}
        </p>
        {result.records.length > 0 && <p>Searches open with the time range <strong>{range?.label ?? 'Last 24 hours'}</strong>.</p>}
        {Boolean(result.records.length && destinations?.length) && (
            <ControlGroup label="Add to a workspace section">
                <Select value={destinationId} disabled={adding} onChange={(_event, { value }) => setDestinationId(String(value))}>
                    <Select.Option value="" label="Choose a section" />
                    {destinations?.map(({ id, title }) => <Select.Option key={id} value={id} label={title} />)}
                </Select>
            </ControlGroup>
        )}
        {result.records.slice(0, result.visibleCount).map((record, index) => {
            const categoryLabel = [record.category, record.subCategory].filter(Boolean).join(' · ');
            const needsInputs = /\$[\w.]+\$/.test(record.search);
            const ambiguous = result.ambiguousIds.has(record.id);
            const searchbaseLabel = ambiguous ? 'Browse Searchbase' : 'Open in Searchbase';
            return <SearchCard key={`${record.ownerApp}:${record.id}`}>
                <Heading level={3} variant="title4" tabIndex={-1} elementRef={(heading) => {
                    if (heading && nextResultToFocus.current === index) {
                        nextResultToFocus.current = null;
                        heading.focus();
                    }
                }}>{record.searchName}</Heading>
                {categoryLabel && <p>{categoryLabel}</p>}
                {needsInputs && <p>This search needs inputs from its original view.</p>}
                <ActionRow>
                    {!needsInputs && (
                        <Link appearance="standalone" openInNewContext
                            aria-label={`Open in Search: ${record.searchName} (opens in new window)`}
                            to={splunkSearchAppUrl(addLeadingSearchCommand(record.search), range, record.dispatchContext)}>
                            Open in Search
                        </Link>
                    )}
                    {searchbaseInstalled === true && (
                        <Tooltip content={ambiguous
                            ? 'This search ID exists in more than one app. Find it by name and app in Searchbase.'
                            : 'View this saved search and its details in the Searchbase app.'} wrapContent>
                            <Link appearance="standalone" openInNewContext
                                aria-label={`${searchbaseLabel}: ${record.searchName} (opens in new window)`}
                                to={splunkSearchbaseUrl(ambiguous ? undefined : record.id)}>
                                {searchbaseLabel}
                            </Link>
                        </Tooltip>
                    )}
                    {!needsInputs && destination && (
                        <ActionRow>
                            <Tooltip content={WORKSPACE_ADD_HELP.personal}>
                                <Button appearance="secondary" label="Add for me" disabled={adding}
                                    aria-label={`Add for me: ${record.searchName} to ${destination.title}`}
                                    onClick={() => { void add(record, 'personal'); }} />
                            </Tooltip>
                            {canManageWorkspace && (
                                <Tooltip content={WORKSPACE_ADD_HELP.workspace}>
                                    <Button appearance="secondary" label="Add for everyone" disabled={adding}
                                        aria-label={`Add for everyone: ${record.searchName} to ${destination.title}`}
                                        onClick={() => { void add(record, 'workspace'); }} />
                                </Tooltip>
                            )}
                        </ActionRow>
                    )}
                </ActionRow>
                <CollapsiblePanel appearance="subtle" title="Search details" inset={false}>
                    <SearchDetailsBody>
                        <SearchbaseDrilldownGuidance metadata={{ ...record, title: record.searchName }} appearance="inline" />
                        <CollapsiblePanel appearance="subtle" title="Search metadata" inset={false}>
                            <DefinitionList layout="stacked" groupSpacing={variables.spacingSmall}>
                                {record.tags.length > 0 && <DefinitionList.Term>Tags</DefinitionList.Term>}
                                {record.tags.length > 0 && (
                                    <DefinitionList.Description>
                                        <CatalogueTags role="list">
                                            {[...new Set(record.tags)].map(tag => <li key={tag}><Chip>{tag}</Chip></li>)}
                                        </CatalogueTags>
                                    </DefinitionList.Description>
                                )}
                                {record.defaultViz && <DefinitionList.Term>Default visualization</DefinitionList.Term>}
                                {record.defaultViz && <DefinitionList.Description>{record.defaultViz}</DefinitionList.Description>}
                                <DefinitionList.Term>Search ID</DefinitionList.Term>
                                <DefinitionList.Description><code>{record.id}</code></DefinitionList.Description>
                            </DefinitionList>
                        </CollapsiblePanel>
                    </SearchDetailsBody>
                </CollapsiblePanel>
                <CollapsiblePanel appearance="subtle" title="View SPL" inset={false}>
                    <pre tabIndex={0}><code><SplSyntax spl={record.search} /></code></pre>
                </CollapsiblePanel>
            </SearchCard>;
        })}
        {result.visibleCount < result.records.length && (
            <ActionRow>
                <Button appearance="secondary" label="Show more results" onClick={showMoreResults} />
            </ActionRow>
        )}
    </>;

    function renderReply(turn: ChatTurn, latest: boolean) {
        const reply = turn.answer;
        if (!reply) {
            return null;
        }
        const { search: draft } = reply;
        const explanation = currentExplanation(turn);
        const { recommendation, draftReview } = turn;
        const actionsDisabled = loading || adding || draftBusy;
        const editsLocked = actionsDisabled || Boolean(draftReview?.id);
        const draftSpl = currentDraftSpl(turn);
        const draftTitle = draftReview?.saved?.searchName ?? draftReview?.title ?? draft?.title ?? '';
        const canValidate = draftSpl !== undefined && canValidateDraft(draftSpl);
        const requiresManualReview = !canValidate && !draftReview?.saved;
        const viewLabel = draftReview?.saved ? 'View saved SPL' : 'View draft SPL';
        const explainLabel = draftReview?.saved ? 'Explain this search' : 'Explain this draft';

        const metadata = draftMetadata(turn);
        const categories = [...new Set([turn.recommendation?.category.trim() || 'Custom', metadata.category, ...classifications.keys()])].sort();
        const subCategories = [...new Set([metadata.subCategory, ...(classifications.get(metadata.category) ?? [])])].sort();
        const savedLink = draftReview?.saved && searchbaseInstalled === true
            ? splunkSearchbaseUrl(draftReview.saved.id, 'edit') : undefined;
        const focusAfterReview = (link: HTMLAnchorElement | HTMLButtonElement | null) => {
            if (link && returnFocusToAction.current === turn.id) {
                returnFocusToAction.current = null;
                link.focus();
            }
        };
        const draftFields = (
            <Content>
                <ControlGroup label="Search name">
                    <Text autoFocus={draftReview?.addingToSearchbase} value={draftTitle} maxLength={160} disabled={editsLocked}
                        onChange={(_, { value }) => updateDraftReview(turn.id, { title: value, error: undefined })} />
                </ControlGroup>
                {draftReview?.addingToSearchbase && (
                    <ControlGroup label="Description">
                        <TextArea value={metadata.description} rowsMin={2} rowsMax={4} disabled={editsLocked}
                            onChange={(_, { value }) => updateDraftReview(turn.id, { description: value })} />
                    </ControlGroup>
                )}
                <ControlGroup label="Search SPL">
                    <TextArea value={draftSpl} rowsMin={3} rowsMax={9} disabled={editsLocked}
                        spellCheck={false} autoCorrect="off" autoCapitalize="off"
                        onChange={(_, { value }) => updateDraftReview(turn.id, {
                            editedSpl: value, validatedSpl: undefined, error: undefined, copyStatus: undefined,
                        })} />
                </ControlGroup>
            </Content>
        );

        const syntax = draftReview?.editedSpl === undefined ? turn.check : undefined;
        let draftStatus;
        if (draftReview?.saved) {
            draftStatus = `Saved “${draftTitle}” to Searchbase.`;
        } else if (draftReview?.validatedSpl) {
            draftStatus = 'SPL syntax validated';
        } else if (syntax === 'corrected') {
            draftStatus = 'AI corrected the draft. Splunk accepted the syntax. Review before running.';
        } else if (syntax === 'valid') {
            draftStatus = 'Splunk accepted the syntax. Review the draft before running.';
        } else if (syntax === 'invalid') {
            draftStatus = 'Splunk rejected the syntax. Edit the draft before running.';
        } else if (syntax === 'unavailable') {
            draftStatus = 'Couldn’t check the syntax. Try Validate SPL or review the draft manually.';
        } else if (canValidate) {
            draftStatus = 'Draft SPL';
        } else {
            draftStatus = 'Draft SPL requires manual review';
        }
        return (
            <ChatReply aria-label={latest ? 'Latest Ask AI reply' : 'Earlier Ask AI reply'}
                data-ask-ai-draft-card={draft ? '' : undefined}>
                <Heading level={2} variant="title4" tabIndex={latest ? -1 : undefined}
                    elementRef={latest ? latestReplyHeading : undefined}>
                    Ask AI{latest && <ScreenReaderContent> latest reply</ScreenReaderContent>}
                    {turn.connectionLabel && !turn.investigation?.problem && !reply.localExplanation && <Tooltip content={turn.connectionLabel} wrapContent />}
                </Heading>
                {draft && draftSpl !== undefined ? (
                    <>
                        <Heading level={3} variant="title4">{draftTitle || 'Draft search'}</Heading>
                        <p role="status">
                            {draftStatus}{turn.investigation?.range && ` · ${turn.investigation.scope.day ?? turn.investigation.range.earliest} (Splunk time)`}
                        </p>
                        <ActionRow>
                            {savedLink && (
                                <Link appearance="standalone" openInNewContext elementRef={focusAfterReview} to={savedLink}>
                                    Open in Searchbase
                                </Link>
                            )}
                            <Link appearance="standalone" openInNewContext
                                elementRef={savedLink ? undefined : focusAfterReview}
                                to={splunkSearchAppUrl(addLeadingSearchCommand(draftSpl),
                                    turn.investigation?.range ?? range, draftReview?.saved?.dispatchContext ?? (requiresManualReview ? 'search' : undefined))}>
                                Open in Search
                            </Link>
                            {canValidate && syntax !== 'valid' && syntax !== 'corrected' && !draftReview?.validatedSpl && !draftReview?.saved && (
                                <Button label="Validate SPL" disabled={actionsDisabled}
                                    onClick={(event) => { void reviewDraft(turn, false, event.currentTarget); }} />
                            )}
                            {!draftReview?.saved && (
                                <Button appearance="secondary" label="Copy SPL"
                                    aria-label={`Copy SPL for ${draftTitle}`}
                                    onClick={(event) => { void copyDraft(turn.id, draftSpl, event.currentTarget); }} />
                            )}
                            {!draftReview?.saved && settings?.writable && !draftReview?.addingToSearchbase && (
                                <Button appearance="secondary" label="Add to Searchbase" disabled={actionsDisabled}
                                    onClick={() => { setFeedback(null); updateDraftReview(turn.id, { addingToSearchbase: true }); }} />
                            )}
                            <Button appearance="secondary" label={explainLabel} aria-label={`${explainLabel} for ${draftTitle}`}
                                disabled={actionsDisabled}
                                onClick={() => {
                                    const prompt = `Explain the SPL for “${draftTitle}” and list its output fields.`;
                                    void findMatches(prompt, true, draftSpl);
                                }} />
                        </ActionRow>
                        {requiresManualReview && (
                            <p>Review the draft SPL before opening it. Check the time range and filters in Search.</p>
                        )}
                        <SearchStatus role="status">{draftReview?.copyStatus}</SearchStatus>
                        {draftReview?.error && <Message type="error" role="alert">{draftReview.error}</Message>}
                        {draftReview?.id && !draftReview.saved && !draftBusy && (
                            <p>Retry Save to Searchbase to confirm the previous attempt before editing.</p>
                        )}
                        <CollapsiblePanel key={viewLabel} appearance="subtle" inset={false}
                            title={<>{viewLabel}<ScreenReaderContent> for {draftTitle}</ScreenReaderContent></>}>
                            <pre tabIndex={0} aria-label={draftReview?.saved ? 'Saved search SPL' : 'Draft SPL'}>
                                <code><SplSyntax spl={draftSpl} /></code>
                            </pre>
                        </CollapsiblePanel>
                        {!draftReview?.saved && (draftReview?.addingToSearchbase ? (
                            <Content>
                                <Heading level={4} variant="title4">Review before adding to Searchbase</Heading>
                                <p>Your draft is ready. Select Save to Searchbase to create the search.</p>
                                {draftFields}
                                <CollapsiblePanel appearance="subtle" inset={false} title="Classification">
                                    <Content>
                                        <ControlGroup label="Category">
                                            <Select value={metadata.category} disabled={editsLocked}
                                                onChange={(_, { value }) => {
                                                    const category = String(value);
                                                    const options = classifications.get(category);
                                                    const subCategory = options?.has(metadata.subCategory)
                                                        ? metadata.subCategory : [...(options ?? [])].sort()[0] ?? 'Search';
                                                    updateDraftReview(turn.id, { category, subCategory });
                                                }}>
                                                {categories.map((option) => <Select.Option key={option} value={option} label={option} />)}
                                            </Select>
                                        </ControlGroup>
                                        <ControlGroup label="Sub-category">
                                            <Select value={metadata.subCategory} disabled={editsLocked}
                                                onChange={(_, { value }) => updateDraftReview(turn.id, { subCategory: String(value) })}>
                                                {subCategories.map((option) => <Select.Option key={option} value={option} label={option} />)}
                                            </Select>
                                        </ControlGroup>
                                        <ControlGroup label="Tags" help="Separate tags with commas.">
                                            <Text value={metadata.tags} disabled={editsLocked}
                                                onChange={(_, { value }) => updateDraftReview(turn.id, { tags: value })} />
                                        </ControlGroup>
                                    </Content>
                                </CollapsiblePanel>
                                <ActionRow>
                                    <Button label="Save to Searchbase" disabled={actionsDisabled}
                                        onClick={(event) => { void reviewDraft(turn, true, event.currentTarget); }} />
                                    <Button label="Cancel" disabled={editsLocked}
                                        onClick={() => updateDraftReview(turn.id, { addingToSearchbase: false })} />
                                </ActionRow>
                            </Content>
                        ) : (
                            <CollapsiblePanel appearance="subtle" inset={false}
                                title={<>Edit draft<ScreenReaderContent> for {draftTitle}</ScreenReaderContent></>}>
                                {draftFields}
                            </CollapsiblePanel>
                        ))}
                    </>
                ) : recommendation && (
                    <>
                        <Heading level={3} variant="title4">{recommendation.searchName}</Heading>
                        <ActionRow>
                            {!/\$[\w.]+\$/.test(recommendation.search) && (
                                <Link appearance="standalone" openInNewContext
                                    to={splunkSearchAppUrl(addLeadingSearchCommand(recommendation.search), range, recommendation.dispatchContext)}>
                                    Open in Search
                                </Link>
                            )}
                            <Button appearance="secondary" label="Explain this search" disabled={actionsDisabled}
                                onClick={() => {
                                    const prompt = `Explain the SPL for “${recommendation.searchName}” and list its output fields.`;
                                    void findMatches(prompt.slice(0, ASK_SEARCHBASE_QUESTION_LIMIT), true, recommendation.search);
                                }} />
                        </ActionRow>
                        <CollapsiblePanel appearance="subtle" inset={false}
                            title={<>View SPL<ScreenReaderContent> for {recommendation.searchName}</ScreenReaderContent></>}>
                            <pre tabIndex={0} aria-label={`SPL for ${recommendation.searchName}`}>
                                <code><SplSyntax spl={recommendation.search} /></code>
                            </pre>
                        </CollapsiblePanel>
                    </>
                )}
                {turn.panel && !draft && !recommendation && (
                    <CollapsiblePanel appearance="subtle" inset={false} title={`Tile SPL · ${turn.panel.title}`}>
                        <pre tabIndex={0}><code><SplSyntax spl={turn.panel.spl} /></code></pre>
                    </CollapsiblePanel>
                )}
                {draft && recommendation && !draftReview?.saved && (
                    <p>Searchbase example · {recommendation.searchName}</p>
                )}
                {reply.localExplanation && <p>The model didn’t return a usable answer. This explanation comes from the selected SPL.</p>}
                <AskAiExplanation
                    text={explanation || 'The SPL has changed. Use the explain action for an updated explanation.'}
                    chart={explanation === reply.explanation ? reply.chart : undefined}
                />
                {onReveal && (turn.panel || reply.tiles?.length) ? (
                    <ActionRow>
                        <strong>On this workspace</strong>
                        {(turn.panel ? [turn.panel] : reply.tiles ?? []).map(tile => {
                            const visible = panels?.find(item => item.id === tile.id && item.title === tile.title &&
                                item.section === tile.section && (!turn.panel || item.spl === turn.panel.spl));
                            if (!visible) {return <span key={tile.id}>{tile.title} · No longer visible</span>;}
                            return <Button key={tile.id} appearance="secondary" label={tile.title}
                                aria-label={`Show ${tile.title} in ${tile.section}`}
                                onClick={() => {
                                    if (onReveal(tile.id)) {
                                        setFocusTile(visible);
                                        if (dock?.parentElement && dock.parentElement.clientWidth < DOCK_THRESHOLD) {
                                            dismiss();
                                        }
                                    } else {
                                        setFeedback({ error: true, text: 'This tile is no longer visible.' });
                                    }
                                }} />;
                        })}
                    </ActionRow>
                ) : null}
                {turn.investigation && (
                    <CollapsiblePanel appearance="subtle" inset={false} title={turn.investigation.sourceHints?.length
                        ? 'Sources and checks · MCP sourcetypes used' : 'Sources and checks'}>
                        <p>Shared definitions suggest possible sources. Field names come from a sample of up to 100 events. The draft has not run.</p>
                        {turn.investigation.sources.map(name => <p key={name}>{name}</p>)}
                        <p>Indexes · {turn.investigation.indexes.join(', ') || 'Unconfirmed'}</p>
                        <p>Sourcetypes · {turn.investigation.types.join(', ') || 'Unconfirmed'}</p>
                        <p>Sampled fields · {turn.investigation.fields.join(', ') || 'Unconfirmed'}</p>
                        {turn.investigation.notes.map(note => <p key={note}>{note}</p>)}
                    </CollapsiblePanel>
                )}
            </ChatReply>
        );
    }

    let activity = '';
    if (draftOperation === 'validate') {activity = 'Checking SPL syntax…';}
    if (draftOperation === 'save') {activity = 'Saving the search to Searchbase…';}
    if (phase === 'discovery') {activity = 'Checking shared searches, dashboards and field names in Splunk…';}
    if (phase === 'catalogue') {activity = 'Looking for Searchbase matches…';}
    if (phase === 'configuration') {activity = 'Checking configured Nexus Dashboard accounts…';}
    if (phase === 'receiving') {activity = 'Receiving the answer from Standalone AI…';}
    if (phase === 'checking') {activity = 'Checking draft syntax in Splunk…';}
    if (phase === 'repairing') {activity = 'Splunk rejected the syntax. Asking the model for one correction…';}
    if (phase === 'model') {
        if (currentTurn?.overview) {
            activity = 'Thinking about this workspace…';
        } else if (currentTurn?.explanationSpl !== undefined) {
            activity = 'Explaining the selected SPL…';
        } else {
            activity = result?.records.length
                ? 'Searchbase matches are ready. Waiting for the model’s answer…'
                : 'Waiting for the model’s answer…';
        }
    }
    const feedbackMessage = feedback && (
        <Message type={feedback.error ? 'error' : 'success'} role={feedback.error ? 'alert' : 'status'}>
            {feedback.text}
        </Message>
    );

    const tileCount = panels?.length ?? 0;
    const sectionCount = new Set(panels?.map(panel => panel.section)).size;
    const tileSummary = tileCount
        ? `${tileCount} ${tileCount === 1 ? 'tile' : 'tiles'} ${sectionCount === 1 ? 'in 1 section' : `across ${sectionCount} sections`}`
        : 'No visible tiles';
    const tileSelect = panels && panels.length > 0 && (
        <ControlGroup label="Ask about a visible tile (optional)" hideLabel={Boolean(dock)}
            help={dock ? undefined : 'The model receives the tile’s SPL, without its results.'}>
            <Select value={selectedPanel?.id || ''} disabled={loading}
                onChange={(_, { value }) => setFocusTile(panels.find(panel => panel.id === value))}>
                <Select.Option value="" label={dock
                    ? `Workspace · ${panels.length} available ${panels.length === 1 ? 'tile' : 'tiles'}`
                    : 'No tile selected'} />
                {panels.map(panel => <Select.Option key={panel.id} value={panel.id}
                    label={`${panel.section} · ${panel.title}`} />)}
            </Select>
        </ControlGroup>
    );
    const suggestionsDisabled = Boolean(question.trim()) || loading || adding || draftBusy;
    const explainTile = <Button appearance="secondary" label="Explain this tile" disabled={suggestionsDisabled}
        onClick={() => { void findMatches('Explain this tile and its output fields.', true); }} />;
    const selectConnection = (next: string) => {
        if (!approvedNames.includes(next) || next === connection || loading || adding || draftBusy) {return;}
        if (conversation.length) {setSwitchTo(next);}
        else {setSelection(next);}
        setFeedback(null);
    };
    const pickerDisabled = loading || adding || draftBusy || reviewingClassification;
    const connectionPicker = <>
        {toolkit ? <>
            <div>
                <small>Model</small>
                <Select inline labelText="Model" value={currentPreset ? family(currentPreset) : ''}
                    disabled={pickerDisabled} placeholder="Choose a model" toggleContent="optionLabel"
                    onChange={(_, data) => {
                        const options = families.get(String(data.value));
                        const match = options?.find(item => item.effort === currentPreset?.effort) ?? options?.[0];
                        if (match) {selectConnection(match.name);}
                    }}>
                    {[...families].map(([key, options]) => {
                        const first = options[0];
                        return <Select.Option key={key} value={key} label={first.model || first.name}
                            description={[first.provider, ...options.map(item => item.name)].filter(Boolean).join(' · ')}
                            descriptionPosition="bottom" />;
                    })}
                </Select>
            </div>
            <div>
                <small>Reasoning</small>
                <Select inline labelText="Reasoning" value={currentPreset?.name ?? ''} disabled={pickerDisabled || !currentPreset}
                    placeholder="Choose a model" toggleContent="optionLabel"
                    onChange={(_, data) => selectConnection(String(data.value))}>
                    {presets.map(item => {
                        const duplicate = presets.some(other => other.name !== item.name && other.effort === item.effort);
                        const level = item.effort || 'Connection default';
                        return <Select.Option key={item.name} value={item.name}
                            label={duplicate ? `${level} · ${item.name}` : level}
                            description={`${item.name}${item.name === settings.connection ? ' · Default' : ''}`}
                            descriptionPosition="bottom" />;
                    })}
                </Select>
            </div>
        </> : <div><small>Model</small>{settings?.standaloneId}</div>}
        <Tooltip content={detail} wrapContent />
    </>;
    const composer = (
        <ChatComposer>
            <ActivityStatus role="status">
                {activity && <>
                    <WaitSpinner screenReaderText={null} />
                    <span>{activity}</span>
                </>}
            </ActivityStatus>
            {feedbackMessage}
            {selectedPanel && conversation.length > 0 && <ActionRow>
                {dock ? explainTile : <strong>Tile · {selectedPanel.title}</strong>}
                <Button appearance="subtle" label="Clear tile" disabled={loading} onClick={() => { setFocusTile(undefined); focusComposer(); }} />
            </ActionRow>}
            {questionForm}
            {switchTo || confirmClear ? <div>
                <p role="status">{switchTo ? `Start a new chat with ${switchTo}? This clears earlier messages and drafts. They won’t be sent to the new connection.`
                    : `Clear ${conversation.length} question${conversation.length === 1 ? '' : 's'}, replies and unsaved drafts? Saved searches will remain in Searchbase.`}</p>
                <ActionRow>
                    <Button label={switchTo ? 'Switch and start new chat' : 'Clear conversation'} disabled={adding || draftBusy || loading} appearance="primary" onClick={() => {
                        clear();
                        if (switchTo) {
                            setSelection(switchTo);
                            setQuestion(question);
                        }
                    }} />
                    <Button label="Cancel" onClick={() => { setConfirmClear(false); setSwitchTo(''); setFeedback(null); focusComposer(); }} />
                </ActionRow>
            </div> : <ComposerActions>
                <ModelChoice>{connectionPicker}</ModelChoice>
                {settings?.writable && <Link appearance="standalone" to={askAiSetupUrl()} openInNewContext>Set up Ask AI</Link>}
                {answer && <Button appearance="subtle" label="Read latest reply" onClick={() => latestReplyHeading.current?.focus()} />}
                {(!dock || askButtonLabel !== 'Send') && sendAction}
            </ComposerActions>}
        </ChatComposer>
    );
    const suggestedTile = dock && panels?.[0];
    // Page and focused-panel chips follow AssistantDock's label/prompt split.
    const ask = (label: string, prompt = label) => ({ label, prompt });
    const suggestedQuestions = [
        ...(suggestedTile ? [ask('What does this workspace show?'), ask('Which tiles should I check first?')] : []),
        ask('Find a search for WAN packet loss', 'Find a search for WAN packet loss.'),
        ask('Draft SPL for failed logins by hour', 'Draft SPL for failed logins by hour.'),
    ];

    return <>
        <Button
            appearance="secondary"
            label={launcherLabel}
            hideLabel={!showLabel}
            icon={<AskAiIcon />}
            aria-haspopup={dock ? undefined : 'dialog'}
            aria-expanded={dock ? open : undefined}
            aria-controls={dock && open ? dockId : undefined}
            elementRef={trigger}
            onClick={open ? closeDrawer : openDrawer}
        />
        <SearchDrawer open={open} close={closeDrawer} trigger={trigger} title={launcherLabel} context={context}
            dock={dock} panelId={dockId} headingRef={panelHeading} headerAction={canAskAi && conversation.length > 0 &&
                <Button appearance="subtle" label="New chat" hideLabel={Boolean(dock)}
                    icon={dock ? <Plus aria-hidden="true" /> : undefined}
                    disabled={loading || adding || draftBusy || Boolean(switchTo)} onClick={() => setConfirmClear(true)} />}>
            {canAskAi && !dock && composer}
            {canAskAi && dock && (
                <ContextBar>
                    {tileSelect}
                    <CollapsiblePanel appearance="subtle" inset={false}
                        title={`Reading ${selectedPanel ? 'selected tile' : 'workspace'} · ${range?.label ?? 'Last 24 hours'}`}>
                        <dl>
                            <div><dt>Workspace</dt><dd>{context}</dd></div>
                            {selectedPanel ? <>
                                <div><dt>Section</dt><dd>{selectedPanel.section}</dd></div>
                                <div><dt>Tile</dt><dd>{selectedPanel.title}</dd></div>
                            </> : <div><dt>Scope</dt><dd>{tileSummary}</dd></div>}
                            <div><dt>Connection</dt><dd>{toolkit ? connection : detail}</dd></div>
                        </dl>
                        <p>
                            {toolkit ? 'AI Toolkit' : 'Standalone AI'} receives your question, recent replies, time range,
                            workspace, section and tile names, and the selected tile’s SPL.
                            Searches may include definitions and index, sourcetype and field names.
                            <strong> Event results stay in Splunk.</strong>
                        </p>
                    </CollapsiblePanel>
                </ContextBar>
            )}
            <Body>
                <Content ref={drawerContent}>
                    {!canAskAi && <>
                        {settings?.writable &&
                            <Link appearance="standalone" to={askAiSetupUrl()} openInNewContext>Set up Ask AI</Link>}
                        {settings && !settings.enabled && !settings.writable && <p>Ask your administrator to set up Ask AI.</p>}
                        {settings?.enabled && toolkit && <p>Ask your administrator to check your AI Toolkit access and approved connections.</p>}
                        <p>Find existing searches in Searchbase by topic, product, or monitoring goal.</p>
                        {questionForm}
                    </>}
                    {(searchbaseInstalled === false || searchbaseInstalled === null) && (
                        <ActionRow>
                            <Tooltip content="View the Searchbase app listing for installation instructions." wrapContent>
                                <Link appearance="standalone" openInNewContext to={SEARCHBASE_LISTING_URL}>
                                    {searchbaseInstalled === false ? 'Get Searchbase' : 'Searchbase on Splunkbase'}
                                </Link>
                            </Tooltip>
                        </ActionRow>
                    )}
                    {canAskAi ? (
                        <>
                            <ScreenReaderContent role="status">{answer ? replyStatus : ''}</ScreenReaderContent>
                            {conversation.length === 0 && (
                                <ChatStarters aria-label="Suggested questions">
                                    {!dock && tileSelect}
                                    {selectedPanel ? <>
                                        {dock && <Heading level={2} variant="title4">{selectedPanel.title}</Heading>}
                                        <ActionRow>
                                            {explainTile}
                                            {dock && <Button appearance="secondary" label="How is it calculated?" disabled={suggestionsDisabled}
                                                onClick={() => { void findMatches('How is it calculated?', true); }} />}
                                        </ActionRow>
                                    </> : <>
                                        <ActionRow>
                                            {dock && <AskAiIcon size={20} />}
                                            <Heading level={2} variant="title4">{dock ? 'What would you like to explore?' : 'Try a question'}</Heading>
                                        </ActionRow>
                                        {dock && <p>Ask about {context}, find a saved search or draft SPL. Select a tile to focus your question.</p>}
                                        {suggestedQuestions.map(({ label, prompt }) => (
                                            <Button key={label} appearance="secondary" icon={dock ? <AskAiIcon size={14} /> : undefined} inline={false} label={label}
                                                disabled={suggestionsDisabled}
                                                onClick={() => { void findMatches(prompt, true); }} />
                                        ))}
                                        {suggestedTile && (
                                            <Button appearance="secondary" icon={<AskAiIcon size={14} />} inline={false} label={`Explain ${suggestedTile.title}`}
                                                disabled={suggestionsDisabled}
                                                onClick={() => {
                                                    setFocusTile(suggestedTile);
                                                    void findMatches('Explain this tile and its output fields.', true, undefined, suggestedTile);
                                                }} />
                                        )}
                                    </>}
                                </ChatStarters>
                            )}
                            {conversation.length > 0 && <Transcript aria-label="Conversation" role="log" aria-live="off">
                                {dock && conversation.length > 1 && (
                                    <CollapsiblePanel appearance="subtle" inset={false} defaultOpen title={`Earlier messages (${conversation.length - 1})`}>
                                        <Content>
                                            {conversation.slice(0, -1).map(turn => (
                                                <React.Fragment key={turn.id}>
                                                    <ChatQuestion><strong>You</strong><p>{turn.question}</p></ChatQuestion>
                                                    {renderReply(turn, false)}
                                                </React.Fragment>
                                            ))}
                                        </Content>
                                    </CollapsiblePanel>
                                )}
                                {(dock ? conversation.slice(-1) : conversation).map((turn) => (
                                    <React.Fragment key={turn.id}>
                                        <ChatQuestion ref={turn.id === currentTurn?.id ? latestChatQuestion : undefined}>
                                            <strong>You</strong>
                                            <p>{turn.question}</p>
                                        </ChatQuestion>
                                        {renderReply(turn, turn.id === currentTurn?.id)}
                                    </React.Fragment>
                                ))}
                                {loading && preview && <ChatReply aria-label="Answer in progress">
                                    <AskAiExplanation text={preview} />
                                </ChatReply>}
                                {modelFailed && (
                                    <Message type="warning" role="alert" elementRef={modelWarning}>
                                        {modelFailureMessage}
                                    </Message>
                                )}
                            </Transcript>}
                        </>
                    ) : <>
                        <SearchStatus role="status">{activity}</SearchStatus>
                        {feedbackMessage}
                        <ScreenReaderContent role="status">
                            {result ? `Showing ${result.visibleCount} of ${result.records.length} Searchbase matches.` : ''}
                        </ScreenReaderContent>
                    </>}
                    {canAskAi && result ? (!modelFailed || currentTurn.explanationSpl !== undefined || result.records.length > 0) && (
                        <CollapsiblePanel appearance="subtle" title={`Searchbase matches (${result.records.length})`}
                            open={showCatalogMatches} onChange={(_, { action }) => setShowCatalogMatches(action === 'open')} inset={false}>
                            <Content>
                                {catalogResults}
                            </Content>
                        </CollapsiblePanel>
                    ) : catalogResults}
                </Content>
            </Body>
            {canAskAi && dock && composer}
            {!canAskAi && (
                <Drawer.Footer>
                    <Button appearance="secondary" label="Clear" disabled={adding || draftBusy || (!question && !result)} onClick={clear} />
                    <Button appearance="primary" label="Find searches" disabled={!question.trim() || loading || adding || draftBusy}
                        onClick={() => { void findMatches(question); }} />
                </Drawer.Footer>
            )}
        </SearchDrawer>
    </>;
}
