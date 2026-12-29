const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { act, createElement } = require('react');
const ts = require('typescript');
const { Window } = require('happy-dom');

// Keep the app's actual coalescing, queue and cancellation behavior. Only the
// Searchbase transport and the Splunk Web boundary are supplied by the test.
function load(file, dependencies) {
    const fileName = path.join(__dirname, '../src/main/webapp', file);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
        fileName,
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    const target = {};
    new Function('exports', 'require', outputText)(target, (name) => dependencies[name] || require(name));
    return target;
}

const range = { earliest: '-4h', latest: 'now' };
const record = (id, search, app = 'network') => ({
    id, searchName: `Label for ${id}`, search, dispatchContext: app,
});

function harness(t, catalog) {
    const win = new Window({ url: 'http://localhost/en-US/app/test/command_center_zta' });
    win.$C = {};
    const calls = [];
    const fetch = (app, { body, signal }) => new Promise((resolve, reject) => {
        calls.push({
            app, fields: Object.fromEntries(new URLSearchParams(body)), signal,
            reply: (results, status = 200) => resolve({ status, json: async () => ({ results }) }),
        });
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
    const globals = { window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true, fetch };
    const saved = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
    Object.assign(globalThis, globals);
    const root = require('react-dom/client').createRoot(win.document.createElement('div'));
    t.after(async () => {
        await act(async () => root.unmount());
        for (const [key, descriptor] of saved) {
            if (descriptor) { Object.defineProperty(globalThis, key, descriptor); }
            else { delete globalThis[key]; }
        }
        await win.happyDOM.close();
    });
    const dispatcher = load('common/services/splunkSearchService.js', {
        '@splunk/splunk-utils/search': { addLeadingSearchCommand: (spl) => spl },
        '@splunk/splunk-utils/url': { createRESTURL: (_, { app }) => app },
        '@splunk/splunk-utils/fetch': {
            getDefaultFetchInit: () => ({}), handleResponse: () => (res) => res.json(), findErrorMessage: () => undefined,
        },
    });
    const { useCommandCenterSearch, useCenterDrilldown } = load('pages/command_center/search.ts', {
        './trafficPlan.json': require('../src/main/webapp/pages/command_center/trafficPlan.json'),
        '@/common/services/searchbaseCatalogue': { getSearchbaseCatalogue: catalog },
        '@/common/services/splunkSearchService': dispatcher,
    });
    const frames = [];
    const Harness = ({ panels, time, refresh, panel, detail, prepare }) => {
        const state = useCommandCenterSearch(panels, time, refresh, panel, detail, prepare);
        const drilldown = useCenterDrilldown(detail, time, refresh, prepare);
        frames.push({ state, drilldown });
        return null;
    };
    return {
        calls, frames,
        show: (panels, { time = range, refresh = 0, panel, detail, prepare } = {}) =>
            act(async () => root.render(createElement(Harness, { panels, time, refresh, panel, detail, prepare }))),
        get state() { return frames.at(-1).state; },
        get detail() { return frames.at(-1).drilldown; },
    };
}

test('active panels share one dispatch per SPL, app and time, with bounded concurrency and eager cancellation', async (t) => {
    const records = [
        record('a', 'alpha'), record('copy', 'alpha'), record('b', 'alpha', 'other'),
        record('queued', 'queued search'), record('later', 'later search'), record('new', 'next tab'),
    ];
    const ui = harness(t, async (options) => {
        assert.deepEqual(options, { includeHidden: true });
        return records;
    });
    const panels = records.slice(0, 5).map(({ id }) => ({ id, searchId: id }));
    await ui.show(panels);
    assert.deepEqual(ui.calls.map((call) => call.app), ['network', 'other']);
    const { fields } = ui.calls[0];
    assert.deepEqual([fields.earliest_time, fields.latest_time, fields.count], ['-4h', 'now', '1000']);
    assert.equal(ui.state.queued.loading, true);
    assert.equal(ui.state.copy.record.id, 'copy');
    await act(async () => ui.calls[0].reply([{ count: '0' }]));
    assert.deepEqual(ui.state.a.rows, [{ count: '0' }]);
    assert.deepEqual(ui.state.copy.rows, ui.state.a.rows);
    assert.equal(ui.calls.length, 3);
    await ui.show(panels, { time: { ...range } });
    assert.equal(ui.calls.length, 3, 'a render with the same time does not restart a search');
    const start = ui.frames.length;
    await ui.show([{ id: 'a', searchId: 'new' }]);
    assert.equal(ui.calls[1].signal.aborted, true);
    assert.equal(ui.calls[2].signal.aborted, true);
    assert.equal(ui.calls[3].fields.search, 'next tab', 'the queued old search was discarded');
    for (const { state } of ui.frames.slice(start)) {
        assert.deepEqual(Object.keys(state), ['a']);
        assert.deepEqual(state.a.rows, [], 'the first render of a reused ID cannot flash the old data');
    }
});

test('Studio placeholders are neutral, real zero measurements and mixed results are kept', async (t) => {
    const ui = harness(t, async () => []);
    const panels = [{ id: 'chart', spl: 'base | fields count' }];
    const cases = [
        [[{ _empty: '0', count: 0 }], []],
        [[{ _source_count: 0, count: '0' }, { _source_count: 0, count: '0' }], []],
        [[{ 'No matching telemetry was found. Check the time range.': 0 }], []],
        [[{ message: 'No qualifying observations. Check source fields.' }], []],
        [[{ count: 0 }], [{ count: 0 }]],
        [[{ Status: 'No data' }, { Status: 'Active' }], [{ Status: 'No data' }, { Status: 'Active' }]],
    ];
    for (const [refresh, [rows, expected]] of cases.entries()) {
        await ui.show(panels, { refresh });
        await act(async () => ui.calls[refresh].reply(rows));
        assert.deepEqual(ui.state.chart.rows, expected);
        assert.equal(ui.state.chart.loading, false);
        assert.equal(ui.state.chart.error, null);
    }
});

test('details are opt-in, use configured names or IDs and do not re-run the parent', async (t) => {
    const records = [record('tile', 'main'), record('legacy', 'drill'), record('Label for tile', 'exact ID')];
    const ui = harness(t, async () => records);
    const panels = [{ id: 'chart', searchId: 'tile' }];
    await ui.show(panels);
    assert.equal(ui.detail, null);
    await ui.show(panels, { detail: 'Label for legacy' });
    assert.equal(ui.calls[1].fields.search, 'drill');
    await ui.show(panels, { detail: 'Label for tile' });
    assert.equal(ui.calls[1].signal.aborted, true);
    assert.equal(ui.calls[2].fields.search, 'exact ID');
    await ui.show(panels);
    assert.equal(ui.detail, null);
    assert.equal(ui.calls[2].signal.aborted, true);
    assert.equal(ui.calls[0].signal.aborted, false);
    assert.equal(ui.calls.length, 3);
});

test('an old catalogue response cannot start a job and inline chains are independent of Searchbase', async (t) => {
    let resolve;
    const ui = harness(t, () => new Promise((done) => { resolve = done; }));
    await ui.show([{ id: 'x', searchId: 'old' }]);
    const panels = [{ id: 'x', spl: 'base | fields count' }];
    await ui.show(panels);
    await act(async () => resolve([record('old', 'stale')]));
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.calls[0].app, 'splunk-cisco-dashboards');
    assert.equal(ui.state.x.spl, 'base | fields count');
    await ui.show(panels, { time: { earliest: '100', latest: '200' } });
    assert.equal(ui.calls[0].signal.aborted, true);
    assert.equal(ui.calls[1].fields.earliest_time, '100');
    assert.equal(ui.calls[1].fields.latest_time, '200');
    await act(async () => ui.calls[1].reply(Array(1000).fill({ count: 1 })));
    assert.equal(ui.state.x.rowLimitReached, true);
    await ui.show(panels, { time: { earliest: '100', latest: '200' }, refresh: 1 });
    assert.equal(ui.calls.length, 3);
    assert.equal(ui.state.x.rowLimitReached, false);
    await act(async () => ui.calls[2].reply([{ Status: 'No data', count: 0 }]));
    assert.deepEqual(ui.state.x.rows, []);
    assert.equal(ui.state.x.error, null);
});

test('missing stanzas, access errors and empty results are distinct, with no fallback dispatch', async (t) => {
    const panels = [
        { id: 'absent', searchId: 'missing', spl: 'must not run' },
        { id: 'denied', searchId: 'denied' },
        { id: 'empty', searchId: 'empty' },
    ];
    let ready = false;
    const ui = harness(t, async () => {
        if (!ready) { throw Error('offline'); }
        return [record('denied', 'restricted'), record('empty', 'empty')];
    });
    await ui.show(panels);
    assert.match(ui.state.absent.error, /load Searchbase/);
    assert.equal(ui.calls.length, 0);
    ready = true;
    await ui.show(panels, { refresh: 1 });
    assert.equal(ui.calls.length, 2);
    assert.match(ui.state.absent.error, /unavailable/);
    assert.equal(ui.state.absent.loading, false);
    assert.equal(ui.state.absent.spl, '');
    t.mock.method(console, 'error', () => {});
    await act(async () => {
        ui.calls[0].reply([], 403);
        ui.calls[1].reply([]);
    });
    assert.match(ui.state.denied.error, /permissions/);
    assert.equal(ui.state.denied.spl, 'restricted');
    assert.equal(ui.state.empty.error, null);
    assert.deepEqual(ui.state.empty.rows, []);
});

test('bookmarks, time changes and refreshes in an investigation do not dispatch hidden panels', async t => {
    const ui = harness(t, async () => [record('driver', 'related search')]);
    const panel = { id: 'selected', spl: 'panel results' };
    const panels = [{ id: 'sibling', spl: 'other search' }, panel];
    await ui.show(panels, { panel, detail: 'driver' });
    assert.deepEqual(ui.calls.map(c => c.fields.search), ['related search']);
    await act(async () => ui.calls[0].reply([{ count: 1 }]));
    await ui.show(panels, { panel });
    assert.deepEqual(ui.calls.map(c => c.fields.search), ['related search', 'panel results']);
    await act(async () => ui.calls[1].reply([{ count: 2 }]));
    await ui.show(panels);
    assert.deepEqual(Object.keys(ui.state), ['sibling', 'selected']);
    const count = ui.calls.length;
    await ui.show(panels, { panel });
    assert.equal(ui.calls.length, count, 'opening the panel reuses already loaded results');
    const time = { earliest: '-15m', latest: 'now' };
    await ui.show(panels, { time, panel });
    assert.equal(ui.calls.length, count + 1);
    assert.equal(ui.calls.at(-1).fields.search, 'panel results');
    await ui.show(panels, { time, refresh: 1, panel, detail: 'driver' });
    assert.equal(ui.calls.length, count + 2);
    assert.equal(ui.calls.at(-1).fields.search, 'related search');
});

test('a pivot refreshes only its destination and a missing or invalid filter cannot run unscoped SPL', async t => {
    const ui = harness(t, async () => []);
    const panel = { id: 'mod_selected_issue_detail', spl: 'search IssueName="$selected_issue$"' };
    const panels = [panel, { id: 'sibling', spl: 'search other' }];
    const prepare = (id, spl) => id === panel.id ? '' : spl;
    await ui.show(panels, { prepare });
    assert.deepEqual(ui.calls.map(c => c.fields.search), ['search other']);
    assert.match(ui.state[panel.id].hint, /Select an issue/);
    await ui.show(panels, { panel, prepare: (_id, spl) => spl.replace('$selected_issue$', 'Switch down') });
    assert.deepEqual(ui.calls.map(c => c.fields.search), ['search other', 'search IssueName="Switch down"']);
    assert.equal(ui.calls[0].signal.aborted, true);
    await ui.show(panels, { panel, prepare: () => { throw new Error('Invalid filter'); } });
    assert.match(ui.state[panel.id].error, /Unable to apply/);
    assert.equal(ui.calls.length, 2);
});

test('every Command Center drilldown dispatches the bound search in the selected time and app', async t => {
    const { readCommandCenters } = require('../src/main/webapp/pages/command_center/definitions.cjs');
    const { centers, searchTitles } = JSON.parse(readCommandCenters());
    const sections = Object.values(centers).flatMap(center => center.tabs).flatMap(tab => tab.sections);
    const records = Object.keys(searchTitles).map(id => record(id, 'search id=' + id));
    const ui = harness(t, async () => records);
    let count = 0;
    for (const section of sections) {
        for (const panel of [...section.panels, undefined]) {
            if (panel?.searchId && !panel.summaryOnly) {
                assert.ok(panel.drilldownIds.length, panel.searchId);
            }
            for (const detail of panel?.drilldownIds ?? section.relatedIds ?? []) {
                await ui.show(section.panels, { panel, detail, refresh: ++count });
                assert.equal(ui.calls.length, count);
                const job = ui.calls.at(-1);
                assert.equal(job.app, 'network');
                assert.equal(job.fields.search, 'search id=' + detail);
                assert.equal(job.fields.earliest_time, range.earliest);
                assert.equal(job.fields.latest_time, range.latest);
                await act(async () => job.reply([{ count: 1 }]));
                assert.equal(ui.detail.record.id, detail);
            }
        }
    }
    assert.equal(count, 355);
});

test('coverage counters share one aggregate per tab while preserving field-specific results and SPL', async t => {
    const { readCommandCenters } = require('../src/main/webapp/pages/command_center/definitions.cjs');
    const { centers } = JSON.parse(readCommandCenters());
    const ui = harness(t, async () => []);
    for (const id of ['coverage', 'firewalls']) {
        const panels = centers.inventory.tabs.find(tab => tab.id === id).sections[0].panels.filter(p => p.summaryOnly);
        assert.equal(panels.length, 4);
        const before = ui.calls.length;
        await ui.show(panels);
        assert.equal(ui.calls.length, before + 1);
        const call = ui.calls.at(-1);
        const row = Object.fromEntries(panels.map((p, i) => [p.metric, String(i)]));
        await act(async () => call.reply([row]));
        for (const p of panels) {
            assert.equal(ui.state[p.id].spl, p.spl);
            assert.equal(p.spl, call.fields.search + '\n| fields ' + p.metric);
            assert.deepEqual(ui.state[p.id].rows, [{ [p.metric]: row[p.metric] }]);
        }
    }
});

test('service traffic shares a scan only for matching originals in the same app and scope', async t => {
    const plan = require('../src/main/webapp/pages/command_center/trafficPlan.json');
    const records = Object.entries(plan.inputs).map(([id, spec]) => record(id, spec.original));
    const ui = harness(t, async () => records);
    const panels = records.map(({ id }) => ({ id, searchId: id }));
    await ui.show(panels);
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.calls[0].fields.search, plan.query);
    assert.equal(ui.calls[0].fields.count, '3000');
    await act(async () => ui.calls[0].reply([
        { ccKind: 'A', Records: '12', Application: 'HTTP', Denied: '5' },
        { ccKind: 'D', Records: '14', Denied: '6' },
    ]));
    const [app, decisions, remote] = records;
    assert.equal(ui.state[app.id].spl, app.search);
    assert.equal(ui.state[app.id].rows[0].Application, 'HTTP');
    assert.equal('Denied' in ui.state[app.id].rows[0], false);
    assert.equal(ui.state[decisions.id].rows[0].Denied, '6');
    assert.deepEqual(ui.state[remote.id].rows, []);
    await ui.show([panels[0]]);
    assert.equal(ui.calls.at(-1).fields.search, app.search);
    remote.dispatchContext = 'other';
    await ui.show(panels);
    assert.equal(ui.calls.at(-1).fields.search, decisions.search);
    remote.dispatchContext = 'network';
    app.search += ' | head 1';
    await ui.show(panels, { refresh: 1 });
    assert.equal(ui.calls.at(-2).fields.search, app.search);
    assert.equal(ui.calls.filter(call => call.fields.search === plan.query).length, 1);
});

test('forecast checks populated hours in the selected range before calling predict', async t => {
    const { readCommandCenters } = require('../src/main/webapp/pages/command_center/definitions.cjs');
    const { centers } = JSON.parse(readCommandCenters());
    const { panels } = centers.workplace.tabs.find(tab => tab.id === 'capacity').sections[0];
    const panel = panels.find(item => item.id === 'capacity_predict');
    const ui = harness(t, async () => []);
    for (const n of [0, 1, 2]) {
        await ui.show([panel], { refresh: n });
        const { fields, reply } = ui.calls.at(-1);
        assert.equal(fields.earliest_time, range.earliest);
        assert.equal(fields.latest_time, range.latest);
        assert.equal(fields.search, panel.spl.split('| predict')[0] + '| stats count(users) as populated');
        await act(async () => reply([{ populated: String(n) }]));
        if (n < 2) {
            assert.equal(ui.calls.length, n + 1);
            assert.match(ui.state[panel.id].hint, /longer time range/);
            assert.equal(ui.state[panel.id].error, null);
            assert.equal(ui.state[panel.id].loading, false);
        }
    }
    assert.equal(ui.calls.length, 4);
    assert.equal(ui.calls.at(-1).fields.search, panel.spl);
    await act(async () => ui.calls.at(-1).reply([{ predicted: '12' }]));
    assert.equal(ui.state[panel.id].rows[0].predicted, '12');
});
