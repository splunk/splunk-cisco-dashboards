import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { variables } from '@splunk/themes';
import styled from 'styled-components';
import AskAiIcon from '@/common/components/AskAiIcon';
import { description as analysisDescription, plan, topic } from './assistant/behavior';
import Assistant from './assistant/Assistant';
import AskAiSetup from './AskAiSetup';
import { SendButton, type PanelLayout } from './assistant/Chrome';
import { activeDraft, conversationTurn, currentDraftSpl, draftMetadata, finishTurn, type DraftReview, type ChatTurn } from './assistant/conversation';
import SearchbaseDrilldownGuidance from '@/common/components/workspace/SearchbaseDrilldownGuidance';
import { SplSyntax } from '@/common/components/SplSyntax';
import { WORKSPACE_ADD_HELP, type WorkspaceAddScope } from '@/common/components/workspace/workspaceAddHelp';
import { getCurrentSplunkUsername, userScopedStorageKey } from '@/common/config/insightsWorkspaces';
import { ArrowUp, Maximize2, Minimize2 } from '@/common/icons/SuiIcon';
import { isSearchBaseInstalled } from '@/common/lib/searchbase';
import { splunkSearchAppUrl, splunkSearchbaseUrl, type SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';
import {
    askAiSetupUrl, askAiIntent, askModel, askWorkspace, isWorkspaceQuestion, checkGeneratedDraft, createAskAiDraftId, draftNexusAccountCount, getAskAiSettings, isNexusAccountCountQuestion,
    isTileExplanation, saveDraftToSearchbase, validateDraft,
    type AskAiSettings, type AssistantPanel,
} from '@/common/services/askAiToolkit';
import { applyScope, discover, eventSearch, investigationScope } from '@/common/services/askInvestigation';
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

const SearchStatus = styled.div`
    &:empty {
        position: absolute;
    }
`;

const QUESTION_STORAGE_KEY = 'scd:ask-ai:question';
const SEARCHBASE_LISTING_URL = 'https://splunkbase.splunk.com/app/7188';
const RESULT_BATCH_SIZE = 5;
const FIND_SEARCHES_DELAY_MS = 350;
const CHAT_TURN_LIMIT = 24;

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
    onSearchSaved?: () => void;
    onSessionChange?: (active: boolean) => void;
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

const DEFAULT_WIDTH = 560;
const DOCK_WIDTH = 380;
const DOCK_INSET = 12;
const CHAT_WIDTH = 456 + DOCK_INSET;
const REVIEW_WIDTH = 632 + DOCK_INSET;
const EXPAND_AT = (CHAT_WIDTH + REVIEW_WIDTH) / 2;
const DOCK_MAX = 720;
const DOCK_THRESHOLD = 1100;
// Three 180px cards, two 12px gaps and the workspace gutters still fit.
const MIN_WORKSPACE_WIDTH = 600;
const WIDTH_KEY = 'scd:ask-ai:width';
const DOCK_WIDTH_KEY = 'scd:ask-ai:dock-width';

function readDrawerWidth(minimum: number, key: string): number | undefined {
    try {
        if (getCurrentSplunkUsername()) {
            const value = Number(window.localStorage.getItem(userScopedStorageKey(key)));
            if (Number.isSafeInteger(value) && value >= minimum) {return value;}
        }
    } catch {
        // Storage is optional in restricted browsers.
    }
    return undefined;
}

// Keep drag updates local so large conversations and SPL previews don't rerender.
function SearchDrawer({ open, close, trigger, title, context, children, dock, panelId, headingRef, renderAssistant }: {
    dock?: HTMLElement | null;
    panelId: string;
    headingRef: React.Ref<HTMLHeadingElement>;
    renderAssistant?: (layout: PanelLayout) => React.ReactNode;
    open: boolean;
    close: () => void;
    trigger: React.MutableRefObject<HTMLButtonElement | null>;
    title: string;
    context: string;
    children: React.ReactNode;
}) {
    const minimum = dock !== undefined ? DOCK_WIDTH : DEFAULT_WIDTH;
    const widthKey = dock !== undefined ? DOCK_WIDTH_KEY : WIDTH_KEY;
    const initial = dock !== undefined ? CHAT_WIDTH : DEFAULT_WIDTH;
    const [preferred, setPreferred] = useState(() => readDrawerWidth(minimum, widthKey));
    const [expanded, setExpanded] = useState((preferred ?? initial) >= (dock !== undefined ? EXPAND_AT : REVIEW_WIDTH));
    const [viewport, setViewport] = useState(window.innerWidth);
    // Keep the compact chat narrow on smaller desktops so Expand still
    // has room to grow. Below the docking threshold the panel floats.
    const desktop = dock && viewport >= DOCK_THRESHOLD;
    const compact = desktop ? Math.min(initial, DOCK_WIDTH + viewport - DOCK_THRESHOLD) : initial;
    const limit = dock
        ? Math.min(DOCK_MAX, desktop ? viewport - MIN_WORKSPACE_WIDTH : viewport)
        : Math.max(DEFAULT_WIDTH, Math.floor(viewport * 0.8));
    const width = Math.min(preferred ?? compact, limit, viewport);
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
            if (value === initial) {window.localStorage.removeItem(key);}
            else {window.localStorage.setItem(key, String(value));}
        } catch {
            // Keep the new width in memory even if persistence is blocked.
        }
    }, [initial, widthKey]);
    useEffect(() => {
        if (!open) {return undefined;}
        window.addEventListener('mouseup', saveWidth);
        return () => {
            window.removeEventListener('mouseup', saveWidth);
            saveWidth();
        };
    }, [open, saveWidth]);

    const resize = (requested: number, dragging = false, expand?: boolean) => {
        // Switching views remembers the layout size even on a phone, where the
        // viewport temporarily clamps the rendered width of either view.
        const value = expand === undefined ? Math.max(minimum, Math.min(Math.round(requested), limit)) : requested;
        setExpanded(expand ?? value >= (dock ? EXPAND_AT : REVIEW_WIDTH));
        setPreferred(expand === false ? undefined : value);
        pendingWidth.current = value;
        if (!dragging) {saveWidth();}
    };

    const wideWidth = dock ? REVIEW_WIDTH : 800;
    const WidthIcon = width === minimum ? Maximize2 : Minimize2;
    const header = <>
        {dock && <AskAiIcon />}
        <DrawerTitle>
            <Heading level={2} variant="title3" elementRef={headingRef} tabIndex={-1}>{title}</Heading>
            <span id={description} title={context}>{context}</span>
        </DrawerTitle>
        {canResize && <Button appearance="subtle"
            label={width === minimum ? 'Widen' : 'Reset width'}
            hideLabel={Boolean(dock)}
            icon={dock ? <WidthIcon aria-hidden="true" /> : undefined}
            onClick={() => resize(width === minimum ? Math.min(800, limit) : minimum)} />}
    </>;
    const content = (
        <Resize appearance="separator" resizeHandles={canResize ? ['w'] : []} keyIncrement={dock ? 24 : 32}
            style={{ width: '100%', height: '100%', minWidth: 0 }}
            onRequestResize={(event, size) => resize(size.width, event.type === 'mousemove')}>
            <DrawerStack style={renderAssistant && dock ? { padding: '12px 12px 12px 0', boxSizing: 'border-box' } : undefined}>
                {renderAssistant ? renderAssistant({
                    width: dock ? width - 12 : width,
                    expanded,
                    setExpanded: value => resize(value ? wideWidth : initial, false, value),
                }) : <><Drawer.Header>{header}</Drawer.Header>{children}</>}
            </DrawerStack>
        </Resize>
    );
    if (dock !== undefined) {
        if (!open || !dock) {return null;}
        return createPortal(
            <WorkspacePanel id={panelId} style={{ width, outline: renderAssistant ? 'none' : undefined }} aria-label={title} aria-describedby={renderAssistant ? undefined : description}
                onKeyDown={(event) => {
                    if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing &&
                        event.currentTarget.contains(event.target as Node)) {
                        event.stopPropagation();
                        close();
                    }
                }}>
                {renderAssistant ? content : <Drawer open position="inline" width={`${width}px`} onRequestClose={close}>{content}</Drawer>}
            </WorkspacePanel>, dock,
        );
    }
    return (
        <Drawer open={open} onRequestClose={close} returnFocus={trigger} width={`${width}px`}
            aria-label={title} aria-describedby={renderAssistant ? undefined : description}>
            {content}
        </Drawer>
    );
}

export default function AskAi({
    context,
    contextId = context,
    dock,
    onReady,
    onSearchSaved,
    onSessionChange,
    tileRequest,
    onReveal,
    panels,
    range,
    destinations,
    canManageWorkspace = false,
    showLabel = false,
}: AskAiProps) {
    const dockId = useId();
    const messageHelp = useId();
    const [showSetup, setShowSetup] = useState(false);
    const setupButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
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
    const conversationSequence = useRef(0);
    const [result, setResult] = useState<Result | null>(null);
    const [focusTile, setFocusTile] = useState<ChatTurn['panel']>();
    const selectedPanel = focusTile && panels?.find(panel =>
        panel.id === focusTile.id && panel.title === focusTile.title &&
        panel.section === focusTile.section && panel.spl === focusTile.spl);
    const [preview, setPreview] = useState('');
    const [phase, setPhase] = useState<'discovery' | 'catalogue' | 'configuration' | 'model' | 'receiving' | 'checking' | 'repairing' | null>(null);
    const loading = phase !== null;

    const [destinationId, setDestinationId] = useState('');
    const [adding, setAdding] = useState(false);
    const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

    const [savedSettings, setSettings] = useState<AskAiSettings>();
    const [localModel, setLocalModel] = useState('');
    const settings = useMemo(() => savedSettings?.localModels?.includes(localModel)
        ? { ...savedSettings, standaloneId: localModel } : savedSettings, [savedSettings, localModel]);
    const [effort, setEffort] = useState<AskAiSettings['reasoning']>();
    const reasoning = settings?.reasoning && (effort ?? settings.reasoning);
    const [selection, setSelection] = useState('');
    const [settingsRevision, setSettingsRevision] = useState(0);
    const toolkit = settings?.provider === 'toolkit';
    const approvedNames = toolkit ? [settings.connection, ...(settings.additional ?? [])]
        .filter(name => !settings.available || settings.available.some(item => item.name === name)) : [];
    const connection = selection || settings?.connection || '';
    const currentModel = settings?.available?.find(item => item.name === connection);
    const modelChoices = approvedNames.map(name => settings?.available?.find(item => item.name === name)
        ?? { name, model: '', effort: '', provider: '' });
    const detail = toolkit ? [currentModel?.provider || 'AI Toolkit', connection, currentModel?.model, currentModel?.effort].filter(Boolean).join(' · ')
        : ['Standalone AI', settings?.standaloneId, reasoning].filter(Boolean).join(' · ');
    const needsChoice = toolkit && !approvedNames.includes(connection);
    const [clues, setClues] = useState('');
    const [conversation, setConversation] = useState<ChatTurn[]>([]);
    const currentTurn = conversation[conversation.length - 1];
    const modelFailed = currentTurn?.modelFailed;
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
    } else if (modelFailed === 'unreadable') {
        modelFailureMessage = 'The model returned an empty or incomplete answer. Try Ask AI again.';
    } else if (modelFailed === 'timeout') {
        modelFailureMessage = 'The model timed out. Try Ask AI again.';
    } else if (result?.records.length) {
        modelFailureMessage = 'Ask AI couldn’t answer. Use the Searchbase matches below or try Ask AI again.';
    } else {
        modelFailureMessage = 'Ask AI couldn’t answer, and Searchbase found no close matches. Try a shorter question or a product name.';
    }

    const [showCatalogMatches, setShowCatalogMatches] = useState(false);
    const [draftOperation, setDraftOperation] = useState<'validate' | 'save' | 'setup' | null>(null);
    const draftBusy = draftOperation !== null;
    const modelRequest = useRef<AbortController | null>(null);
    const canAskAi = Boolean(settings?.enabled && settings.canUseModel && (!toolkit || approvedNames.length));
    const settingsEnabled = useRef(false);
    const hasChat = useRef(false);
    useEffect(() => { hasChat.current = Boolean(clues || conversation.length); }, [clues, conversation]);
    useEffect(() => { settingsEnabled.current = canAskAi; onReady?.(canAskAi); }, [canAskAi, onReady]);
    const launcherLabel = canAskAi ? 'Ask AI' : 'Find searches';

    const cancelFinderTimer = useCallback(() => {
        window.clearTimeout(finderTimer.current);
        finderTimer.current = undefined;
    }, []);

    useEffect(() => cancelFinderTimer, [canAskAi, cancelFinderTimer]);

    useEffect(() => {
        let active = true;
        let requestId = 0;
        const refresh = async (initial = false) => {
            requestId += 1;
            const id = requestId;
            const current = await getAskAiSettings().catch(() => undefined);
            if (active && current && requestId === id && (initial || (!hasChat.current && !pending.current))) {
                const focused = document.activeElement;
                transferFocus.current = (finderInput.current !== null && focused === finderInput.current)
                    || (transferFocus.current && (focused === document.body || focused === panelHeading.current));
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
    }, [settingsRevision]);

    // Retry a transient metadata failure once on open. Enrich the picker
    // without switching the user's connection or resetting an active chat.
    useEffect(() => {
        if (!open || !toolkit || !settings.retryDiscovery || !canAskAi) {return undefined;}
        let active = true;
        void getAskAiSettings().then(fresh => {
            if (active && fresh.provider === 'toolkit' && fresh.enabled && fresh.canUseModel &&
                fresh.connection === settings.connection && fresh.available?.some(item => item.name === connection)) {
                setSettings(previous => previous === settings
                    ? { ...settings, available: fresh.available, retryDiscovery: false } : previous);
            }
        }).catch(() => { /* Keep displaying the approved connection by name. */ });
        return () => {active = false;};
    }, [open, settings, toolkit, connection, canAskAi]);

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
            setClues('');
            setLocalModel('');
            setSelection('');
            setEffort(undefined);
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
        if (!submitted || pending.current || adding || draftBusy || composing.current) {
            return;
        }
        cancelFinderTimer();
        const request = {};
        pending.current = request;
        nextResultToFocus.current = null;
        if (useModel && canAskAi && needsChoice) {
            pending.current = null;
            setFeedback({ error: true, text: 'Choose an available connection before sending.' });
            return;
        }
        const modelMode = useModel && canAskAi && settings && { ...settings, connection, reasoning };
        if (modelMode) {
            conversationSequence.current += 1;
        }
        const turnId = modelMode ? conversationSequence.current : undefined;
        const analysis = turnId && dock && !selectedSpl && plan(submitted, topic(
            focusedPanel?.title, currentTurn?.question, currentTurn?.recommendation?.searchName,
            currentTurn?.answer?.search?.title, clues, focusedPanel?.spl,
        ));
        if (analysis && turnId) {
            pending.current = null;
            setFeedback(null);
            setResult(null);
            setShowCatalogMatches(false);
            setQuestion('');
            setConversation(turns => [...turns, {
                id: turnId, question: submitted, answer: { explanation: analysisDescription(analysis) }, analysis,
            }].slice(-CHAT_TURN_LIMIT));
            chatInput.current?.focus({ preventScroll: true });
            return;
        }
        const retrying = currentTurn?.modelFailed && submitted === currentTurn.question &&
            currentTurn.panel?.id === focusedPanel?.id && currentTurn.panel?.spl === focusedPanel?.spl;
        const previousDraft = retrying ? activeDraft(conversation.slice(0, -1)) : activeDraft(conversation);
        const priorSpl = previousDraft && currentDraftSpl(previousDraft);
        const asksWhy = /^(?:why (?:include|use|did you|do we|is|does|are)|how did you|what does .+ mean)\b/i.test(submitted);
        const explainDraft = asksWhy && priorSpl && (!focusedPanel || focusedPanel.id === previousDraft?.panel?.id);
        const explicitSpl = selectedSpl ?? (retrying && !currentTurn.panel ? currentTurn.explanationSpl : undefined)
            ?? (explainDraft ? priorSpl : undefined);
        const relatedDraftId = explicitSpl && explicitSpl === priorSpl ? previousDraft?.id : undefined;
        const panel = explicitSpl === undefined ? focusedPanel : undefined;
        const requestTile = relatedDraftId ? previousDraft?.panel : panel;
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
                { id: turnId, question: submitted, explanationSpl, panel: requestTile, overview, relatedDraftId,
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
                        }, clues || undefined,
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
            if (countNexusAccounts && turnId !== undefined) {
                const response = await draftNexusAccountCount(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
                if (pending.current === request) {
                    setConversation(turns => finishTurn(turns, turnId, { answer: response }));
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
                    ? investigationScope(submitted, currentTurn?.investigation?.scope, clues) : undefined;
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
                            explanationSpl, { workspace: context, clues: clues || undefined, range: scopedRange, panel, eventBase,
                                draftQuestion: Boolean(explainDraft && relatedDraftId),
                                activeDraftSpl: explanationSpl === undefined ? priorSpl : undefined,
                                evidence: investigation && {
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
                        setConversation(turns => finishTurn(turns, turnId, {
                            answer: response, investigation, check, recommendation,
                            ambiguousSource: recommendation && ambiguousIds.has(recommendation.id),
                        }));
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
                if (countNexusAccounts && turnId !== undefined) {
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
            updateDraftReview(turnId, { copyStatus: 'Select the SPL in the draft and copy it manually.' });
        }
    }

    async function reviewDraft(turn: ChatTurn, save: boolean) {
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
        const signal = AbortSignal.timeout(20000);
        setDraftOperation(save ? 'save' : 'validate');
        updateDraftReview(turn.id, { ...turn.draftReview, error: undefined });
        try {
            let review: DraftReview;
            if (save) {
                const id = turn.draftReview?.id ?? createAskAiDraftId();
                const saved = await saveDraftToSearchbase(draft, id, {
                    ...draftMetadata(turn),
                    manuallyReviewed: true,
                }, signal, (spl) => {
                    if (spl !== undefined) {updateDraftReview(turn.id, { id, validatedSpl: spl });}
                    else if (!turn.draftReview?.id) {updateDraftReview(turn.id, { id: undefined });}
                });
                if (activeContext.current !== contextId) {return;}
                onSearchSaved?.();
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
            updateDraftReview(turn.id, review);
        } catch (error) {
            const reason = error instanceof Error ? error.message : 'The draft could not be checked.';
            updateDraftReview(turn.id, { error: reason });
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

    const clear = (focus = true) => {
        setLocalModel('');
        setEffort(undefined);
        setFocusTile(undefined);
        cancelFinderTimer();
        pending.current = null;
        setPhase(null);
        resumedQuestion.current = '';
        nextResultToFocus.current = null;
        setQuestion('');
        setConversation([]);
        setClues('');
        setShowCatalogMatches(false);
        setResult(null);
        setFeedback(null);
        if (!canAskAi) {rememberQuestion('');}
        if (focus) {chatInput.current?.focus({ preventScroll: true });}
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
        if (!settings) {return;}
        handledRequest.current = tileRequest;
        const tile = panels?.find(({ id }) => id === tileRequest.id);
        if (!canAskAi || !tile) {return;}
        opener.current = tileRequest.trigger;
        setOpen(true);
        setFocusTile(tile);
        focusComposer();
    }, [tileRequest, panels, settings, canAskAi, focusComposer]);

    useEffect(() => {
        if (focusTile && !selectedPanel) {setFocusTile(undefined);}
    }, [focusTile, selectedPanel]);

    useEffect(() => {
        if (!open || !dock) {return;}
        focusComposer();
    }, [open, dock, focusComposer]);

    useEffect(() => {
        if (open && transferFocus.current) {
            if (!settings || draftBusy) {return;}
            focusComposer();
        }
        transferFocus.current = false;
    }, [settings, draftBusy, open, focusComposer]);

    const finishSetup = (changed: boolean, writing?: Promise<void>) => {
        setShowSetup(false);
        if (writing) {
            panelHeading.current?.focus({ preventScroll: true });
            // The dialog can close while Splunk is committing the new settings.
            // Keep send disabled until we know which provider is active.
            setDraftOperation('setup');
            writing.then(() => finishSetup(true), () => {
                finishSetup(true);
                setFeedback({ error: true, text: 'Could not confirm AI settings. Check setup before retrying.' });
            }).finally(() => setDraftOperation(null));
        } else if (changed) {
            const focused = document.activeElement;
            transferFocus.current = focused === document.body || Boolean(focused?.closest('[role="dialog"]')) ||
                focused === chatInput.current || focused === setupButton.current || focused === panelHeading.current;
            clear(false);
            setSelection('');
            setEffort(undefined);
            setSettings(undefined);
            setSettingsRevision(value => value + 1);
        } else if (showSetup) {setupButton.current?.focus();}
    };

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
        cancelFinderTimer();
        composing.current = false;
        compositionEnter.current = false;
        if (!canAskAi) {
            pending.current = null;
            setPhase(null);
        }
        setShowSetup(false);
        setOpen(false);
    }, [cancelFinderTimer, canAskAi]);

    // A keyboard user can tab out of the floating panel. Reveal a covered
    // dashboard control without moving focus back to the button that opened it.
    useEffect(() => {
        const shell = dock?.parentElement;
        if (!open || !shell || !dock) {return undefined;}
        const revealFocus = ({ target }: FocusEvent) => {
            if (shell.clientWidth < DOCK_THRESHOLD && target instanceof HTMLElement &&
                !dock.contains(target) && !target.closest('[role="dialog"], [role="menu"], [role="listbox"]') &&
                target.getBoundingClientRect().right > dock.getBoundingClientRect().left) {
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
        <SendButton appearance="primary" label={askButtonLabel}
            icon={askButtonLabel === 'Send' ? <ArrowUp size={20} aria-hidden="true" /> : undefined}
            hideLabel={askButtonLabel === 'Send'}
            disabled={!question.trim() || adding || draftBusy || needsChoice}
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
            <ControlGroup hideLabel={canAskAi} label={canAskAi ? 'Message Ask AI' : 'What are you looking for?'}
                help={canAskAi ? undefined : 'Results update as you type. Try “WAN packet loss”.'}>
                {canAskAi ? (
                    <TextArea
                        inputRef={chatInput}
                        describedBy={messageHelp}
                        placeholder={conversation.length ? 'Ask a follow-up…' : `Ask about ${selectedPanel?.title ?? context}…`}
                        rowsMin={1}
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
            {canAskAi && <ScreenReaderContent id={messageHelp}>Enter to send. Shift+Enter for a new line.</ScreenReaderContent>}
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

    let activity = '';
    if (draftOperation === 'validate') {activity = 'Checking SPL syntax…';}
    if (draftOperation === 'setup') {activity = 'Saving AI settings…';}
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

    const available = (searchbaseInstalled === false || searchbaseInstalled === null) && (
        <ActionRow>
            <Link appearance="standalone" openInNewContext to={SEARCHBASE_LISTING_URL}>
                {searchbaseInstalled === false ? 'Get Searchbase' : 'Searchbase on Splunkbase'}
            </Link>
        </ActionRow>
    );
    const matches = result && <Content>{catalogResults}</Content>;
    const busy = loading || adding || draftBusy;
    // Closing the dock leaves an active conversation in memory. Notify the
    // workspace without sharing or persisting any prompts or search text.
    const sessionActive = conversation.length > 0 || (canAskAi && (busy || Boolean(clues || question.trim())));
    useEffect(() => { onSessionChange?.(sessionActive); }, [onSessionChange, sessionActive]);
    const selectPanel = (tile?: ChatTurn['panel']) => {
        setFocusTile(tile);
        focusComposer();
    };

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
            dock={dock} panelId={dockId} headingRef={panelHeading}
            renderAssistant={canAskAi && settings ? layout => (
                <Assistant key={contextId} layout={layout} close={closeDrawer} headingRef={panelHeading} focusComposer={focusComposer} context={context}
                    tiles={panels} panel={selectedPanel} range={range?.label ?? 'Last 24 hours'} choose={selectPanel}
                    reveal={onReveal && (tile => {
                        if (onReveal(tile.id)) {
                            setFocusTile(tile);
                            if (dock?.parentElement && dock.parentElement.clientWidth < DOCK_THRESHOLD) {dismiss();}
                        } else {
                            setFeedback({ error: true, text: 'This tile is no longer visible.' });
                        }
                    })}
                    clues={clues} updateClues={setClues}
                    settings={settings} selectLocalModel={setLocalModel} reasoning={reasoning} setReasoning={setEffort} choices={modelChoices} connection={connection} needsChoice={needsChoice}
                    reset={next => {
                        if (busy || (next && !approvedNames.includes(next))) {return;}
                        clear();
                        if (next) {setSelection(next); setQuestion(question);}
                    }}
                    refresh={finishSetup}
                    form={questionForm} send={sendAction} typing={Boolean(question.trim())} turns={conversation}
                    ask={(prompt, spl, panel) => {void findMatches(prompt.slice(0, ASK_SEARCHBASE_QUESTION_LIMIT), true, spl, panel);}}
                    loading={loading} activity={activity} preview={preview}
                    feedback={<>{feedbackMessage}{available}</>} failure={modelFailureMessage}
                    matches={result?.records.length ? { count: result.records.length, content: matches } : undefined}
                    catalog={result && (!modelFailed || currentTurn.explanationSpl !== undefined || result.records.length > 0) && (
                        <CollapsiblePanel appearance="subtle" title={`Searchbase matches (${result.records.length})`}
                            open={showCatalogMatches} onChange={(_, { action }) => setShowCatalogMatches(action === 'open')} inset={false}>
                            {matches}
                        </CollapsiblePanel>
                    )}
                    actions={{ busy, writable: settings.writable, searchbase: searchbaseInstalled === true,
                        range, update: updateDraftReview, review: reviewDraft, copy: copyDraft }}
                />
            ) : undefined}>
            <Body>
                <Content>
                    {settings?.writable && <ActionRow>
                        <Button elementRef={setupButton} appearance="secondary" onClick={() => setShowSetup(true)}
                            label="Set up Ask AI" disabled={busy} />
                        <Link appearance="standalone" to={askAiSetupUrl()} openInNewContext>Advanced setup</Link>
                    </ActionRow>}
                    {showSetup && <AskAiSetup dialog={{ close: finishSetup }} />}
                    {settings && !settings.enabled && !settings.writable && <p>Ask your administrator to set up Ask AI.</p>}
                    {settings?.enabled && toolkit && <p>Ask your administrator to check your AI Toolkit access and approved connections.</p>}
                    <p>Find existing searches in Searchbase by topic, product, or monitoring goal.</p>
                    {questionForm}
                    {available}
                    <SearchStatus role="status">{activity}</SearchStatus>
                    {feedbackMessage}
                    <ScreenReaderContent role="status">
                        {result ? `Showing ${result.visibleCount} of ${result.records.length} Searchbase matches.` : ''}
                    </ScreenReaderContent>
                    {catalogResults}
                </Content>
            </Body>
            <Drawer.Footer>
                <Button appearance="secondary" label="Clear" disabled={adding || draftBusy || (!question && !result)} onClick={() => clear()} />
                <Button appearance="primary" label="Find searches" disabled={!question.trim() || loading || adding || draftBusy}
                    onClick={() => { void findMatches(question); }} />
            </Drawer.Footer>
        </SearchDrawer>
    </>;
}
