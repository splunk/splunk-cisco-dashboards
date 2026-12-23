import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import {
    explainSimpleStats, type AssistantTurn, type AssistantPanel, type DraftCheck,
} from '@/common/services/askAiToolkit';
import type { Investigation } from '@/common/services/askInvestigation';
import type { SearchbaseRecord } from '@/common/services/searchbaseCatalogue';

export interface DraftReview {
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

export interface ChatTurn extends AssistantTurn {
    analysis?: import('./behavior').Analysis;
    draftNumber?: number;
    relatedDraftId?: number;
    ambiguousSource?: boolean;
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

export function currentDraftSpl(turn: ChatTurn) {
    const review = turn.draftReview;
    return review?.saved?.search ?? review?.validatedSpl ?? review?.editedSpl ?? turn.answer?.search?.spl;
}

export function currentExplanation(turn: ChatTurn) {
    const original = turn.answer?.search?.spl;
    const current = currentDraftSpl(turn);
    if (!original || current === undefined || addLeadingSearchCommand(original.trim()) === addLeadingSearchCommand(current.trim())) {
        return turn.answer?.explanation ?? '';
    }
    return explainSimpleStats(current) ?? '';
}

export function conversationTurn(turn: ChatTurn): AssistantTurn {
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

export function draftMetadata(turn: ChatTurn) {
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


export function draftTitle(turn: ChatTurn) {
    return turn.draftReview?.saved?.searchName ?? turn.draftReview?.title ?? turn.answer?.search?.title ?? 'Draft search';
}

// Give accepted drafts stable numbers even when a long conversation rolls
// over, an explanation intervenes or someone stops and retries a request.
export function finishTurn(turns: ChatTurn[], id: number, changes: Partial<ChatTurn>): ChatTurn[] {
    const last = [...turns].reverse().find(turn => turn.draftNumber);
    return turns.map(turn => turn.id !== id ? turn : {
        ...turn, ...changes,
        draftNumber: changes.answer?.search ? (last?.draftNumber ?? 0) + 1 : undefined,
    });
}

export function activeDraft(turns: ChatTurn[]) {
    const last = turns[turns.length - 1];
    if (!last?.answer) {return undefined;}
    return last.draftNumber ? last : turns.find(turn => turn.id === last.relatedDraftId);
}

export function describeTurn(turn: ChatTurn) {
    if (turn.draftNumber) {return `Draft ${turn.draftNumber}`;}
    if (turn.analysis) {return 'Historical analysis';}
    if (turn.overview) {return 'Workspace';}
    if (turn.modelFailed) {return 'No answer';}
    if (turn.recommendation) {return 'Searchbase';}
    return turn.explanationSpl ? 'Explanation' : 'Reply';
}

export function shortTitle(turn: ChatTurn) {
    if (turn.draftNumber) {return draftTitle(turn);}
    return turn.recommendation?.searchName ?? currentExplanation(turn).split('\n')[0];
}
