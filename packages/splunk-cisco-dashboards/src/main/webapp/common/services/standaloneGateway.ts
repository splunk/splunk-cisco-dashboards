import { getDefaultFetchInit } from '@splunk/splunk-utils/fetch';
import { createRESTURL } from '@splunk/splunk-utils/url';
import { INSIGHTS_APP_ID } from '../lib/constants';

const namespace = { app: INSIGHTS_APP_ID, owner: 'nobody' };
const MAX_RESPONSE = 65536;
const MAX_WIRE_BYTES = 2 * 1024 * 1024;

export const validStandaloneId = (id: string) => /^(?:ollama|openai):[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,405}$/.test(id);

export async function standaloneAccess(signal: AbortSignal, id = '') {
    const response = await fetch(createRESTURL(`scd_ask_ai?${id ? 'selected' : 'discover'}=1`, namespace), {
        ...getDefaultFetchInit(), signal, redirect: 'error', cache: 'no-store',
    });
    if (response.status === 403) {throw new DOMException('Standalone AI access denied.', 'AccessDenied');}
    if (response.status === 404) {throw new DOMException('Standalone AI endpoint unavailable.', 'MissingEndpoint');}
    if (!response.ok) {throw new Error('Standalone AI access is unavailable.');}
    const access = await response.json();
    const ids: string[] = Array.isArray(access?.models)
        ? access.models.filter((value: unknown): value is string => typeof value === 'string' && validStandaloneId(value)) : [];
    const adjustableIds = ids.filter(value => value === access?.reasoning_model ||
        (Array.isArray(access?.reasoning_models) && access.reasoning_models.includes(value)));
    return { ids: [...new Set(ids)], adjustable: adjustableIds.includes(id), adjustableIds };
}

interface Completion {
    error?: unknown;
    choices?: { finish_reason?: string; message?: { content?: unknown }; delta?: { content?: unknown } }[];
    message?: { content?: unknown };
    response?: unknown;
}

function contentOf(payload: Completion): string {
    if (payload?.error || payload?.choices?.[0]?.finish_reason === 'length') {
        throw new Error('Standalone AI could not complete the response.');
    }
    const choice = payload?.choices?.[0];
    const value = choice?.delta?.content ?? choice?.message?.content ?? payload?.message?.content ?? payload?.response;
    return typeof value === 'string' ? value : '';
}

// A proxy can buffer the whole response or split lines anywhere, including
// inside a UTF-8 character. Never publish executable actions from partial JSON.
async function readCompletion(response: Response, onText?: (text: string) => void): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) {throw new Error('Standalone AI returned no response.');}
    const decoder = new TextDecoder();
    const json = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json';
    let pending = '';
    let text = '';
    let bytes = 0;
    let completed = false;
    let reported = 0;
    const consume = (line: string) => {
        const data = line.replace(/^data:\s*/, '').trim();
        if (!data || completed || /^(?:event:|:|id:|retry:)/.test(data)) {return;}
        if (data === '[DONE]') {
            completed = true;
            return;
        }
        const payload = JSON.parse(data);
        text += contentOf(payload);
        if (text.length > MAX_RESPONSE) {throw new Error('Standalone AI response is too large.');}
        if (payload?.choices?.[0]?.finish_reason === 'stop' || payload?.done === true) {completed = true;}
    };
    try {
        for (;;) {
            // eslint-disable-next-line no-await-in-loop -- Read the stream in transport order.
            const { value, done } = await reader.read();
            bytes += value?.byteLength ?? 0;
            if (bytes > MAX_WIRE_BYTES) {throw new Error('Standalone AI response is too large.');}
            pending += decoder.decode(value, { stream: !done });
            if (!json) {
                const lines = pending.split('\n');
                pending = done ? '' : lines.pop() ?? '';
                lines.forEach(consume);
                if (text.length > reported) {
                    reported = text.length;
                    onText?.(text);
                }
            }
            if (done) {break;}
        }
        if (json) {
            text = contentOf(JSON.parse(pending));
            completed = true;
        }
        if (!completed || !text.trim() || text.length > MAX_RESPONSE) {
            throw new Error('Standalone AI returned an incomplete answer.');
        }
        return text.trim();
    } finally {
        await reader.cancel().catch(() => {});
    }
}

export async function standaloneCompletion(prompt: string, id: string, signal: AbortSignal, onText?: (text: string) => void, test = false,
    reasoning?: 'Low' | 'Medium' | 'High') {
    if (!validStandaloneId(id)) {throw new Error('Invalid standalone connection.');}
    const access = await standaloneAccess(signal, test ? '' : id);
    if (!access.ids.includes(id)) {throw new Error('Standalone AI access denied.');}
    if (reasoning && !access.adjustable) {throw new Error('Reasoning is unavailable for this model.');}
    const init = getDefaultFetchInit();
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json; charset=UTF-8');
    signal.throwIfAborted();
    const response = await fetch(createRESTURL('scd_ask_ai', namespace), {
        ...init, method: 'POST', redirect: 'error', signal, headers,
        body: JSON.stringify({ model: id, prompt, test, reasoning: reasoning?.toLowerCase() }),
    });
    if (!response.ok) {throw new Error('Standalone AI request failed.');}
    return readCompletion(response, onText);
}

// The wizard never reads credentials back or uses a customer question as a probe.
export async function configureHostedModel(host: string, model: string, secret: string, save: boolean, signal: AbortSignal, sample = 'host') {
    if (window.location.protocol !== 'https:') {throw new Error('Use HTTPS for provider setup.');}
    const init = getDefaultFetchInit();
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json; charset=UTF-8');
    const response = await fetch(createRESTURL('scd_ask_ai', namespace), {
        ...init, method: 'POST', redirect: 'error', cache: 'no-store', signal, headers,
        body: JSON.stringify({ action: save ? 'save_hosted' : 'test_hosted', host, model, secret, ...(sample === 'host' ? {} : { sample }) }),
    });
    if (!response.ok) {throw new Error('Hosted setup failed.');}
    const result = await response.json();
    if (result.sample_failed) {throw new DOMException('Sample did not match', 'SampleMismatch');}
    if (result.verified !== true || result.sample_valid !== true) {throw new Error('Hosted setup failed.');}
}
