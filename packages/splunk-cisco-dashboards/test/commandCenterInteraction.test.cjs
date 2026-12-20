const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const { readCommandCenters } = require('../src/main/webapp/pages/command_center/definitions.cjs');
const { centers } = JSON.parse(readCommandCenters());

function load(relative, dependencies = {}) {
    const source = fs.readFileSync(path.join(__dirname, '../src/main/webapp', relative), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const exports = {};
    new Function('exports', 'require', outputText)(exports, name => {
        assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency ' + name);
        return dependencies[name];
    });
    return exports;
}

const { readRoute, routeUrl, studioLink } = load('pages/command_center/route.ts');
const { chartValues, headline, resultColumns } = load('pages/command_center/presentation.ts', {
    '@/common/lib/metricValueFormat': load('common/lib/metricValueFormat.ts'),
    '../secure_networking_pillars/config': load('pages/secure_networking_pillars/config.ts', {
        '@/common/theme/c3VisualizationPalette': load('common/theme/c3VisualizationPalette.ts'),
    }),
});

test('all tab, section, panel and drilldown URLs round trip and link back to the original dashboard', () => {
    const range = { earliest: '-4h@h', latest: 'now' };
    let panels = 0;
    for (const center of Object.values(centers)) {
        const current = 'https://host/de-DE/app/splunk-cisco-dashboards/command_center_' + center.id + '?theme=light';
        for (const tab of center.tabs) {
            for (const section of tab.sections) {
                for (const panel of [undefined, ...section.panels]) {
                    if (panel) panels += 1;
                    const ids = panel?.drilldownIds ?? section.relatedIds ?? [];
                    for (const detail of [undefined, ...ids]) {
                        const route = { tab, section, panel, detail, range };
                        const url = routeUrl(current, route);
                        assert.equal(url.searchParams.get('theme'), 'light');
                        assert.deepEqual(readRoute(center, url.search), route);
                        const backup = new URL(studioLink(route), current);
                        assert.equal(backup.pathname, '/de-DE/app/splunk-cisco-dashboards/dashboard_manager');
                        assert.equal(backup.hash, '#/' + tab.id);
                        assert.equal(backup.searchParams.get('cc_view'), tab.id);
                        assert.equal(backup.searchParams.get('tab'), tab.sections.length > 1 ? 'layout_' + section.id : null);
                        assert.equal(backup.searchParams.get('form.time_tok.earliest'), range.earliest);
                        assert.equal(backup.searchParams.get('form.time_tok.latest'), range.latest);
                    }
                }
            }
        }
    }
    assert.equal(panels, 142);
});

test('unknown or out-of-scope search IDs and unsafe time arguments are ignored', () => {
    const center = centers.zta;
    const route = readRoute(center, '?tab=fake&section=unknown&panel=other&detail=other&earliest=0%7Cdelete&latest=now');
    assert.equal(route.tab, center.tabs[0]);
    assert.equal(route.section, route.tab.sections[0]);
    assert.equal(route.panel, undefined);
    assert.equal(route.detail, undefined);
    assert.deepEqual(route.range, { earliest: '-24h@h', latest: 'now' });
    const first = route.section.panels[0];
    const query = '?panel=' + first.id + '&detail=arbitrary&earliest=0&latest=';
    const selected = readRoute(center, query);
    assert.equal(selected.detail, undefined);
    assert.deepEqual(selected.range, { earliest: '0', latest: '' });
    const back = routeUrl('https://host/' + query, route);
    assert.equal(back.searchParams.has('panel'), false);
    assert.equal(back.searchParams.has('detail'), false);
});

test('KPI labels use the rollup, preserve zeros and precision, and apply thresholds only to reviewed fields', () => {
    const friction = centers.zta.tabs[0].sections[0].panels[1];
    const result = value => headline(friction, [{ WindowFailureRatePct: value, 'Failure Rate %': 98 }]);
    assert.equal(result('0').label, '0%');
    assert.equal(result(5).status, 'Healthy');
    assert.equal(result(5.1).status, 'Warning');
    assert.equal(result(16).status, 'Critical');
    assert.equal(result(12).unit, 'failure rate');
    assert.equal(result(null).label, '—');
    assert.equal(result('').status, undefined);
    assert.equal(headline({ ...friction, metric: 'Other' }, [{ Other: 98 }]).status, undefined);
    const multiplier = { metric: 'WindowRiskMultiplier', suffix: '×', precision: 3 };
    assert.equal(headline(multiplier, [{ WindowRiskMultiplier: '1.0234' }]).label,
        (1.023).toLocaleString(undefined, { maximumFractionDigits: 3 }) + '×');
});

test('a bounded chart preview leaves original columns and rows available to investigations', () => {
    const panel = { kind: 'bar', y: [], x: 'Site', exclude: ['ignored'], metric: 'Overall' };
    const rows = Array.from({ length: 12 }, (_, i) => ({
        Site: 'Site ' + i, 'DC.A[2]': i, total: i || null, ignored: 3, Overall: 9, _internal: 1,
    }));
    const { fields, data, truncated } = chartValues(panel, rows);
    assert.deepEqual(fields, ['DC.A[2]', 'total']);
    assert.equal(truncated, true);
    assert.equal(data.length, 8);
    assert.deepEqual(data[0], { category: 'Site 0', v0: 0, v1: null });
    assert.deepEqual(resultColumns(rows), ['Site', 'DC.A[2]', 'total', 'ignored', 'Overall']);
    assert.equal(rows.length, 12);
    assert.deepEqual(resultColumns([{ _time: 1, _empty: 0, Count: 4 }]), ['_time', 'Count']);
});

test('Splunk direct navigation links retain a dedicated icon even without collection title attributes', () => {
    const stylesheet = fs.readFileSync(path.join(__dirname, '../src/main/resources/splunk/appserver/static/application.css'), 'utf8');
    for (const center of Object.values(centers)) {
        assert.ok(stylesheet.includes('a[href*="/splunk-cisco-dashboards/command_center_' + center.id + '"]'));
    }
});
