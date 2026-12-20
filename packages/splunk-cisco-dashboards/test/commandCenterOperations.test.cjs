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
