import { getDefaultFetchInit } from '@splunk/splunk-utils/fetch';
import { createRESTURL } from '@splunk/splunk-utils/url';

const namespace = { app: 'splunk_insights', owner: 'nobody' };
const MAX_RESPONSE = 65536;
const MAX_WIRE_BYTES = 2 * 1024 * 1024;

export const validInsightsId = (id: string) => /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(id);

export async function insightsAccess(signal: AbortSignal, id = '') {
    const params = new URLSearchParams({ output_mode: 'json' });
    if (id) {params.set('llm_id', id);}
    const response = await fetch(createRESTURL(`ai_access?${params}`, namespace), {
        ...getDefaultFetchInit(), signal, redirect: 'error', cache: 'no-store',
    });
    if (!response.ok) {throw new Error('Insights AI access is unavailable.');}
    const access = await response.json();
    const allowed = id ? access?.effective_allowed_llm_ids ?? access?.allowed_llm_ids : access?.allowed_llm_ids;
    const ids: string[] = access?.allowed === true && Array.isArray(allowed)
        ? allowed.filter((value): value is string => typeof value === 'string' && validInsightsId(value)) : [];
    return { ids: [...new Set(ids)], profile: typeof access?.effective_profile_id === 'string' ? access.effective_profile_id : '' };
}

interface Completion {
    error?: unknown;
    choices?: { finish_reason?: string; message?: { content?: unknown }; delta?: { content?: unknown } }[];
    message?: { content?: unknown };
    response?: unknown;
}

function contentOf(payload: Completion): string {
    if (payload?.error || payload?.choices?.[0]?.finish_reason === 'length') {
        throw new Error('Insights AI could not complete the response.');
    }
    const choice = payload?.choices?.[0];
    const value = choice?.delta?.content ?? choice?.message?.content ?? payload?.message?.content ?? payload?.response;
    return typeof value === 'string' ? value : '';
}

// A proxy can buffer the whole response or split lines anywhere, including
// inside a UTF-8 character. Never publish executable actions from partial JSON.
async function readCompletion(response: Response, onText?: (text: string) => void): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) {throw new Error('Insights AI returned no response.');}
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
        if (text.length > MAX_RESPONSE) {throw new Error('Insights AI response is too large.');}
        if (payload?.choices?.[0]?.finish_reason === 'stop' || payload?.done === true) {completed = true;}
    };
    try {
        for (;;) {
            // eslint-disable-next-line no-await-in-loop -- Read the stream in transport order.
            const { value, done } = await reader.read();
            bytes += value?.byteLength ?? 0;
            if (bytes > MAX_WIRE_BYTES) {throw new Error('Insights AI response is too large.');}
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
            throw new Error('Insights AI returned an incomplete answer.');
        }
        return text.trim();
    } finally {
        await reader.cancel().catch(() => {});
    }
}

export async function insightsCompletion(prompt: string, id: string, signal: AbortSignal, onText?: (text: string) => void) {
    if (!validInsightsId(id)) {throw new Error('Invalid Insights AI connection.');}
    const access = await insightsAccess(signal, id);
    if (!access.ids.includes(id)) {throw new Error('Insights AI access denied.');}
    const init = getDefaultFetchInit();
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json; charset=UTF-8');
    signal.throwIfAborted();
    const response = await fetch(createRESTURL('ai_proxy/chat/completions', namespace), {
        ...init, method: 'POST', redirect: 'error', signal, headers,
        body: JSON.stringify({
            llm_id: id, preferred_llm_id: id, requested_profile_id: access.profile || undefined,
            source_feature: 'ask_ai', source_surface: 'splunk_cisco_dashboards',
            interaction_type: 'chat', temperature: 0, max_tokens: 4096,
            messages: [{ role: 'user', content: prompt }], stream: Boolean(onText),
        }),
    });
    if (!response.ok) {throw new Error('Insights AI request failed.');}
    return readCompletion(response, onText);
}
