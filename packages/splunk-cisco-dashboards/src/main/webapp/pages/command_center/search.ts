/** Search only the mounted section or the requested detail, in the viewer's context. */
import { useEffect, useMemo, useState } from 'react';

import {
    getSearchbaseCatalogue,
    type SearchbaseRecord,
} from '@/common/services/searchbaseCatalogue';
import {
    classifySearchDispatchError,
    DEFAULT_DISPATCH_PRIORITY,
    getSearchAppContext,
    INTERACTIVE_DRILLDOWN_PRIORITY,
    runSearch,
} from '@/common/services/splunkSearchService';

import trafficPlan from './trafficPlan.json';
import type { CenterPanel } from './catalog';
import type { PrepareSearch } from './scope';

type Source = Pick<CenterPanel, 'id' | 'searchId' | 'spl' | 'summaryOnly' | 'metric'> & { resolved?: SearchbaseRecord; app?: string };
type Range = { earliest: string; latest: string };
export type CenterRow = Record<string, unknown>;

export interface CenterSearchState {
    record: SearchbaseRecord | null;
    spl: string;
    app: string;
    rows: CenterRow[];
    rowLimitReached: boolean;
    loading: boolean;
    error: string | null;
    hint?: string;
}

type Results = Record<string, CenterSearchState>;
const ROW_LIMIT = 1000;
// Combine only the three shipped definitions, in one dispatch context. Any
// customized or scoped search, missing record or direct link runs independently.
const trafficInputs = Object.entries(trafficPlan.inputs);
function matchingTrafficGroup(sources: readonly Source[], entries: SearchbaseRecord[], app: string, prepare?: PrepareSearch) {
    return trafficInputs.every(([key, input]) => {
        if (!sources.some(source => source.searchId === key)) { return false; }
        const item = entries.find(entry => entry.id === key);
        if (!item || (item.dispatchContext || getSearchAppContext()) !== app) { return false; }
        const original = item.search.trim();
        const effective = prepare ? prepare(key, original, true) : original;
        return effective.replace(/\s*\|/g, '|') === input.original.replace(/\s*\|/g, '|');
    });
}

const pending = (): CenterSearchState => ({
    record: null,
    spl: '',
    app: getSearchAppContext(),
    rows: [],
    rowLimitReached: false,
    loading: true,
    error: null,
});

// Some packaged searches supply explanatory rows for Studio when the dataset
// is empty. A measured zero, including a zero failure rate, is still valid.
const emptyLabels = new Set([
    'No data', 'No telemetry', 'No XDR telemetry', 'No score telemetry',
    'No denied or fraud MFA events', 'No denied access events', 'No VPN failure events',
    'No observations in selected scope / time', 'No reporting devices', 'No tagged endpoints',
    'No tagged authentication activity', 'No non-default SGT activity', 'No observed bindings',
    'No attributed zero-coverage sites', 'No external destination traffic', 'No file artifacts',
    'No blocked decisions', 'No active incidents',
]);

const panelRows = (rows: CenterRow[]): CenterRow[] => {
    // Studio's appendpipe fallbacks emit either one row or two sparkline points.
    if (rows.length > 2 || rows.length === 0) { return rows; }
    const emptyCount = (row: CenterRow) =>
        ['_empty', '_source_count', '_rows', 'dashboard_shape_count'].some((field) =>
            row[field] === 0 || row[field] === '0'
        );
    if (rows.every(emptyCount)) { return []; }
    const noDataMessage = /^No (?:matching .*telemetry|qualifying observations\.|Meraki access-point telemetry was found|blocked flows were found)/;
    const placeholder = rows.length === 1 && [...Object.keys(rows[0]), ...Object.values(rows[0])]
        .some((value) => typeof value === 'string' && (emptyLabels.has(value) || noDataMessage.test(value)));
    return placeholder ? [] : rows;
};

const failureMessage = (error: unknown): string => {
    const { httpStatus, reason } = classifySearchDispatchError(error);
    if (httpStatus === 401 || httpStatus === 403) {
        return 'Check your Splunk session and search permissions.';
    }
    if (reason === 'capacity_limited') {
        return 'Splunk has reached its concurrent search limit. Refresh when capacity is available.';
    }
    return 'Splunk could not complete this search. Open in Search to inspect it.';
};

const useSearches = (
    sources: readonly Source[],
    { earliest, latest }: Range,
    refreshToken: number,
    drilldown: boolean,
    prepare?: PrepareSearch,
): Results => {
    // Two tabs can reuse a Studio data source ID. Tie results to this exact
    // request so even the render before the effect cleanup cannot show stale rows.
    const request = useMemo(() => ({
        sources, earliest, latest, refreshToken, drilldown, prepare,
        initial: Object.fromEntries(sources.map(({ id }) => [id, pending()])),
    }), [sources, earliest, latest, refreshToken, drilldown, prepare]);
    const [state, setState] = useState({ request, results: request.initial });

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        const publish = (id: string, result: CenterSearchState) => {
            if (!signal.aborted) {
                setState((previous) => ({
                    request,
                    results: {
                        ...(previous.request === request ? previous.results : request.initial),
                        [id]: result,
                    },
                }));
            }
        };
        // Searchbase caches the current-app catalogue and retries failed loads.
        // Inline Runtime Security chains do not depend on its availability.
        const catalogue = request.sources.some((source) => source.searchId)
            ? getSearchbaseCatalogue({ includeHidden: true }).catch(() => null)
            : null;

        const load = async ({ id, searchId, spl: pipeline, summaryOnly, metric, resolved, app: context }: Source) => {
            const entries = searchId ? await catalogue : null;
            if (signal.aborted) { return; }
            // Studio references are stanza IDs. Only configured drilldowns may
            // carry a legacy search name, and an exact ID always takes priority.
            const record = resolved ?? entries?.find((item) => item.id === searchId)
                ?? (request.drilldown ? entries?.find((item) => item.searchName === searchId) : null)
                ?? null;
            let spl = (searchId ? record?.search : pipeline)?.trim() || '';
            if (spl && request.prepare) {
                try {
                    spl = request.prepare(searchId || id, spl, Boolean(searchId));
                } catch {
                    publish(id, { ...pending(), loading: false, error: 'Unable to apply this filter. Clear it and try again.' });
                    return;
                }
                if (!spl && id === 'mod_selected_issue_detail') {
                    publish(id, { ...pending(), loading: false, hint: 'Select an issue to load its details.' });
                    return;
                }
            }
            const app = context || record?.dispatchContext || getSearchAppContext();
            const panel = { ...pending(), record, spl, app };
            if (!spl) {
                const error = searchId && !entries
                    ? 'Could not load Searchbase. Refresh to try again.'
                    : 'This search is unavailable. Check the search definition and permissions.';
                publish(id, { ...panel, loading: false, error });
                return;
            }
            publish(id, panel);
            try {
                // The app dispatcher shares identical in-flight queries, bounds
                // concurrency and releases queued jobs when the section changes.
                // Inventory counters project one field from the same aggregate row.
                // Dispatch the identical parent once and keep the original SPL for links.
                const projection = `\n| fields ${metric}`;
                const shared = !searchId && summaryOnly && metric && /^(gap|fw)_kpi_/.test(id)
                    && spl.endsWith(projection);
                const input = trafficInputs.find(([key]) => key === searchId)?.[1];
                const batch = input && entries && !request.drilldown
                    && matchingTrafficGroup(request.sources, entries, app, request.prepare);
                const execute = (query: string, count: number) => runSearch({
                    spl: query, appContext: app, earliestTime: request.earliest, latestTime: request.latest,
                    signal, count, tag: `command-center:${record?.id || id}`,
                    dispatchPriority: request.drilldown ? INTERACTIVE_DRILLDOWN_PRIORITY : DEFAULT_DISPATCH_PRIORITY,
                });
                // predict reports a job error before appendpipe can handle sparse
                // history. Count only populated buckets in this exact time range.
                const forecast = id === 'capacity_predict' && !searchId
                    ? spl.indexOf('| predict users as predicted ') : -1;
                if (forecast > 0) {
                    const history = await execute(`${spl.slice(0, forecast)}| stats count(users) as populated`, 1);
                    if (signal.aborted) { return; }
                    const populated = Number((history.results[0] as CenterRow | undefined)?.populated);
                    if (history.cachedFailure || !Number.isFinite(populated)) {
                        throw new Error('Could not check forecast history');
                    }
                    if (populated < 2) {
                        publish(id, {
                            ...panel,
                            loading: false,
                            hint: 'The forecast needs at least two hours with user counts. Try a longer time range or check Cisco Spaces data.',
                        });
                        return;
                    }
                }
                const individual = () => execute(shared ? spl.slice(0, -projection.length) : spl, ROW_LIMIT);
                let rows: CenterRow[];
                let failed = false;
                if (batch && input) {
                    const response = await execute(trafficPlan.query, ROW_LIMIT * trafficInputs.length);
                    if (response.cachedFailure) { throw new Error('Traffic aggregate unavailable'); }
                    rows = (response.results as CenterRow[]).filter(row => row.ccKind === input.kind)
                        .map(row => Object.fromEntries(input.columns.map(key => [key, row[key]])));
                } else {
                    const response = await individual();
                    rows = response.results as CenterRow[];
                    failed = Boolean(response.cachedFailure);
                }
                publish(id, {
                    ...panel,
                    rows: shared && metric ? panelRows(rows).map(row => ({ [metric]: row[metric] })) : panelRows(rows),
                    rowLimitReached: rows.length >= ROW_LIMIT,
                    loading: false,
                    error: failed ? 'This search failed earlier. Reload the page to retry.' : null,
                });
            } catch (error) {
                publish(id, { ...panel, loading: false, error: failureMessage(error) });
            }
        };
        request.sources.forEach((source) => { void load(source); });
        return () => controller.abort();
    }, [request]);
    return state.request === request ? state.results : request.initial;
};

export const useCommandCenterSearch = (
    panels: readonly CenterPanel[], range: Range, refreshToken: number,
    panel?: CenterPanel, detail?: string, prepare?: PrepareSearch,
): Results => {
    // Retain the section's results when drilling in. A bookmarked investigation
    // or a time change inside one only needs the visible search.
    const { earliest, latest } = range;
    const scope = useMemo(() => ({ panels, earliest, latest, refreshToken, prepare }),
        [panels, earliest, latest, refreshToken, prepare]);
    const [mounted, setMounted] = useState<typeof scope>();
    const overview = !panel && !detail;
    useEffect(() => {
        if (overview) {setMounted(scope);}
    }, [overview, scope]);
    const active = overview || mounted === scope;
    const sources = useMemo(() => {
        if (active) {return panels;}
        return panel && !detail ? [panel] : [];
    }, [active, panels, panel, detail]);
    return useSearches(sources, range, refreshToken, false, prepare);
};

export const useCenterDrilldown = (
    searchId: string | undefined, range: Range, refreshToken: number, prepare?: PrepareSearch,
): CenterSearchState | null => {
    const detail = useMemo(() => searchId ? [{ id: 'detail', searchId }] : [], [searchId]);
    return useSearches(detail, range, refreshToken, true, prepare).detail ?? null;
};

// Workspace tiles can belong to another provider or use an inline SPL override.
// Use the exact resolved pipeline and context, without another catalogue lookup.
export function useWorkspacePanel(record: SearchbaseRecord | null, spl: string, app: string | undefined,
    range: Range, refreshToken: number, enabled: boolean) {
    const sources = useMemo(() => enabled ? [{ id: 'workspace', resolved: record ?? undefined, spl, app }] : [],
        [enabled, record, spl, app]);
    return useSearches(sources, range, refreshToken, true).workspace;
}
