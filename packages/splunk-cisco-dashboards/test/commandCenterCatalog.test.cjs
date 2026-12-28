const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const {
    commandCenterFiles, readCommandCenters, studioViewsByCenter,
} = require('../src/main/webapp/pages/command_center/definitions.cjs');

const { centers, searchTitles } = JSON.parse(readCommandCenters());
const viewDirectory = path.join(__dirname, '../src/main/resources/splunk/default/data/ui/views');
const studio = id => {
    const source = fs.readFileSync(path.join(viewDirectory, id + '.xml'), 'utf8');
    return JSON.parse(source.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)[1]);
};

// Compare the original 20 tabs and their sections independently of added investigations.
const tabs = Object.values(centers).flatMap(center => center.tabs
    .filter(tab => studioViewsByCenter['command_center_' + center.id]?.includes(tab.id))
    .map(tab => ({ ...tab, sections: tab.sections.filter(section =>
        studio(tab.id).layout.tabs.items.some(item => item.layoutId.replace(/^layout_/, '') === section.id)) })));
const sections = tabs.flatMap(tab => tab.sections);
const panels = sections.flatMap(section => section.panels);

test('five pillars retain all twenty source dashboards alongside the two new tabs', () => {
    const expected = {
        zta: ['sn_zta_posture', 'sn_zta_authentication_policy_enforcement', 'sn_zta_policy_management',
            'sn_zta_user_activity_monitoring', 'sn_zta_detection_response', 'sn_zta_ravpn_sessions_and_posture'],
        infrastructure: ['sn_secure_infrastructure_posture', 'sn_secure_infrastructure_status',
            'sn_data_center_operations', 'dc_networking_operations', 'sn_hmf_sdwan_network_health',
            'sn_network_service_investigations'],
        segmentation: ['sn_segmentation_readiness', 'sn_segmentation_operations'],
        firewall: ['sn_hmf_enforcement', 'sn_hmf_threat_detection_enforcement', 'sn_hmf_dlp_cloud_native_security'],
        agentic: ['sn_agentic_ops_operational_intelligence', 'sn_agentic_ops_secure_networking_assurance',
            'sn_agentic_ops_executive_assurance'],
    };
    assert.deepEqual(Object.keys(centers), [...Object.keys(expected), 'security', 'workplace', 'readiness', 'inventory']);
    assert.equal(tabs.length, 20);
    const additional = { infrastructure: ['campus_wireless'], agentic: ['digital_experience'] };
    for (const [id, list] of Object.entries(expected)) {
        assert.equal(centers[id].id, id);
        assert.equal(centers[id].tabs[0].label, 'Overview');
        assert.deepEqual(centers[id].tabs.map(tab => tab.id), [...list, ...additional[id] || []]);
        assert.deepEqual(studioViewsByCenter['command_center_' + id], list);
    }
    assert.equal(sections.length, 23);
    assert.equal(panels.length, 142);
    assert.equal(panels.filter(panel => panel.metric).length, 117);
    assert.equal(panels.filter(panel => panel.searchId).length, 131);
});

test('every Studio chart, KPI and table retains its source, type and field selections in layout order', () => {
    for (const tab of tabs) {
        const { title, inputs, dataSources, visualizations, layout } = studio(tab.id);
        assert.ok(commandCenterFiles.includes(path.join(viewDirectory, tab.id + '.xml')));
        assert.equal(tab.title, title);
        assert.deepEqual(Object.values(inputs).map(input => input.options.token), ['time_tok']);
        assert.equal(tab.sections.length, layout.tabs.items.length);
        for (const [index, section] of tab.sections.entries()) {
            const { layoutId } = layout.tabs.items[index];
            const ids = layout.layoutDefinitions[layoutId].structure.map(entry => entry.item);
            const bound = ids.filter(id => visualizations[id]?.dataSources?.primary);
            const isKpi = id => visualizations[id].type === 'splunk.singlevalue';
            assert.deepEqual(section.panels.map(panel => panel.id), bound.filter(id => !isKpi(id)), tab.id);
            assert.equal(new Set(section.panels.map(panel => panel.id)).size, section.panels.length);
            const kpis = bound.filter(isKpi).map(id => visualizations[id]);
            assert.equal(section.panels.filter(panel => panel.metric).length, kpis.length);
            for (const [ordinal, panel] of section.panels.entries()) {
                const chart = visualizations[panel.id];
                const source = dataSources[chart.dataSources.primary];
                assert.ok(panel.title && panel.description);
                assert.doesNotMatch(panel.title + panel.description, /\*\*|\\-|Magnify\+/);
                assert.ok(['bar', 'area', 'column', 'table', 'line'].includes(panel.kind));
                assert.equal('splunk.' + panel.kind, chart.type);
                if (source.type === 'ds.searchbase') {
                    assert.equal(panel.searchId, source.options.ref);
                    assert.ok(searchTitles[panel.searchId]);
                    assert.equal(panel.spl, undefined);
                } else {
                    assert.equal(tab.id, 'sn_data_center_operations');
                    assert.ok(panel.spl);
                }
                if (panel.metric) {
                    const { options } = kpis[ordinal];
                    const field = options.majorValue.includes('sparklineValues') ? options.sparklineValues : options.majorValue;
                    assert.ok(field.includes(JSON.stringify(panel.metric)), panel.title);
                    assert.equal(panel.precision, options.numberPrecision);
                }
                if (panel.kind !== 'table') {
                    assert.ok(panel.x);
                    if (chart.options.x) assert.ok(chart.options.x.includes(JSON.stringify(panel.x)));
                    const y = chart.options.y;
                    if (y) {
                        const expected = [...y.matchAll(/"([^"]+)"/g)].map(match => match[1]);
                        assert.deepEqual(y.includes('frameWithoutSeriesNames') ? panel.exclude : panel.y, expected);
                    }
                    assert.equal(panel.stacked, chart.options.stackMode === 'stacked');
                    assert.deepEqual(panel.colors, chart.options.seriesColorsByField);
                } else if (chart.options.columnFormat) {
                    assert.deepEqual(panel.columns, Object.keys(chart.options.columnFormat));
                    assert.ok(!panel.columns.includes(panel.metric));
                }
            }
        }
    }
});

test('drilldowns keep every configured target, including search names and the extra IPv6 investigation', () => {
    const byName = new Map(Object.entries(searchTitles).map(([id, name]) => [name, id]));
    for (const tab of tabs) {
        const { visualizations } = studio(tab.id);
        const studioTargets = Object.values(visualizations)
            .flatMap(viz => viz.eventHandlers ?? [])
            .map(event => event.options.url)
            .filter(url => url.startsWith('/drilldown?'))
            .map(url => new URL(url, 'https://example.invalid').searchParams.get('target')
                .split(',').map(target => byName.get(target) ?? target).join(','));
        const targets = tab.sections.flatMap(section => [
            ...section.panels.map(panel => panel.drilldownIds),
            section.relatedIds ?? [],
        ]).filter(list => list.length);
        for (const list of targets) {
            assert.ok(list.every(id => /^[a-z0-9_]+$/i.test(id) && searchTitles[id]));
        }
        assert.deepEqual(targets.map(list => list.join(',')).sort(), studioTargets.sort(), tab.id);
    }
    const configured = panels.filter(panel => panel.drilldownIds.length);
    const links = configured.flatMap(panel => panel.drilldownIds).concat(sections.flatMap(section => section.relatedIds || []));
    assert.equal(configured.length, 137);
    assert.equal(links.length, 330);
    assert.equal(new Set(links).size, 186);
    assert.deepEqual(panels[0].drilldownIds, [
        'secure_networking_zta_failure_reasons_by_site', 'secure_networking_zta_ise_auth_by_device_fail_rate',
    ]);
    const services = tabs.find(tab => tab.id === 'sn_network_service_investigations');
    assert.equal(services.sections[0].relatedIds.length, 11);
    assert.ok(services.sections[0].relatedIds.includes('mv_ipv6_decision_visibility'));
});

test('Secure Data Center shares one runtime overview search and preserves each investigation pipeline', () => {
    const tab = tabs.find(item => item.id === 'sn_data_center_operations');
    const { dataSources, visualizations } = studio(tab.id);
    assert.deepEqual(tab.sections.map(section => section.label),
        ['Fabric Operations', 'Data Center Security', 'Runtime Security', 'Runtime Investigation']);
    const [, , runtime, investigation] = tab.sections;
    const base = dataSources.ds_isovalent_base.options.query;
    const overview = base + '\n' + dataSources.ds_isovalent_overview.options.query;
    assert.deepEqual([...new Set(runtime.panels.map(panel => panel.spl))], [overview]);
    assert.deepEqual(runtime.panels[0].y, ['RuntimeAlerts', 'CVEPolicyEvents']);
    assert.equal(runtime.panels[0].metric, 'WindowDetections');
    for (const panel of investigation.panels) {
        const id = visualizations[panel.id].dataSources.primary;
        const parent = id === 'ds_isovalent_detection_trend' ? overview : base;
        assert.equal(panel.spl, parent + '\n' + dataSources[id].options.query);
    }
});

test('DC Networking charts use product, serial and time groupings, never the KPI helper fields', () => {
    const dc = tabs.find(tab => tab.id === 'dc_networking_operations');
    const items = dc.sections[0].panels;
    assert.equal(items.length, 14);
    assert.deepEqual(items.filter(panel => panel.kind === 'bar').map(panel => panel.x),
        ['Product', 'Product', 'Serial']);
    for (const panel of items) {
        assert.deepEqual(panel.y, ['Metric']);
        if (panel.kind !== 'bar') assert.equal(panel.x, '_time');
    }
    assert.equal(panels[0].metric, 'WindowAuthentications');
    assert.deepEqual(panels[0].y, []);
    assert.deepEqual(panels[0].exclude, ['BucketAuthentications', 'WindowAuthentications']);
});

test('command centers separate metric labels from full Searchbase source names', () => {
    const panels = Object.values(centers).flatMap(center =>
        center.tabs.flatMap(tab => tab.sections.flatMap(section => section.panels)));
    const source = 'secure_networking_zta_ise_auth_failure_rate_trend';
    const ise = panels.filter(panel => panel.searchId === source);
    assert.ok(ise.length >= 3);
    assert.ok(ise.every(panel => panel.title === 'ISE Authentication Failure Rate'));
    assert.equal(searchTitles[source], 'Secure Networking - ZTA ISE Authentication Failure Rate Trend');
    assert.equal(panels.find(panel => panel.metric === 'DownCircuits').title, 'SD-WAN Circuits Down');
    assert.equal(panels.find(panel => panel.metric === 'WindowUncontainedAPs').title, 'Uncontained Rogue APs');
});
