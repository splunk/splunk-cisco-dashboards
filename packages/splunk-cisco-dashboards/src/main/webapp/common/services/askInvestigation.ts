import { getDefaultFetchInit } from '@splunk/splunk-utils/fetch';
import { oneShot } from '@splunk/splunk-utils/search';
import { createRESTURL } from '@splunk/splunk-utils/url';
import { INSIGHTS_APP_ID } from '../lib/constants';
import type { AssistantAnswer } from './askAiToolkit';
import type { SearchbaseRecord } from './searchbaseCatalogue';

type Range = { earliest: string; latest: string };
type Filters = Record<string, string>;
interface Scope {
    // Preserve the original conversation scope separately so editing or removing
    // a pinned filter cannot leave it behind on subsequent turns.
    unpinned?: Scope;
    excluded?: string[];
    topic: string;
    explicit: string[];
    problem?: string;
    day?: string;
    relative?: string;
    entity?: string;
    filters: Filters;
    events: boolean;
}
export interface Investigation {
    scope: Scope;
    sampledAt?: number;
    range?: Range;
    sources: string[];
    fields: string[];
    types: string[];
    sourceHints?: string[];
    indexes: string[];
    notes: string[];
    problem?: string;
}

const identifier = /^[a-zA-Z_][\w:.-]{0,79}$/;
const months = 'january february march april may june july august september october november december'.split(' ');
const two = (n: number) => String(n).padStart(2, '0');
const eventWords = /\b(?:investigate|timeline|individual|raw|all (?:related )?(?:logs|events|faults)|show (?:me )?(?:logs|events)|event history|went offline|troubleshoot)\b/i;
const aggregate = /\b(?:group by|count|summarize|how many|timechart|chart|stats|total|average|per hour|hourly)\b/i;
const follow = /^(?:and |also |now |instead |what about |same |only |keep |include |add |filter |limit |group |break |show (?:them|those|the same|across|all (?:logs|events)(?:[.?]?$| (?:for (?:it|this|that|the same)|across|from the same)))|use |for |on )/i;

function calendarDay(text: string) {
    const named = text.match(/\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i);
    const month = named && months.findIndex(m => m === named[1].toLowerCase() || m.slice(0, 3) === named[1].toLowerCase());
    const iso = text.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/);
    const us = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/);
    if (iso) {return `${iso[1]}-${two(+iso[2])}-${two(+iso[3])}`;}
    if (us) {return `${us[3]}-${two(+us[1])}-${two(+us[2])}`;}
    return named && month !== null && month >= 0 ? `${named[3]}-${two(month + 1)}-${two(+named[2])}` : undefined;
}

export function investigationScope(text: string, previous?: Scope, clues = ''): Scope | undefined {
    const base = messageScope(text, previous?.unpinned ?? previous);
    if (!base || !clues) {return base;}
    const filters = { ...base.filters };
    const explicit = new Set(base.explicit);
    // Only isolated literal assignments are filters. Never run pasted SPL or
    // interpolate operators, wildcards, time modifiers or free-form notes.
    for (const line of clues.split(/\r?\n/)) {
        const match = line.trim().match(/^([a-zA-Z][\w.]{0,48})\s*=\s*(?:"([\w:.-]{1,80})"|([\w:.-]{1,80}))$/);
        if (!match) {continue;}
        const key = /^(?:index|sourcetype)$/i.test(match[1]) ? match[1].toLowerCase() : match[1];
        const value = match[2] ?? match[3];
        if (/^(?:earliest|latest|starttime|endtime|constructor|prototype)$/i.test(key) ||
            key in filters || (['index', 'sourcetype'].includes(key) && !identifier.test(value))) {continue;}
        if (base.excluded?.includes(key) || (base.excluded?.includes('fabric') &&
            /^(?:apic_host|controller_host|controllerHost)$/.test(key))) {continue;}
        filters[key] = value;
        explicit.add(key);
    }
    if (!explicit.has('fabric') && (filters.apic_host || filters.controller_host || filters.controllerHost)) {
        delete filters.fabric;
    }
    return { ...base, filters, explicit: [...explicit], unpinned: base };
}

function messageScope(text: string, previous?: Scope): Scope | undefined {
    // A new, explicitly named source starts its own investigation. A user
    // can still supply a missing source with “use index=…” on a follow-up.
    const newSource = /\b(?:index|sourcetype)\s*=/i.test(text) && !/^(?:use |keep |same |instead )/i.test(text);
    const prior = follow.test(text) && !newSource && !/\b(?:new search|switch to|different topic)\b/i.test(text)
        ? previous : undefined;
    const filters: Filters = { ...prior?.filters };
    const explicit = new Set(prior?.explicit);
    const excluded = new Set(prior?.excluded);
    let problem: string | undefined;
    if ((text.match(/\b(?:20\d\d-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/20\d\d|[a-z]+ \d{1,2},? 20\d\d)\b/gi)?.length ?? 0) > 1) {
        problem = 'Please choose a single calendar day or set a date range in the workspace and ask again.';
    }
    for (const [, key, value] of text.matchAll(/\b([a-zA-Z][\w.]{0,48})\s*=\s*"?([\w:.-]{1,80})"?(?=[\s,?]|[.]?$)/g)) {
        if (!/^(?:earliest|latest|starttime|endtime|constructor|prototype)$/i.test(key)) {
            const name = /^(?:sourcetype|index)$/i.test(key) ? key.toLowerCase() : key;
            filters[name] = value.replace(/\.$/, '');
            explicit.add(name);
            excluded.delete(name);
        }
    }
    for (const [, name, value] of text.matchAll(/\b(fabric|site|host|region|tenant|cluster|namespace|environment|controller)\s+["']?([a-z\d][\w.-]{1,63})/gi)) {
        if (!/^(?:on|in|with|name|is|and|or|the|by|of|from|instead|for|to|events?|logs?|status|health|errors?)$/i.test(value)) {
            excluded.delete(name.toLowerCase());
            explicit.delete(name.toLowerCase());
            filters[name.toLowerCase()] = value.replace(/\.$/, '');
        }
    }
    for (const [, key] of text.matchAll(/\bacross all (fabric|site|host|region|tenant|cluster|namespace|environment|controller)s\b/gi)) {
        excluded.add(key.toLowerCase());
        delete filters[key.toLowerCase()];
        explicit.delete(key.toLowerCase());
    }
    const mapping = text.match(/\b(?:use|mapped to)\s+(apic_host|controller_host|controllerHost)\s*=/i);
    if (prior?.filters.fabric && !explicit.has('fabric') && mapping && filters[mapping[1]]) {
        delete filters.fabric;
    }
    const entity = text.match(/\b(?:node|switch|router|device|server|pod|instance|gateway|worker|leaf|spine)-[a-z\d_-]*\d[\w-]*\b/i)?.[0] ?? prior?.entity;
    const duration = text.match(/\b(?:last|past) (\d{1,3}) (minutes?|hours?|days?)\b/i);
    const relative = duration && +duration[1] ? `-${duration[1]}${duration[2][0].toLowerCase()}` : undefined;
    const day = calendarDay(text) ?? (/\b(?:today|yesterday|last \d+|past \d+|workspace time)\b/i.test(text) ? undefined : prior?.day);
    const events = !aggregate.test(text) && (eventWords.test(text) || Boolean(prior?.events));
    if (!day && !events && !entity && !prior && !/\b(?:across apps|dashboards? and saved searches|discover sources)\b/i.test(text)) {return undefined;}
    if ((filters.index && !identifier.test(filters.index)) || (filters.sourcetype && !identifier.test(filters.sourcetype)) ||
        /\b(?:index|sourcetype)\s*=\s*"?[\w:.-]*\*/i.test(text)) {
        problem = 'Please specify a single concrete index or sourcetype for this investigation.';
    }
    return { ...(excluded.size ? { excluded: [...excluded] } : {}), day, relative: relative ?? (day || /workspace time/i.test(text) ? undefined : prior?.relative), entity, filters, events, topic: prior?.topic ?? text, explicit: [...explicit], problem };
}

// Only definitions visible to the session. Never execute a dashboard query,
// expand tokens, or include dashboard bodies or field values in model input.
export function dashboardQueries(xml: string): string[] {
    if (xml.length > 350000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) {return [];}
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) {return [];}
    const queries = Array.from(doc.getElementsByTagName('query'), n => n.textContent ?? '');
    const studio = doc.getElementsByTagName('definition')[0]?.textContent;
    if (studio) {
        try {
            const sources: Record<string, {options?: {query?: string}}> = JSON.parse(studio).dataSources;
            for (const item of Object.values(sources)) {
                if (typeof item?.options?.query === 'string') {queries.push(item.options.query);}
            }
        } catch {return queries;}
    }
    return queries.slice(0, 60);
}

interface Definition {
    name: string;
    acl?: { sharing?: string };
    content: { disabled?: boolean | string; label?: string; search?: string; 'eai:data'?: string };
}
async function definitions(views: boolean, term: string, signal: AbortSignal) {
    const field = views ? 'eai:data' : 'search';
    const route = views ? 'data/ui/views' : 'saved/searches';
    const params = new URLSearchParams({ output_mode: 'json', count: views ? '10' : '25',
        search: `(${field}="*:${term}:*" OR title="*${term}*" OR ${field}="*=${term}*")` });
    params.append('f', field);
    params.append('f', 'label');
    params.append('f', 'disabled');
    const res = await fetch(createRESTURL(`${route}?${params}`, { owner: '-', app: '-' }), { ...getDefaultFetchInit(), signal });
    if (!res.ok || Number(res.headers.get('content-length')) > 3000000) {throw new Error('Unavailable definitions');}
    const entries: Definition[] = (await res.json()).entry ?? [];
    return entries.flatMap(({ name, acl, content }) => {
        if (!['global', 'app'].includes(acl?.sharing ?? '') || /^(1|true)$/i.test(String(content.disabled))) {return [];}
        const queries = views ? dashboardQueries(content['eai:data'] ?? '') : [content.search ?? ''];
        return queries.map(search => ({ title: `${views ? 'Dashboard' : 'Saved search'} · ${content.label || name}`, search }));
    });
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/);
const generic = new Set('give create please related list me want see raw individual timeline troubleshooting show generate spl create draft investigate why show all related search searches logs events log event index sourcetype cisco data from the for about this that where with how what and across find dashboard dashboards saved using went offline node fabric'.split(' '));
function hints(topic: string, items: {title: string; search: string}[]) {
    const tokens = words(topic).filter(w => /^[a-z][a-z0-9]{2,31}$/.test(w) && !generic.has(w));
    const candidates = items.flatMap(({ title, search }) => {
        if (!search || /\|\s*makeresults\b|\$[^$]+\$|(?:password|secret|api_key)\s*=/i.test(search)) {return [];}
        const base = search.slice(0, 6000);
        const types = [...base.matchAll(/\bsourcetype\s*=\s*"?([\w:.-]+)(?=["\s)]|$)/gi)].map(m => m[1]).filter(v => identifier.test(v));
        for (const list of base.matchAll(/\bsourcetype\s+IN\s*\(([^)]{1,800})\)/gi)) {
            types.push(...list[1].split(',').map(t => t.trim().replace(/^"|"$/g, '')).filter(t => identifier.test(t)));
        }
        return types.map(type => ({ type, title, score: tokens.filter(t => words(type).includes(t)).length }));
    }).filter(c => c.score).sort((a, b) => b.score - a.score);
    const term = tokens.find(t => candidates.some(c => words(c.type).includes(t))) ?? tokens[0];
    return { term, candidates: candidates.filter(c => term && words(c.type).includes(term)) };
}

async function rows(search: string, range: Range, signal: AbortSignal): Promise<Filters[]> {
    const result = await oneShot({ search, earliest_time: range.earliest, latest_time: range.latest, count: 120, max_time: 8 },
        { app: INSIGHTS_APP_ID }, {}, { ...getDefaultFetchInit(), signal });
    return result.results ?? [];
}

async function sourceHints(index: string, window: Range, signal: AbortSignal): Promise<string[]> {
    const params = new URLSearchParams({ source_hints: '1', index, earliest: window.earliest, latest: window.latest });
    const url = createRESTURL(`scd_ask_ai?${params}`, { app: INSIGHTS_APP_ID, owner: 'nobody' });
    const response = await fetch(url, { ...getDefaultFetchInit(), cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]) });
    if (!response.ok) {return [];}
    const { hints: names } = await response.json();
    return Array.isArray(names) ? names.slice(0, 20).filter(v => typeof v === 'string' && identifier.test(v)) : [];
}

export async function discover(scope: Scope, records: readonly SearchbaseRecord[], range: Range | undefined, cancel: AbortSignal, previous?: Investigation) {
    const evidence: Investigation = { scope, fields: [], types: [], indexes: [], notes: [], sources: [] };
    cancel.throwIfAborted();
    if (scope.problem) {return { ...evidence, problem: scope.problem };}
    const { day, filters, topic } = scope;
    // The previous turn belongs to this drawer. Never share metadata between
    // users, replay a partial discovery, or cache a moving workspace window.
    if (previous?.sampledAt && day && previous.scope.day === day && topic === previous.scope.topic &&
        filters.index === previous.scope.filters.index && filters.sourcetype === previous.scope.filters.sourcetype &&
        Date.now() - previous.sampledAt < 60000) {
        return { ...previous, scope };
    }
    const signal = AbortSignal.any([cancel, AbortSignal.timeout(15000)]);
    if (scope.relative && !day) {evidence.range = { earliest: scope.relative, latest: 'now' };}
    if (day) {
        // Resolve calendar boundaries on the search head. Browser timezone and
        // adding 86400 seconds both give the wrong answer across DST changes.
        const date = new Date(day);
        if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) {
            evidence.problem = 'Please specify a valid calendar date.';
            return evidence;
        }
        date.setUTCDate(date.getUTCDate() + 1);
        const next = date.toISOString().slice(0, 10);
        const [times] = await rows(`| makeresults | eval start=strptime("${day}","%Y-%m-%d"), end=strptime("${next}","%Y-%m-%d") | table start end`,
            { earliest: '-1m', latest: 'now' }, signal).catch(() => []);
        cancel.throwIfAborted();
        if (!times || !(+times.end > +times.start) || !Number.isFinite(+times.end)) {
            evidence.problem = `Splunk couldn’t resolve ${day}. Check search access and try again.`;
            return evidence;
        }
        evidence.range = { earliest: String(+times.start), latest: String(+times.end) };
    }
    const initial = records.filter(r => !r.searchHidden && !r.searchInternal).map(r => ({ title: `Searchbase · ${r.searchName}`, search: r.search }));
    const { term } = hints(topic, initial);
    const external = term ? await Promise.all([false, true].map(views => definitions(views, term, signal).catch(() => {
        evidence.notes.push(`${views ? 'Dashboard' : 'Saved search'} definitions unavailable.`);
        return [];
    }))) : [];
    cancel.throwIfAborted();
    const { candidates } = hints(topic, [...external.flat(), ...initial]);
    evidence.sources = [...new Set(candidates.map(c => c.title))].slice(0, 6);
    const types = [...new Set(candidates.map(c => c.type))].slice(0, 10);
    if (filters.index && !filters.sourcetype) {types.length = 0;}
    if (filters.sourcetype) {types.splice(0, types.length, filters.sourcetype);}
    evidence.types = types.filter(t => identifier.test(t));
    if (filters.index && identifier.test(filters.index)) {evidence.indexes = [filters.index];}
    const window = evidence.range ?? range ?? { earliest: '-24h@h', latest: 'now' };
    if (!evidence.types.length && !evidence.indexes.length) {
        evidence.notes.push('No matching source hints found in the available definitions.');
        return evidence;
    }
    // Bucket metadata is advisory. Never turn a partial page into an SPL filter.
    const hintsForIndex = filters.index && evidence.indexes.length && !filters.sourcetype && window.earliest && window.latest
        ? sourceHints(filters.index, window, signal).catch(() => []) : undefined;
    const clause = evidence.types.map(t => `sourcetype="${t}"`).join(' OR ');
    const typeFilter = clause ? ` (${clause})` : '';
    const predicate = `index=${evidence.indexes.length ? `"${evidence.indexes[0]}"` : '*'}${typeFilter}`;
    try {
        const pairs = await rows(`| tstats count where ${predicate} by index sourcetype | fields index sourcetype | head 30`, window, signal);
        const indexes = pairs.map(p => p.index).filter(v => v && identifier.test(v));
        if (!indexes.length) {evidence.notes.push('No matching index metadata returned for this period.');return evidence;}
        if (!filters.index && indexes.length === pairs.length && pairs.length < 30 && new Set(indexes).size <= 12) {
            evidence.indexes = [...new Set(indexes)];
        } else if (!filters.index) {
            evidence.notes.push('Index metadata was incomplete. The search uses the matching sourcetypes across accessible indexes.');
        }
        const sample = evidence.indexes.length
            ? `index IN (${evidence.indexes.map(name => `"${name}"`).join(', ')})${typeFilter}`
            : predicate;
        // fieldsummary includes fields with count=0. Do not convert those
        // names into hard filters. Only field names leave the search head.
        const fields = await rows(`search ${sample} | head 100 | fieldsummary maxvals=1 | where count>0 | table field | head 120`, window, signal);
        evidence.fields = fields.map(f => f.field).filter(v => v && identifier.test(v) && !/password|secret|token|credential/i.test(v));
        if (day && evidence.fields.length && fields.length < 120 && !evidence.notes.length) {
            evidence.sampledAt = Date.now();
        }
    } catch {
        cancel.throwIfAborted();
        evidence.notes.push('Splunk metadata checks were unavailable or timed out.');
    }
    if (hintsForIndex) {
        const names = await hintsForIndex;
        cancel.throwIfAborted();
        if (names.length) {
            evidence.sourceHints = names;
            evidence.notes.push(`MCP sourcetype suggestions for ${filters.index} · ${names.join(', ')}`);
        }
    }
    return evidence;
}

function boundary(entity: string) {
    return `| regex _raw="(?i)(?<![a-z0-9_-])${entity}(?![a-z0-9_-])"`;
}

export function eventSearch(evidence: Investigation): AssistantAnswer | undefined {
    const { scope, range, indexes, types, fields } = evidence;
    const { filters, day, entity } = scope;
    if (!scope.events || (!types.length && !filters.index) || (!entity && !Object.keys(filters).length)) {return undefined;}
    const clauses: string[] = [];
    const missing: string[] = [];
    if (indexes.length) {clauses.push(`(${indexes.map(i => `index="${i}"`).join(' OR ')})`);}
    else {clauses.push('index=*');}
    if (types.length) {clauses.push(`(${types.map(t => `sourcetype="${t}"`).join(' OR ')})`);}
    if (range) {clauses.push(`earliest=${range.earliest} latest=${range.latest}`);}
    if (entity) {clauses.push(`"${entity}"`);}
    for (const [key, value] of Object.entries(filters)) {
        if (key === 'index' || key === 'sourcetype') {continue;}
        const names = fields.filter(f => [key, `${key}name`, `${key}_name`].includes(f.toLowerCase()) && /^\w+$/.test(f));
        if (names.length && !scope.explicit.includes(key)) {
            clauses.push(`(${names.map(f => `${f}="${value}"`).join(' OR ')})`);
        } else if (scope.explicit.includes(key) || key === 'host') {
            clauses.push(`${key}="${value}"`);
        } else {
            clauses.push(`"${value}"`);
            missing.push(`${key} “${value}”`);
        }
    }
    const details = [entity, ...Object.entries(filters).map(([k, v]) => `${k}=${v}`), day ?? scope.relative].filter(Boolean).join(' · ');
    // For event investigations build the base from verified identifiers.
    // Never inherit aggregation, sample filters, or an inferred root cause.
    const spl = [clauses.join(' '), entity && boundary(entity)].filter(Boolean).join('\n');
    const caution = missing.length ? `No matching field was confirmed for ${missing.join(', ')}. This uses a text match, which can miss events and cannot confirm attribution. ` : '';
    const controller = fields.find(f => /^(?:apic_host|controller_host|controllerHost)$/i.test(f));
    const mapping = controller ? `If you know the controller mapping, reply “Use ${controller}=…” with its value.` : 'Check the controller mapping.';
    const help = missing.length && filters.fabric
        ? `${mapping} To compare events without the fabric filter, ask “Show across all fabrics”. `
        : '';
    return {
        search: { title: `Event investigation${details ? ` · ${details}` : ''}`.slice(0, 160), spl },
        explanation: `${caution}${help}Returns individual matching events with their original fields and timestamps. Review the event details and surrounding changes before drawing conclusions. No incident cause has been verified.`,
    };
}

export function applyScope(answer: AssistantAnswer, evidence: Investigation): AssistantAnswer {
    const { scope, range, problem } = evidence;
    if (problem) {return { explanation: problem };}
    const events = eventSearch(evidence);
    if (events) {
        // Keep populated identity fields visible even if the model omitted
        // them. These are suggestions only, never inferred filter values.
        const identity = evidence.fields.filter(field => /^(?:apic_host|controller_host|controllerHost|dn|object_path)$/i.test(field));
        const suggested = [...new Set([...identity, ...(answer.suggestedFields ?? [])])]
            .filter(field => evidence.fields.includes(field)).slice(0, 8);
        if (suggested.length) {events.explanation += ` Suggested fields to inspect include ${suggested.join(', ')}.`;}
        return events;
    }
    const draft = answer.search;
    if (!draft) {return answer;}
    const { spl } = draft;
    const first = spl.split('|')[0];
    if (scope.events && /\|\s*(?:stats|timechart|chart|top|rare|dedup|head|tail|table)\b/i.test(spl)) {
        return { explanation: 'Which index or sourcetype should I use for individual events?' };
    }
    const required = [scope.entity, ...Object.values(scope.filters)].filter(Boolean);
    if (required.some(value => value && !first.toLowerCase().split(/[^\w:.-]+/).includes(value.toLowerCase()))) {
        return { explanation: `I couldn’t preserve all requested filters (${required.join(', ')}). Which source and field names should I use?` };
    }
    if (!range || !scope.day) {return answer;}
    if (!first.trim() || /\b(?:earliest|latest)\s*=/i.test(first.replace(new RegExp(`\\b(?:earliest=${range.earliest}|latest=${range.latest})\\b`, 'g'), '')) || /\b(?:earliest|latest)\s*=/i.test(spl.slice(first.length))) {
        return { explanation: `I couldn’t confirm the time range for ${scope.day}. Please specify an index for that day.` };
    }
    const base = first.replace(/\b(?:earliest|latest)=\d+\b/g, '').trim();
    return { ...answer, search: { ...draft, spl: `${base} earliest=${range.earliest} latest=${range.latest} ${spl.slice(first.length)}`.trim() } };
}
