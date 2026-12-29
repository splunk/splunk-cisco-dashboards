import { app, username } from '@splunk/splunk-utils/config';
import { getDefaultFetchInit } from '@splunk/splunk-utils/fetch';
import { createRESTURL } from '@splunk/splunk-utils/url';

// Only literal SPL references. Never expand macros, submit SPL, or treat an
// arbitrary field called "datamodel" as a required model.
export function literalModels(spl) {
    if (typeof spl !== 'string') return [];
    const models = new Set();
    const tokens = /```[\s\S]*?```|`[^`]*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\bfrom\s+datamodel\s*=\s*|(?:^|\||\[)\s*datamodel\s+/gi;
    for (const match of spl.matchAll(tokens)) {
        if (/^["'`]/.test(match[0])) continue;
        const tail = spl.slice(match.index + match[0].length);
        const ref = /^(?:"([\w-]+)(?:\.[\w.-]+)?"|'([\w-]+)(?:\.[\w.-]+)?'|([\w-]+)(?:\.[\w.-]+)?)(?=[\s|\]]|$)/.exec(tail);
        if (ref) models.add(ref[1] || ref[2] || ref[3]);
    }
    return [...models];
}

// Mirror SearchBaseDataSource.setup: a source app is only a dispatch
// override when forced. The sidebar supplies raw stanzas, the toolbar
// supplies normalized catalogue entries.
export function modelRequests(entries) {
    const requests = new Map();
    for (const entry of entries) {
        const raw = entry.content;
        const forced = raw ? /^(1|true|yes)$/i.test(String(raw.dispatch_context_force).trim())
            : entry.dispatchContextForce;
        const configured = raw ? raw.dispatch_context : entry.dispatchContext;
        const override = typeof configured === 'string' ? configured.trim() : '';
        const context = forced && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(override || '')
            ? override : app;
        for (const model of literalModels(raw ? raw.search : entry.search)) {
            const key = JSON.stringify([context, model]);
            if (!requests.has(key)) requests.set(key, { context, model, searches: [] });
            requests.get(key).searches.push(raw?.search_name || entry.searchName || entry.name);
        }
    }
    return [...requests.values()];
}

async function inspectModel({ context, model }, signal) {
    if (!username || !context) return 'unknown';
    try {
        const url = createRESTURL(`data/models/${encodeURIComponent(model)}?output_mode=json&f=name`,
            { owner: username, app: context });
        const response = await fetch(url, {
            ...getDefaultFetchInit(), method: 'GET', signal, cache: 'no-store', redirect: 'error',
        });
        const body = await response.json();
        if (response.status === 404 && Array.isArray(body?.messages)) return 'unavailable';
        if (response.ok && body?.entry?.some(item => item.name === model)) return 'visible';
    } catch {
        // Timeouts, network failures and non-JSON login pages are inconclusive.
    }
    return 'unknown';
}

export async function checkModels(requests, signal) {
    const results = requests.map(item => ({ ...item, status: 'unknown' }));
    let next = 0;
    async function worker() {
        while (!signal.aborted && next < results.length) {
            const item = results[next++];
            item.status = await inspectModel(item, signal);
        }
    }
    await Promise.all([worker(), worker(), worker()]);
    return results.filter(item => item.status !== 'visible');
}
