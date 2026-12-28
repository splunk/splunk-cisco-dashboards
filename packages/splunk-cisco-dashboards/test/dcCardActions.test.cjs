const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const folder = path.resolve(__dirname, '../src/main/webapp/pages/dashboardbuilder');
const Button = () => null;
const PanelRightOpen = () => null;
const MagnifierWithPlus = () => null;
const Magnifier = () => null;
const CustomOpenSearch = () => null;
function load(name, mocks, browser = {}) {
    const source = fs.readFileSync(path.join(folder, name), 'utf8');
    const output = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
    const module = { exports: {} };
    new Function('require', 'module', 'exports', 'window', output)((id) => id in mocks ? mocks[id] : require(id), module, module.exports, browser);
    return module.exports.default;
}
test('DC search action binds the intended chart and details matches the Zero Trust drilldown icon', () => {
    const definition = { visualizations: { chart: { dataSources: { primary: 'source' } } }, dataSources: { source: { type: 'ds.searchbase' } } };
    const styled = () => () => Button;
    styled.div = () => Button;
    const Component = load('DrilldownActionViz.jsx', {
        '@splunk/dashboard-context': { useDashboardApi: () => ({ getDefinition: () => definition }) },
        '@splunk/react-ui/Button': Button,
        '@splunk/react-icons/MagnifierWithPlus': MagnifierWithPlus,
        '@splunk/react-icons/Magnifier': Magnifier,
        '../../common/icons/SuiIcon': { PanelRightOpen },
        './CustomOpenSearch': CustomOpenSearch,
        '@splunk/visualizations/common/SplunkVisualization': { propTypes: {}, defaults: {} },
        '@splunk/visualizations/common/withDashboardViz': ({ ReactViz }) => ReactViz,
        'styled-components': styled,
        '../../common/lib/dashboardDrilldown': { DASHBOARD_ACTION_KIND_METRIC_INFO: 'metric-info', DASHBOARD_ACTION_KIND_DRILLDOWN: 'drilldown' },
    });
    const search = Component({ action: 'open-search', targetVisualization: 'chart', label: 'Open faults in Search' }).props.children;
    const bound = search.type(search.props);
    assert.equal(bound.type, CustomOpenSearch);
    assert.equal(bound.props.itemDefinition, definition.visualizations.chart);
    assert.equal(bound.props.dataSources, definition.dataSources);
    assert.equal(bound.props.standalone, true);
    assert.equal(bound.props.label, 'Open faults in Search');
    const details = Component({ action: 'drilldown' }).props.children;
    assert.equal(details.props.icon.type, MagnifierWithPlus);
    assert.equal(details.props.appearance, 'default');
});
test('standalone Search reads the current time range when clicked', () => {

    let parameters = { earliest: '-24h', latest: 'now' };
    let opened;
    const Component = load('CustomOpenSearch.jsx', {
        react: { ...React, useState: () => [null, () => {}], useEffect: () => {}, useCallback: (fn) => fn },
        '@splunk/react-ui/Button': Button,
        '@splunk/react-icons/MagnifierWithPlus': MagnifierWithPlus,
        '@splunk/react-icons/Magnifier': Magnifier,
        '@splunk/dashboard-action-buttons': { ActionButton: () => null },
        '../../common/icons/SuiIcon': { ExternalLink: () => null },
        './SearchBaseDataSource': { applySpanOverride: (q) => q },
        '../../common/lib/searchbase': { getSearchBaseConfStanza: () => {} },
        '../../common/lib/dcNetworkingScope': { applyDcNetworkingScope: (q) => q },
        '../../common/lib/openSearchTokenResolution': { resolveOpenSearchQuery: (q) => q, resolveOpenSearchToken: () => null },
    }, { location: { search: '' }, open: (url) => { opened = new URL(url, 'http://localhost'); } });
    const button = Component({ standalone: true, label: 'Open faults in Search', itemDefinition: { dataSources: { primary: 'source' } }, dataSources: { source: { type: 'ds.search', options: { query: 'index=dc' } } }, dashboardApi: { dataSourceRegistry: { getDataSourceController: () => ({ def: { options: { queryParameters: parameters } } }) } } });
    assert.equal(button.type, Button);
    assert.equal(button.props.icon.type, Magnifier);
    assert.equal(button.props.appearance, 'subtle');
    assert.equal(button.props['aria-label'], 'Open faults in Search');
    parameters = { earliest: '-7d', latest: '123456' };
    button.props.onClick();
    assert.equal(opened.searchParams.get('earliest'), '-7d');
    assert.equal(opened.searchParams.get('latest'), '123456');
    assert.equal(opened.searchParams.get('q'), 'index=dc');
});

test('Open in Search walks chains, preserves scope, and refuses broken links', () => {
    let opened;
    let saved;
    const Component = load('CustomOpenSearch.jsx', {
        react: { ...React, useState: () => [saved, () => {}], useEffect: () => {} },
        '@splunk/react-ui/Button': Button,
        '@splunk/react-icons/Magnifier': Magnifier,
        '@splunk/dashboard-action-buttons': { ActionButton: () => null },
        './SearchBaseDataSource': { applySpanOverride: q => q },
        '../../common/lib/searchbase': {},
        '../../common/lib/dcNetworkingScope': { applyDcNetworkingScope: (q, scope) => q + ' ' + scope },
        '../../common/lib/openSearchTokenResolution': { resolveOpenSearchQuery: q => q, resolveOpenSearchToken: () => null },
    }, { location: { search: '' }, open: url => { opened = new URL(url, 'http://localhost'); } });
    const sources = {
        last: { type: 'ds.chain', options: { extend: 'middle', query: '| head 5' } },
        middle: { type: 'ds.chain', options: { extend: 'base', query: 'stats count by host' } },
        base: { type: 'ds.search', options: { query: 'index=dc' } },
    };
    const button = () => Component({ itemDefinition: { dataSources: { primary: 'last' } }, dataSources: { last: sources.last }, dashboardApi: {
        getDefinition: () => ({ dataSources: sources }),
        getDataSourceRegistry: () => ({ getDataSourceController: key => key === 'base' ?
            { def: { options: { dcScope: 'site=lab', queryParameters: { earliest: '-2h', latest: 'now' } } } } : undefined }),
    } }).props;
    button().onClick();
    assert.equal(opened.searchParams.get('q'), 'index=dc\n| stats count by host\n| head 5');
    assert.equal(opened.searchParams.get('earliest'), '-2h');
    sources.base = { type: 'ds.searchbase', options: { ref: 'test', ownerApp: 'provider' } };
    assert.equal(button().disabled, true);
    saved = { ref: 'test', ownerApp: 'provider', content: { search: 'index=aci', dispatch_context: 'network' } };
    button().onClick();
    assert.equal(opened.pathname, '/app/network/search');
    assert.equal(opened.searchParams.get('q'), 'index=aci site=lab\n| stats count by host\n| head 5');
    const old = button();
    sources.middle.options.extend = 'last';
    opened = null;
    old.onClick();
    assert.equal(opened, null);
    assert.equal(button().disabled, true);
    delete sources.middle;
    assert.equal(button().disabled, true);
});
