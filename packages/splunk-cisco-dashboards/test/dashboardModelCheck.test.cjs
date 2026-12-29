'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, createElement: h } = React;
const { Window } = require('happy-dom');
const window = new Window();
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
after(() => window.happyDOM.close());

const app = 'splunk-cisco-dashboards';
const calls = [];
let respond;
const Button = ({ label, children, onClick, disabled }) => h('button', { disabled, onClick }, label || children);
const Empty = () => null;
const Box = ({ children }) => h('div', null, children);
const Modal = ({ open, children }) => open ? h(Box, null, children) : null;
Object.assign(Modal, { Header: Empty, Body: Box, Footer: Box });
const modules = {
    react: React,
    'prop-types': require('prop-types'),
    '@splunk/splunk-utils/config': { app, username: 'viewer' },
    '@splunk/splunk-utils/fetch': { getDefaultFetchInit: () => ({ credentials: 'include' }) },
    '@splunk/splunk-utils/url': { createRESTURL: (route, { owner, app }) => [owner, app, route].join('/') },
    '@splunk/react-ui/Message': Box,
    '@splunk/react-ui/Button': Button,
    '@splunk/react-ui/Modal': Modal,
    '@splunk/react-ui/Menu': Object.assign(Box, { Item: Button }),
    '@splunk/themes/useSplunkTheme': () => ({ colorScheme: 'dark' }),
    '../../common/services/searchbaseCatalogue': { plainTextFromHtml: text => text },
    '../../common/lib/splunkSearchUrl': { splunkSearchbaseUrl: () => '#' },
    './dashboardTimeUtils': { getDashboardTimeQueryParameters: () => ({}) },
};
function load(file) {
    const source = fs.readFileSync(path.join(__dirname, '../src/main/webapp/pages/dashboardbuilder', file), 'utf8');
    const { outputText } = ts.transpileModule(source, { fileName: file, compilerOptions: {
        jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
    } });
    const exports = {};
    new Function('exports', 'require', 'fetch', outputText)(exports,
        name => modules[name] || Empty, (url, init) => { calls.push({ url, init }); return respond(url, init); });
    return exports;
}
const { literalModels, modelRequests, checkModels } = modules['./searchbaseModelCheck'] = load('searchbaseModelCheck.js');
modules['./SearchbaseModelNotice'] = load('SearchbaseModelNotice.jsx');
const search = '| tstats count FROM DATAMODEL=Cisco_ThousandEyes.Test_Metrics';
const record = { id: 'http', searchName: 'HTTP', search, catalogueApp: app, defaultViz: 'splunk.line' };
const missing = () => ({ status: 404, json: async () => ({ messages: [{}] }) });
const visible = () => ({ ok: true, json: async () => ({ entry: [{ name: 'Cisco_ThousandEyes' }] }) });

test('literal references only, including comments, quoted models and subsearches', () => {
    assert.deepEqual(literalModels(search + ' [| datamodel Authentication Authentication search]'), ['Cisco_ThousandEyes', 'Authentication']);
    assert.deepEqual(literalModels('| tstats count from datamodel="Cisco_ThousandEyes.Test_Metrics"'), ['Cisco_ThousandEyes']);
    assert.deepEqual(literalModels('| eval x="FROM datamodel=fake" | search datamodel=field ``` FROM datamodel=comment ``` `macro`'), []);
    assert.deepEqual(literalModels('| tstats count from datamodel=$token$'), []);
    assert.deepEqual(literalModels(null), []);
});

test('deduplicates per execution context and probes metadata only', async () => {
    calls.length = 0;
    const requests = modelRequests([record, { ...record, dispatchContext: 'source', dispatchContextForce: false },
        { content: { search, dispatch_context_force: '1', dispatch_context: 'other' } },
        { ...record, dispatchContext: '../invalid', dispatchContextForce: true }]);
    assert.deepEqual(requests.map(r => r.context), [app, 'other']);
    respond = url => url.includes('/other/') ? missing() : visible();
    const issues = await checkModels(requests, new AbortController().signal);
    assert.deepEqual(issues.map(i => [i.context, i.status]), [['other', 'unavailable']]);
    assert.equal(calls.length, 2);
    for (const { url, init } of calls) {
        assert.match(url, /^viewer\/[^/]+\/data\/models\/Cisco_ThousandEyes\?output_mode=json&f=name$/);
        assert.equal(init.method, 'GET');
        assert.equal(init.body, undefined);
    }
});

test('permission, proxy and connectivity failures remain inconclusive', async () => {
    for (respond of [() => ({ status: 403, json: async () => ({ messages: [] }) }),
        () => ({ status: 404, json: async () => ({}) }), () => { throw new Error('offline'); }]) {
        const [result] = await checkModels(modelRequests([record]), new AbortController().signal);
        assert.equal(result.status, 'unknown');
    }
});

async function render(t, file, props) {
    calls.length = 0;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = require('react-dom/client').createRoot(container);
    t.after(async () => { await act(() => root.unmount()); container.remove(); });
    await act(async () => root.render(h(load(file).default, props)));
    return {
        container,
        click: async text => {
            const button = [...container.querySelectorAll('button')].find(el => el.textContent === text);
            assert.ok(button, container.textContent);
            await act(async () => button.click());
        },
        settle: () => act(async () => new Promise(resolve => setTimeout(resolve, 260))),
    };
}

test('toolbar warns before adding, cancellation and override preserve selection semantics', async t => {
    respond = missing;
    const added = [];
    const { container, click, settle } = await render(t, 'DropdownWithSearch.jsx', {
        label: 'Browse', searches: [record, { ...record, id: 'sip', searchName: 'SIP' }], onSelect: ids => added.push(ids),
    });
    await click('Browse');
    const select = async () => act(async () => container.querySelector('.dropdown-kpi-item-title').click());
    await select();
    await click('Add selected');
    assert.deepEqual(added, []);
    await settle();
    assert.match(container.textContent, /Cisco_ThousandEyes is unavailable/);
    await click('Cancel');
    assert.deepEqual(added, []);
    await click('Browse');
    await select();
    await settle();
    await click('Add anyway');
    assert.deepEqual(added, [['http']]);
});

test('sidebar cancels stale checks and keeps model-free selections immediately usable', async t => {
    const panels = [];
    modules['@splunk/dashboard-context'] = { useDashboardApi: () => ({ openPanel: p => panels.push(p), getDefinition: () => ({}) }) };
    modules['../../common/lib/searchbase'] = { getSearches: async () => ({ entry: [
        { name: 'http', content: { search_type: 'display', search_name: 'HTTP', search } },
        { name: 'basic', content: { search_type: 'display', search_name: 'Basic', search: '| makeresults' } },
    ] }) };
    let resolve;
    respond = () => new Promise(done => { resolve = done; });
    const { click, container, settle } = await render(t, 'SelectSearchbaseSearchSidebar.jsx', { dataSourceTemplate: { type: 'ds.searchbase' } });
    await click('HTTP');
    await settle();
    await click('Basic');
    assert.equal(calls[0].init.signal.aborted, true);
    await act(async () => resolve(missing()));
    assert.doesNotMatch(container.textContent, /Add anyway/);
    await click('Add searchbase search');
    assert.equal(panels[0].panelProps.dataSourceTemplate.options.ref, 'basic');
    assert.equal(calls.length, 1);
});

test('mixed selection checks a shared model once and retains all panels', async t => {
    respond = missing;
    const added = [];
    const { container, click, settle } = await render(t, 'DropdownWithSearch.jsx', {
        label: 'Browse', searches: [record, { ...record, id: 'sip', searchName: 'SIP' },
            { ...record, id: 'basic', searchName: 'Basic', search: '| makeresults' }], onSelect: ids => added.push(ids),
    });
    await click('Browse');
    await click('Select all');
    await settle();
    assert.equal(calls.length, 1);
    assert.match(container.textContent, /HTTP, SIP/);
    await click('Add anyway');
    assert.deepEqual(added[0].sort(), ['basic', 'http', 'sip']);
});

test('timeout never strands a user even when fetch ignores cancellation', async t => {
    respond = () => new Promise(() => {});
    const added = [];
    const { container, click } = await render(t, 'DropdownWithSearch.jsx', {
        label: 'Browse', searches: [record], onSelect: ids => added.push(ids),
    });
    await click('Browse');
    await act(async () => container.querySelector('.dropdown-kpi-item-title').click());
    await act(async () => new Promise(resolve => setTimeout(resolve, 5100)));
    assert.equal(calls[0].init.signal.aborted, true);
    assert.match(container.textContent, /could not verify access/);
    await click('Add anyway');
    assert.deepEqual(added, [['http']]);
});

test('visible model preserves normal add action', async t => {
    respond = visible;
    const added = [];
    const { container, click, settle } = await render(t, 'DropdownWithSearch.jsx', {
        label: 'Browse', searches: [record], onSelect: ids => added.push(ids),
    });
    await click('Browse');
    await act(async () => container.querySelector('.dropdown-kpi-item-title').click());
    await settle();
    await click('Add selected');
    assert.deepEqual(added, [['http']]);
});
