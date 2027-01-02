const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { test } = require('node:test');
const ts = require('typescript');
const { applyBuildProfile, readManifest } = require('../bin/apply_build_profile');
const { readCommandCenters, destinations } = require('../src/main/webapp/pages/command_center/definitions.cjs');
const { sources } = require('../src/main/webapp/pages/command_center/operations.cjs');

const app = path.resolve(__dirname, '../src/main/resources/splunk');
const views = 'default/data/ui/views';
const { centers, filters } = JSON.parse(readCommandCenters());
const tabs = Object.values(centers).flatMap(center => center.tabs);
const sections = tabs.flatMap(tab => tab.sections);
const panels = sections.flatMap(section => section.panels);
const definition = id => fs.readFileSync(path.join(app, views, id + '.xml'), 'utf8');
const studio = /<dashboard\b[^>]*\bversion=["']2(?:\.0)?["']/;

function load(file, deps = {}) {
    const input = fs.readFileSync(path.join(__dirname, '../src/main/webapp', file + '.ts'), 'utf8');
    const { outputText } = ts.transpileModule(input, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const exports = {};
    new Function('exports', 'require', 'PACKAGED_CENTER_BOOKMARKS', outputText)(exports, id => {
        assert.ok(Object.hasOwn(deps, id), id);
        return deps[id];
    }, destinations);
    return exports;
}

const { readRoute, scopeKeys } = load('pages/command_center/route');
const { centerBookmark } = load('common/lib/centerBookmarks');
const { scopeError, scopedSearch, thousandEyesUrl } = load('pages/command_center/scope', {
    './catalog': { filters },
    '@/common/lib/dcNetworkingScope': load('common/lib/dcNetworkingScope'),
    '../secure_operations_glass/search': load('pages/secure_operations_glass/search', {
        react: require('react'),
        '@/common/services/searchbaseCatalogue': {},
        '@/common/services/splunkSearchService': {},
    }),
});

test('all operational visual data sources and chained pipelines have a native panel', () => {
    let total = 0;
    for (const view of Object.values(sources)) {
        const { visualizations, dataSources } = JSON.parse(definition(view).match(/<definition>\s*<!\[CDATA\[([\s\S]*?)\]\]>/)[1]);
        const bound = new Set(Object.values(visualizations).flatMap(v => Object.values(v.dataSources || {}))
            .filter(id => !dataSources[id].options.query?.startsWith('| makeresults')));
        const items = panels.filter(item => item.sourceView === view);
        assert.deepEqual(new Set(items.map(item => 'ds_' + item.id)), bound, view);
        total += bound.size;
        for (const item of items) {
            assert.ok(item.title.trim(), item.id);
            let id = 'ds_' + item.id;
            const chain = [];
            while (id) {
                const { query, extend } = dataSources[id].options;
                chain.unshift(query.trim());
                id = extend;
            }
            assert.equal(item.spl, chain.join('\n'), item.id);
            if (item.summaryOnly) assert.ok(item.metric);
        }
    }
    assert.equal(total, 254);
    for (const center of Object.values(centers)) {
        assert.equal(center.tabs.length, new Set(center.tabs.map(t => t.id)).size);
        for (const tab of center.tabs) {
            assert.equal(tab.sections.length, new Set(tab.sections.map(s => s.id)).size);
            for (const section of tab.sections) {
                assert.equal(section.panels.length, new Set(section.panels.map(item => item.id)).size);
                for (const panel of section.panels) {
                    const key = panel.pivot?.[1];
                    if (key && key !== 'thousandeyes') assert.ok(scopeKeys(tab, section).includes(key), key);
                    assert.ok(panel.spl || panel.searchId, panel.id);
                }
            }
        }
    }
});

test('old view bookmarks resolve to a real tab with a bounded set of query fields', () => {
    for (const [view, routes] of Object.entries(destinations)) {
        assert.match(definition(view), studio, view);
        for (const [layout, [center, tab, section]] of Object.entries(routes)) {
            const params = new URLSearchParams({
                tab: 'layout_' + layout, 'form.global_time.earliest': '-6h', 'form.global_time.latest': 'now',
                q: 'do not forward', detail: 'not-a-target', panel: 'not-a-panel',
            });
            const url = new URL(centerBookmark(view, params), 'https://host/en-US/app/dashboards/');
            assert.ok(url.pathname.endsWith('/command_center_' + center));
            assert.equal(url.searchParams.has('q'), false);
            const route = readRoute(centers[center], url.search);
            assert.equal(route.tab.id, tab);
            if (section) assert.equal(route.section.id, section);
            assert.deepEqual(route.range, { earliest: '-6h', latest: 'now' });
            assert.equal(route.detail, undefined);
            assert.equal(route.panel, undefined);
        }
        assert.equal(centerBookmark(view + '_copy_1', ''), undefined);
    }
    assert.equal(centerBookmark('constructor', ''), undefined);
    assert.equal(centerBookmark('my_dashboard', ''), undefined);
    assert.match(centerBookmark('netops_readiness', 'tab=layout_tab_b'), /tab=before/);
    assert.match(centerBookmark('workplace_spaces_intelligence', 'tab=layout_tab_6'), /section=network/);
    assert.match(centerBookmark('netops_catalyst_operations', 'tab=layout_client&form.site_tok=A'), /site_tok=A/);
    assert.match(centerBookmark('sn_data_center_operations', 'tab=layout_runtime'), /section=runtime/);
});

test('each staged profile has native views, keeps Dashboard Manager and leaves originals alone', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'command-center-profile-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const manifest = readManifest();
    for (const profile of ['developer', 'preview', 'splunkbase']) {
        const target = path.join(root, profile);
        fs.cpSync(app, target, { recursive: true });
        for (const asset of manifest.developing.staticAssets) {
            const file = path.join(target, asset);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            if (!fs.existsSync(file)) fs.writeFileSync(file, '// staged bundle\n');
        }
        applyBuildProfile(target, profile);
        const dir = path.join(target, views);
        const files = fs.readdirSync(dir).filter(file => file.endsWith('.xml'));
        for (const file of files) {
            const view = fs.readFileSync(path.join(dir, file), 'utf8');
            if (/^(command_center_.+|workspace_insights)\.xml$/.test(file)) {
                assert.match(view, /isDashboard="True"/, file);
                assert.doesNotMatch(view, /isVisible="false"/i, file);
            }
            if (['setup.xml', 'user_guide.xml'].includes(file)) {
                assert.match(view, /isDashboard="False"/, file);
                assert.doesNotMatch(view, /isVisible="false"/i, file);
            }
            if (file.startsWith('review_studio_')) {
                assert.equal(profile, 'developer', file);
                const original = file.slice('review_studio_'.length, -4);
                assert.ok(Object.hasOwn(destinations, original), file);
                assert.equal(view, definition(original), file);
                continue;
            }
            assert.doesNotMatch(view, studio, file);
            assert.doesNotMatch(view, /<definition>\s*<!\[CDATA\[/, file);
        }
        for (const id of Object.keys(destinations)) {
            if (profile !== 'developer' && manifest.developing.views.includes(id)) {
                assert.equal(files.includes(id + '.xml'), false);
                continue;
            }
            const alias = fs.readFileSync(path.join(dir, id + '.xml'), 'utf8');
            assert.match(alias, /isVisible="False"/);
            assert.match(alias, /workspace_insights\.html/);
            assert.match(definition(id), studio);
        }
        const nav = fs.readFileSync(path.join(target, 'default/data/ui/nav/default.xml'), 'utf8');
        assert.match(nav, /href="dashboard_manager"/);
        assert.doesNotMatch(nav, /dashboard_manager[#?]/);
        assert.equal(nav.includes('Visual Labs'), profile !== 'splunkbase');
        for (const name of ['health_monitoring', 'm365_activity_monitoring', 'network_diagram',
            'secure_networking_pillars', 'topology_canvas_v1']) {
            for (const asset of [name + '_bootstrap.js', 'pages/' + name + '.js', 'pages/' + name + '.js.LICENSE.txt']) {
                assert.equal(fs.existsSync(path.join(target, 'appserver/static', asset)), profile === 'developer', asset);
            }
        }
        assert.ok(files.includes('dashboard_manager.xml'));
        for (const id of Object.keys(centers)) {
            assert.ok(files.includes('command_center_' + id + '.xml'));
            assert.ok(nav.includes('"command_center_' + id + '"'));
        }
    }
});

test('site, client, issue and asset filters apply to their intended searches only', () => {
    const query = (id, scope) => scopedSearch(scope)(id, panels.find(panel => panel.id === id).spl, false);
    assert.equal(query('mod_selected_issue_detail'), '');
    assert.match(query('mod_selected_issue_detail', { issue: 'Port down' }), /IssueName="Port down"/);
    assert.match(query('mod_client_activity_7d', { site_tok: 'HQ', client_type_tok: 'Wired', client: '00:01:02:03:04:05' }),
        /Site="HQ" type="Wired"[\s\S]+where macAddress="00:01:02:03:04:05"[\s\S]+bin _time/);
    assert.match(query('inventory_table', { filter_type: 'AP', filter_source: 'Catalyst Center' }), /"AP"[\s\S]*"Catalyst Center"/);
    assert.match(query('score_per_site', { readinessSite: 'West' }), /\| where Site="West"$/);
    for (const panel of panels.filter(item => item.sourceView)) {
        assert.doesNotMatch(scopedSearch()(panel.id, panel.spl, false), /\$\w+\$/, panel.id);
    }
    for (const scope of [{ user: 'name" | delete' }, { site_tok: '$any$' }, { filter_type: 'unlisted' },
        { client: 'x\\' }, { issue: 'test\nvalue' }, { dc_device: 'literal|command' }, { verdict: 'x*' }]) {
        assert.ok(scopeError(scope));
        assert.throws(() => query('inventory_table', scope));
    }
    assert.equal(thousandEyesUrl('https://app.thousandeyes.com/a'), 'https://app.thousandeyes.com/a');
    for (const link of ['https://app.thousandeyes.com.example.org/', 'javascript:void(0)', 'http://thousandeyes.com',
        'https://example.org@thousandeyes.com/', 'https://fakethousandeyes.com']) assert.equal(thousandEyesUrl(link), undefined);
});

test('use the shipped identity and firewall SPL and preserve the original cross-source detail', () => {
    const conf = fs.readFileSync(path.join(app, 'default/searchbase.conf'), 'utf8');
    const search = id => conf.split('\n[' + id + ']\n')[1].split('\nsearch = ')[1].split(/\n(?!\|)/)[0].replace(/\\\n/g, '\n');
    const user = 'secure_networking_zta_user_activity_cross_source';
    const events = 'secure_networking_sse_security_event_detail';
    assert.match(scopedSearch({ user: 'user*' }, 'identity')(user, search(user), true), /search identity_context="user\*"[\s\S]+stats count/);
    const split = 'secure_networking_sse_cloud_firewall_verdict_split';
    const prepare = scopedSearch({ verdict: 'Allow' }, 'decisions');
    const counts = prepare(split, search(split), true);
    const results = prepare(events, search(events), true);
    for (const query of [counts, results]) {
        assert.match(query, /spath\(_raw,"action"\),spath\(_raw,"verdict"\)[\s\S]+coalesce\(action,verdict\)/);
        assert.match(query, /if\(match\([Aa]ction,.*"Unknown"\)/);
    }
    assert.match(counts, /stats count by action/);
    assert.doesNotMatch(counts, /where Action=/);
    assert.match(results, /where Action="Allow"[\s\S]+sort 500/);
    assert.throws(() => prepare(split, '| stats count', true));
    assert.equal(scopedSearch()(split, search(split), true), search(split));
    assert.ok(scopeError({ verdict: '"srcIp": "192.0.2.1"' }));
    assert.equal(scopedSearch()(events, search(events), true), search(events));
    assert.equal(scopedSearch()('other_search', 'search Site="$site_tok$"', true), 'search Site="$site_tok$"');
});

test('operations cover preview searches and expose live campus and Microsoft 365 reports', () => {
    const preview = fs.readFileSync(path.resolve(__dirname, '../src/main/webapp/pages/secure_operations_glass/index.tsx'), 'utf8');
    const references = new Set([...preview.matchAll(/searchId\s*[:=]\s*["']([a-z0-9_]+)["']/g)].map(m => m[1]));
    const routes = new Set([...panels.flatMap(p => [p.searchId, ...p.drilldownIds]), ...sections.flatMap(s => s.relatedIds || [])]);
    assert.ok(references.size >= 47);
    for (const id of references) assert.ok(routes.has(id), id);
    const campus = centers.infrastructure.tabs.find(t => t.id === 'campus_wireless');
    const usage = campus.sections.find(s => s.id === 'usage');
    assert.deepEqual(usage.panels.map(p => [p.x, ...p.y]), [
        ['band', 'total_hours'], ['band', 'traffic_mb'], ['Protocol', 'total_hours'],
        ['_time'], ['SSID', 'total_hours'], ['_time'],
    ]);
    const reports = centers.workplace.tabs.find(t => t.id === 'm365').sections[0].panels;
    assert.equal(reports.length, 6);
    for (const report of reports) {
        assert.match(report.spl, /^sourcetype="o365:management:activity" \| /);
        assert.match(report.spl, /\| (timechart|stats) count/);
        assert.doesNotMatch(report.spl, /makeresults|index=|earliest=|latest=/);
    }
});

test('specialty panels preserve their data shape and distinguish empty from zero observations', () => {
    const { occupancy, campuses, flowLayout } = load('pages/command_center/specialty');
    for (const [id, kind] of Object.entries({
        visitor_map: 'map', room_punchcard: 'punchcard', link_graph: 'linkgraph', sankey_flow: 'sankey',
    })) assert.equal(panels.find(p => p.id === id).kind, kind);
    const hour = { dow: 'Monday', hour: '00', occupancies: '0' };
    assert.deepEqual(occupancy([hour, { ...hour, hour: 24 }, { ...hour, occupancies: null }, { ...hour, hour: '' }]),
        [{ day: 0, hour: 0, percent: 0 }]);
    const site = { lat: '41.1', lon: '-72', visitors: '0', city: 'City' };
    const points = campuses([site, { ...site, building: 'Annex' }, { ...site, lon: '' }, { ...site, lat: 110 }]);
    assert.equal(points.length, 1);
    assert.equal(points[0].labels.length, 2);
    assert.deepEqual(points[0].position, [41.1, -72]);
    const flow = flowLayout([{ source: 'A', target: 'B', value: '3' },
        { source: 'B', target: 'A', value: '1' }, { source: 'A', target: 'C', value: 0 }], false);
    assert.equal(flow.links.length, 2);
    assert.equal(flow.links[0].depth, 3 * flow.links[1].depth);
    assert.equal(flowLayout([{ Site: 'AB', Role: 'Core (3)' }], true).ends.get('Core').depth, 42);
    assert.equal(flowLayout([{ Site: 'AB', Role: 'Core' }], true).links.length, 0);
});

test('review dashboards retain references, descriptions and time-series indicators', () => {
    const { references } = JSON.parse(readCommandCenters());
    const trends = new Set();
    for (const view of [sources.security, sources.building, sources.spaces, sources.overview, sources.inventory, sources.readiness]) {
        assert.ok(references[view].topics.length, view);
        const { visualizations } = JSON.parse(definition(view).match(/<definition>\s*<!\[CDATA\[([\s\S]*?)\]\]>/)[1]);
        for (const v of Object.values(visualizations)) {
            if (!v.dataSources?.primary) continue;
            const matches = panels.filter(p => p.sourceView === view && 'ds_' + p.id === v.dataSources.primary);
            for (const p of matches) {
                if (v.description) assert.ok(p.description.includes(v.description), p.id);
                if (v.options?.showTrendIndicator) {
                    assert.ok(p.sparkline && p.sparkline === p.metric && p.x === '_time', p.id);
                    trends.add(p.id);
                }
            }
        }
    }
    assert.equal(trends.size, 15);
    assert.match(JSON.stringify(references[sources.readiness]), /D_risk/);
    assert.match(JSON.stringify(references[sources.spaces]), /Forecast accuracy/);
});
