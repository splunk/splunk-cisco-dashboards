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

const { readRoute, routeUrl } = load('pages/command_center/route.ts');
const severity = load('common/lib/metricSeverity.ts');
const catalog = fs.readFileSync(path.join(__dirname, '../src/main/resources/splunk/default/searchbase.conf'), 'utf8');
function optionsFor(id) {
    return JSON.parse(catalog.split('[' + id + ']')[1].split('\n[')[0].match(/^viz_options = (.*)$/m)[1]);
}
test('catalog severity is field-specific, volume-aware and honors disabled rules', () => {
    const { metricDefinition, computeStatus } = severity;
    const rule = metricDefinition(optionsFor('secure_networking_zta_ise_auth_failure_rate_trend'), 'WindowFailureRatePct').thresholds;
    assert.equal(computeStatus(100, rule, {WindowAuths: 19}), 'unknown');
    assert.equal(computeStatus(15, rule, {WindowAuths: 20}), 'warning');
    assert.equal(computeStatus(0, rule), 'unknown');
    const advisory = optionsFor('secure_networking_dc_advisory_count');
    assert.equal(headline({metric:'critical_count'}, [{critical_count:1}], advisory).status, 'Warning');
    assert.equal(headline({metric:'critical_count'}, [{critical_count:2}], advisory).status, 'Critical');
    assert.equal(metricDefinition(advisory, 'unrelated'), undefined);
    const higher = {direction:'higher_is_better',warning:99,critical:95};
    assert.equal(computeStatus(95, higher), 'warning');
    assert.equal(computeStatus(99, higher), 'healthy');
    assert.equal(computeStatus(0, higher), 'critical');
    assert.equal(computeStatus(0, {...higher,enabled:false}), 'unknown');
    assert.equal(computeStatus(NaN, higher), 'unknown');
});
const { chartUnit, chartValues, headline, resultColumns, countUpValue, formatFrame } = load('pages/command_center/presentation.ts', {
    '@/common/lib/metricSeverity': severity,
    '@/common/lib/metricValueFormat': load('common/lib/metricValueFormat.ts'),
    '../secure_networking_pillars/config': load('pages/secure_networking_pillars/config.ts', {
        '@/common/theme/c3VisualizationPalette': load('common/theme/c3VisualizationPalette.ts'),
    }),
});

test('all tab, section, panel and drilldown URLs round trip in the native view', () => {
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
                    }
                }
            }
        }
    }
    assert.equal(panels, Object.values(centers).flatMap(center => center.tabs)
        .flatMap(tab => tab.sections).flatMap(section => section.panels).length);
    assert.ok(panels > 142);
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
    const result = value => headline(friction, [{ WindowFailureRatePct: value, 'Failure Rate %': 98, WindowAuths: 100 }], optionsFor(friction.searchId));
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

test('network traffic KPIs identify the latest interval separately from cloud verdict totals', () => {
    const traffic = centers.firewall.tabs.flatMap(t => t.sections).flatMap(s => s.panels)
        .find(item => item.id === 'kpi_fw_allowed');
    assert.equal(traffic.title, 'Network traffic allowed');
    const reading = headline(traffic, [{ _time: 1, Allowed: 12 }, { _time: 2, Allowed: 4 }]);
    assert.equal(reading.label, '4');
    assert.equal(reading.unit, 'Latest interval');
    assert.equal(headline(traffic, [{ Allowed: 4 }]).unit, '');
});

test('Splunk direct navigation links retain a dedicated icon even without collection title attributes', () => {
    const stylesheet = fs.readFileSync(path.join(__dirname, '../src/main/resources/splunk/appserver/static/application.css'), 'utf8');
    for (const center of Object.values(centers).slice(0, 5)) {
        assert.ok(stylesheet.includes('a[href*="/splunk-cisco-dashboards/command_center_' + center.id + '"]'));
    }
});

test('compact operational tables keep row actions visible while full results retain every column', () => {
    const rows = [{ Time: 1, Test: 'A', Severity: 'High', Id: '321', Permalink: 'https://app.thousandeyes.com' }];
    assert.deepEqual(resultColumns(rows, { pivot: ['Permalink', 'thousandeyes'] }), ['Permalink', 'Time', 'Test']);
    assert.deepEqual(resultColumns(rows), Object.keys(rows[0]));
    const clients = centers.infrastructure.tabs.find(tab => tab.id === 'campus_wireless');
    const trend = clients.sections[0].panels.find(item => item.id === 'mod_wireless_client_trend_health');
    assert.deepEqual(trend.overlayFields, ['Wireless Health', 'Warning Threshold', 'Healthy Threshold']);
    assert.equal(trend.stacked, true);
    assert.equal(trend.colors.Healthy, '#4cbf7f');
    const score = centers.readiness.tabs[0].sections[0].panels;
    assert.deepEqual(score.filter(item => item.pivot?.[1] === 'readinessSite').map(item => item.id),
        ['score_per_site_nrs_only', 'score_per_site']);
});

test('metric motion eases from the previous reading to the exact target in 900 ms', () => {
    assert.equal(countUpValue(0, 80, -1), 0);
    assert.equal(countUpValue(0, 80, 450), 70);
    assert.equal(countUpValue(80, 0, 450), 10);
    assert.equal(countUpValue(5, -3, 900), -3);
    assert.equal(countUpValue(0, 1.023, 950), 1.023);
});

test('animated frames respect metric precision, units and nonnumeric readings', () => {
    assert.equal(formatFrame({}, 13.45, 100), '13');
    assert.equal(formatFrame({}, 1800, 2500), '1.8K');
    assert.equal(formatFrame({ suffix: '%', precision: 1 }, 12.523, 25.6), '12.5%');
    assert.equal(formatFrame({ suffix: ' ms' }, 21, 55), '21ms');
    const panel = { metric: 'reading' };
    for (const reading of [null, '', 'unavailable']) {
        assert.equal(headline(panel, [{ reading }]).target, null);
    }
    assert.equal(headline({ ...panel, id: 'last_refresh' }, [{ reading: 1700000000 }]).target, null);
    assert.equal(headline(panel, [{ reading: '0' }]).target, 0);
});

const { formatSpl } = load('common/components/formatSpl.ts');

test('SPL display preserves literals, macros, comments and escaped pipes', () => {
    const base = '`scope("a|b")` "a\\"|b" field=foo\\|bar ``` note | [ ```';
    const last = '| where match(\'a|b\', "one|two")';
    assert.equal(formatSpl(base + ' ' + last), base + '\n' + last);
    for (const partial of ['index=a | eval x="oops', 'index=a | append [ stats count', 'x | eval a=if(']) {
        assert.equal(formatSpl(partial), partial);
    }
});

test('SPL display indents case pairs, aggregates and nested pipelines', () => {
    const lines = ['index=a', '| eval x=case(', '    a=1,"yes",', '    true(),"no"', ')',
        '| timechart bins=60', '    count(eval(x="yes")) as Success', '    count(eval(x="no")) as Failure',
        '| appendpipe [', '    stats count', '    | where count=0', ']'];
    assert.equal(formatSpl(lines.join(' ')), lines.join('\n'));
    assert.equal(formatSpl(lines.join('\n')), lines.join('\n'));
});

test('workspace and command center measurements keep their unit through animation and diagnosis', () => {
    const { metricUnit, formatMetricDisplayValue } = load('common/lib/metricValueFormat.ts');
    for (const [metric, unit] of [
        ['WindowFailureRatePct', '%'], ['Failure Rate %', '%'], ['HealthyPct', '%'],
        ['availability_pct', '%'], ['WindowMinAvailabilityPct', '%'], ['AdoptionRate', '%'],
        ['WindowPeakLatencyMs', 'ms'], ['avg_loss_pct', '%'], ['avg_jitter_ms', 'ms'],
        ['WindowRiskMultiplier', '×'], ['SNAS', '/100'], ['WindowQuality', '/100'],
        ['DataAgeMinutes', 'min'], ['WindowAuthentications', ''], ['Items', ''], ['Clients', ''],
    ]) {
        const panel = { metric };
        const reading = headline(panel, [{ [metric]: 4.8 }]);
        assert.equal(metricUnit(metric), unit);
        assert.equal(reading.exact, '4.8' + unit);
        assert.equal(reading.label, formatMetricDisplayValue(4.8, unit));
        assert.equal(formatFrame(panel, 4.8, 4.8), reading.label);
        assert.equal(headline(panel, []).label, '—');
    }
    assert.equal(metricUnit('WindowFailureRatePct', ' ms '), 'ms');
    assert.equal(formatMetricDisplayValue('4.8%', '%'), '4.8%');
    assert.equal(formatMetricDisplayValue('3 of 4 available', '%'), '3 of 4 available');
    assert.equal(formatMetricDisplayValue(1000, metricUnit('WindowBytesOut')), '1 KB');
    assert.equal(headline({ metric: 'Total', suffix: ' devices' }, [{ Total: 5 }]).unit, 'devices');
});

test('all packaged workspace and command center measurement fields have compatible units', () => {
    const { metricUnit } = load('common/lib/metricValueFormat.ts');
    const { panelUnit } = load('pages/command_center/presentation.ts', {
        '@/common/lib/metricValueFormat': load('common/lib/metricValueFormat.ts'),
        '@/common/lib/metricSeverity': severity,
    });
    const panels = Object.values(centers).flatMap(center =>
        center.tabs.flatMap(tab => tab.sections.flatMap(section => section.panels)));
    const catalogue = fs.readFileSync(path.join(__dirname, '../src/main/resources/splunk/default/searchbase.conf'), 'utf8');
    let checked = 0;
    for (const stanza of catalogue.split(/^\[/m)) {
        const id = stanza.split(']')[0];
        const options = stanza.match(/^viz_options = (\{.*\})$/m);
        if (!options) continue;
        const { overview, mapFooter } = JSON.parse(options[1]);
        for (const def of [overview, mapFooter].flat().filter(Boolean)) {
            const unit = metricUnit(def.valueField, def.unit);
            if (id === 'secure_networking_zta_ise_auth_failure_rate_trend') assert.equal(unit, '%');
            if (!def.valueField || !unit) continue;
            for (const panel of panels.filter(p => p.searchId === id && p.metric === def.valueField)) {
                assert.equal(panelUnit(panel), unit, id);
                checked++;
            }
        }
    }
    assert.ok(checked > 0);
});

test('command center series use the plotted measurement independently from the headline', () => {
    const rate = { metric: 'WindowFailureRatePct', suffix: '%' };
    assert.equal(chartUnit(rate, 'Failure Rate %'), '%');
    assert.equal(chartUnit(rate, 'Connect Failures'), '');
    assert.equal(chartUnit({ metric: 'HealthyPct', suffix: '%' }, 'Devices'), '');
    assert.equal(chartUnit({ metric: 'Wireless Health', suffix: '%' }, 'Wireless Health'), '%');
    assert.equal(chartUnit({ metric: 'WindowRetainability' }, 'ise_success'), '%');
    assert.equal(chartUnit({ metric: 'WindowPeakLatencyMs' }, 'P95 Latency ms'), 'ms');
});

const { previews, preview } = load('pages/command_center/previews.ts', {
    './presentation': { numeric: load('common/lib/metricValueFormat.ts').toFiniteMetricNumber, displayCell: String },
});
const allPanels = Object.values(centers).flatMap(center => center.tabs)
    .flatMap(tab => tab.sections).flatMap(section => section.panels);

test('every table preview has a chart recipe and leaves full results and action fields intact', () => {
    const panels = allPanels.filter(panel => !panel.summaryOnly && panel.kind === 'table');
    assert.equal(panels.length, 107);
    assert.equal(panels.filter(panel => panel.pivot).length, 7);
    for (const panel of panels) {
        const key = panel.searchId || panel.id;
        assert.ok(previews[key], key);
        const [label, ...fields] = previews[key];
        const row = Object.freeze(Object.fromEntries([
            ...label.split('|').map(name => [name, 'Example']), ...fields.map(name => [name, '0']),
            ['_time', 1700000000], ['extra', 'raw'],
        ]));
        const chart = preview(panel, Object.freeze([row]));
        assert.ok(['bar', 'line'].includes(chart.panel.kind), key);
        assert.equal(chartValues(chart.panel, chart.rows).data[0].v0, fields.length ? 0 : 1, key);
        assert.equal(row.extra, 'raw');
        assert.deepEqual(chart.panel.pivot, panel.pivot);
        assert.deepEqual(chart.panel.drilldownIds, panel.drilldownIds);
    }
});

test('categorical rows count by group and paired measurements use bounded average columns', () => {
    const detail = allPanels.find(item => item.id === 'config_detail');
    const chart = preview(detail, [{ Who: 'a' }, { Who: 'b' }, { Who: 'b' }]);
    assert.deepEqual(chartValues(chart.panel, chart.rows).data, [{ category: 'b', v0: 2 }, { category: 'a', v0: 1 }]);
    const scatter = allPanels.find(item => item.id === 'env_scatter');
    const grouped = preview(scatter, [{ users: 0, temp_f: 60 }, { users: 0, temp_f: 70 }, { users: 10, temp_f: 74 }]);
    assert.equal(grouped.panel.kind, 'column');
    assert.deepEqual(chartValues(grouped.panel, grouped.rows).data.map(row => row.v0), [65, 74]);
});

test('regular series expose missing intervals without synthesizing a measurement', () => {
    const panel = { kind: 'line', y: ['value'] };
    const series = times => chartValues(panel, times.map(_time => ({ _time, value: 0 }))).data.map(row => row.v0);
    assert.deepEqual(series([0, 60, 180, 240]), [0, 0, null, 0, 0]);
    assert.deepEqual(series([0, 60, 3600, 3660]), [0, 0, null, null, 0, 0]);
    assert.deepEqual(series([0, 60, 180, 360]), [0, 0, 0, 0]);
});

test('panels without Studio links inherit their packaged Searchbase investigations', () => {
    for (const [id, target] of [
        ['secure_networking_site_connectivity_summary', 'it_critical_systems_ds_site_health'],
        ['secure_networking_sse_cloud_firewall_verdict_split', 'secure_networking_sse_security_event_detail'],
        ['secure_networking_fmc_top_url_categories_blocked', 'secure_networking_fmc_blocked_connection_detail'],
    ]) {
        assert.deepEqual(allPanels.find(item => item.id === id).drilldownIds, [target]);
    }
});

test('all enabled catalog bands have a measurement, ordered limits and consistent boundaries', () => {
    const { metricBands, computeStatus } = severity;
    let checked = 0;
    for (const stanza of catalog.split(/^\[/m)) {
        const raw = stanza.match(/^viz_options = (.*)$/m);
        if (!raw) continue;
        const opts = JSON.parse(raw[1]);
        const seen = new Map();
        for (const item of [opts, opts.mapFooter, ...[opts.overview].flat()]) {
            if (!item?.thresholds?.enabled) continue;
            const id = stanza.split(']')[0];
            const rule = metricBands(item.thresholds);
            assert.ok(rule && item.valueField, id);
            const spl = stanza.split('\nsearch = ')[1];
            assert.ok(spl.includes(item.valueField), id);
            if (seen.has(item.valueField)) assert.deepEqual(rule, seen.get(item.valueField), id);
            seen.set(item.valueField, rule);
            const sample = {};
            if (rule.minimumSamples !== undefined) {
                assert.ok(rule.minimumSamples > 0 && spl.includes(rule.sampleField), id);
                assert.equal(computeStatus(0, rule, {}), 'unknown', id);
                sample[rule.sampleField] = rule.minimumSamples;
            }
            assert.equal(computeStatus(rule.warning ?? rule.critical, rule, sample), 'healthy', id);
            if (rule.critical !== undefined) {
                const step = rule.direction === 'lower_is_better' ? 1 : -1;
                assert.equal(computeStatus(rule.critical + step, rule, sample), 'critical', id);
            }
            checked++;
        }
    }
    assert.ok(checked >= 74);
});

const { priorWindow, sparkPath } = load('pages/command_center/ztaMetrics.ts');

test('ZTA comparison respects snapped Splunk windows and declines unsupported ranges', () => {
    assert.deepEqual(priorWindow({ earliest: '-24h@h', latest: 'now' }), { earliest: '-48h@h', latest: '-24h@h' });
    assert.deepEqual(priorWindow({ earliest: '1000', latest: '1200' }), { earliest: '800', latest: '1000' });
    assert.equal(priorWindow({ earliest: '-1mon@mon', latest: 'now' }), undefined);
    assert.equal(priorWindow({ earliest: '-7d@d', latest: '-2d@d' }), undefined);
});

test('ZTA trends preserve gaps and flat readings without inventing data', () => {
    assert.equal(sparkPath([null, 1, NaN]), '');
    assert.equal(sparkPath([0, 0]), 'M0.00 20.00L100.00 20.00');
    assert.equal(sparkPath([0, 1, null, 2, 1]), 'M0.00 35.00L25.00 20.00M75.00 5.00L100.00 20.00');
});

test('ZTA hover uses plotted coordinates, skips missing buckets and preserves zero', () => {
    const { nearestReading, sparkPoints, priorOffset } = load('pages/command_center/ztaMetrics.ts');
    const points = sparkPoints([0, null, 100, 10]);
    assert.equal(nearestReading(points, 0), 0);
    assert.equal(nearestReading(points, 40), 2);
    assert.equal(nearestReading(points, 100), 3);
    assert.equal(points[2].y, 5);
    assert.equal(nearestReading([], 30), -1);
    assert.equal(priorOffset({ earliest: '-24h@h', latest: 'now' }), 86400);
    assert.equal(priorOffset({ earliest: '200', latest: '260' }), 60);
});

test('long section strips keep deep links visible without dropping other sections', () => {
    const { sectionChoices } = load('pages/command_center/ztaMetrics.ts');
    const items = Array.from({ length: 10 }, (_, i) => ({ id: String(i) }));
    for (const limit of [3, 6]) {
        for (const active of items) {
            const { shown, more } = sectionChoices(items, active, limit);
            assert.equal(shown.length, limit);
            assert.ok(shown.includes(active));
            assert.equal(new Set([...shown, ...more]).size, 10);
        }
    }
});

test('coverage distinguishes measured zero, insufficient samples and missing results', () => {
    const { readingNote } = load('pages/command_center/ztaMetrics.ts');
    const zero = { label: '0%' };
    assert.equal(readingNote({}, zero), '');
    assert.equal(readingNote({}, { label: '—' }), 'No reading');
    assert.equal(readingNote({}, { ...zero, insufficient: true }), 'Insufficient data to score');
    assert.equal(readingNote({ loading: true }, zero), 'Loading…');
    assert.equal(readingNote({ error: 'failed' }, zero), 'Search unavailable');
    assert.equal(readingNote({ rowLimitReached: true }, zero), 'Result limit reached');
});

const { linkedChoices, resolveLinks, resultsCsv } = load('pages/command_center/ztaLinks.ts');
test('ZTA personal investigations only resolve packaged diagnostic IDs', () => {
    const allowed = linkedChoices(centers.zta);
    const defaults = allowed.slice(0, 2);
    assert.ok(allowed.length >= 4);
    assert.equal(allowed.length, new Set(allowed).size);
    for (const saved of [null, 'bad json', '{}', '["| makeresults"]', '[null]']) {
        assert.deepEqual(resolveLinks(saved, defaults, allowed), defaults);
    }
    const custom = [allowed[3], allowed[1], allowed[3]];
    assert.deepEqual(resolveLinks(JSON.stringify(custom), defaults, allowed), custom.slice(0, 2));
    assert.deepEqual(resolveLinks('[]', defaults, allowed), []);
});
test('ZTA result exports escape formulas, quotes, commas and missing columns', () => {
    const csv = resultsCsv([{ a: ' =SUM(A2)', b: 'a,"b"' }, { a: -2, c: '@a' }]);
    assert.equal(csv, '"a","b","c"\r\n"\' =SUM(A2)","a,""b""",""\r\n"-2","","\'@a"');
});

test('ZTA perspectives reconcile buckets and reject partial or empty distributions', () => {
    const { distribution, recipe, perspectives } = load('pages/command_center/ztaPerspectives.ts', {
        './presentation': { chartValues, numeric: value => value == null ? null : Number(value) },
    });
    const [auth, ise, status] = centers.zta.tabs[0].sections[0].panels;
    assert.deepEqual(recipe(auth, 'Attempts').y, ['BucketAuthentications']);
    assert.ok(perspectives(ise).includes('Heatmap'));
    assert.equal(perspectives(status)[0], 'Breakdown');
    const rows = [0, 1, 2, 3, 4].map(i => ({
        _time: 1700000000 + i * 3600, Success: i, Failure: 1, BucketAuthentications: i + 1, WindowAuthentications: 15,
    }));
    const model = distribution(auth, rows);
    assert.equal(model.total, 15);
    assert.deepEqual(model.totals, [10, 5]);
    assert.deepEqual(model.groups.map(g => g.counts), [[1, 2], [5, 2], [4, 1]]);
    assert.equal(distribution(auth, [{ ...rows[1], Failure: null }]), undefined);
    assert.equal(distribution(auth, [{ ...rows[1], Failure: -1, Success: 3 }]), undefined);
    assert.equal(distribution(status, [{ Connected: 0, Denied: 0, BucketConnections: 0 }]), undefined);
    assert.equal(distribution(status, [{ Connected: 9, Denied: 1, BucketConnections: 10 }]).total, 10);
});

test('ZTA links retain a perspective only in a valid investigation', () => {
    const center = centers.zta;
    const route = readRoute(center, '');
    const panel = route.section.panels[0];
    const url = routeUrl('https://host/app', { ...route, panel, perspective: 'Access flow' });
    assert.equal(readRoute(center, url.search).perspective, 'Access flow');
    assert.equal(readRoute(center, '?perspective=Heatmap').perspective, undefined);
});

test('Authentication opens the failure heatmap and reconciles RADIUS outcomes against BucketTotal', () => {
    const { distribution, perspectives } = load('pages/command_center/ztaPerspectives.ts', {
        './presentation': { chartValues, numeric: value => value == null ? null : Number(value) },
    });
    const [failure, policy, radius] = centers.zta.tabs[1].sections[0].panels;
    assert.deepEqual(perspectives(failure), ['Heatmap', 'Trend', 'By device']);
    assert.deepEqual(perspectives(policy), ['Trend', 'Heatmap']);
    assert.deepEqual(perspectives(radius), ['Breakdown', 'Trend']);
    const row = { _time: 1700000000, Success: 18, Failure: 2, BucketTotal: 20, WindowFailures: 2, WindowAuths: 20 };
    assert.deepEqual(distribution(radius, [row]).totals, [18, 2]);
    assert.equal(distribution(radius, [{ ...row, BucketTotal: 21 }]), undefined);
});

test('all ZTA device lenses use the linked device search and table lenses bypass chart previews', () => {
    const { perspectives, recipe, deviceSearch } = load('pages/command_center/ztaPerspectives.ts', {
        './presentation': { chartValues },
    });
    let devices = 0;
    let tables = 0;
    for (const tab of centers.zta.tabs) {
        for (const section of tab.sections) {
            for (const panel of section.panels) {
                const modes = perspectives(panel);
                if (modes.includes('By device')) {
                    devices += 1;
                    const plot = recipe(panel, 'By device');
                    assert.ok(panel.drilldownIds.includes(deviceSearch));
                    assert.equal(plot.searchId, deviceSearch);
                    assert.equal(plot.x, 'Network Device');
                    assert.deepEqual(plot.y, ['Fail Rate %']);
                    assert.ok(!perspectives({ ...panel, drilldownIds: [] }).includes('By device'));
                }
                if (modes.includes('Table')) {
                    tables += 1;
                    assert.equal(recipe(panel, 'Table'), undefined);
                    if (modes.includes('Ranked')) assert.equal(recipe(panel, 'Ranked').kind, 'bar');
                }
            }
        }
    }
    assert.ok(devices >= 4);
    assert.ok(tables >= 2);
});

test('every command center retains its panel, scoped route and original search across V2 perspectives', () => {
    const { perspectives, recipe } = load('pages/command_center/ztaPerspectives.ts', {
        './presentation': { chartValues },
    });
    for (const center of Object.values(centers)) {
        let switches = 0;
        for (const tab of center.tabs) for (const section of tab.sections) {
            for (const panel of section.panels) {
                const options = perspectives(panel);
                if (panel.summaryOnly) {assert.deepEqual(options, []); continue;}
                if (!options.length) {
                    assert.equal(panel.pivot?.[1], 'readinessSite');
                    continue;
                }
                switches++;
                for (const perspective of options) {
                    const url = routeUrl('https://host/app', { ...readRoute(center, ''), tab, section, panel, perspective });
                    const restored = readRoute(center, url.search);
                    assert.equal(restored.panel?.id, panel.id);
                    assert.equal(restored.perspective, perspective);
                    const chart = recipe(panel, perspective);
                    if (perspective === 'Table') {assert.equal(chart, undefined);}
                    else if (perspective !== 'By device') {
                        assert.equal(chart.searchId, panel.searchId);
                        assert.equal(chart.spl, panel.spl);
                    }
                }
            }
        }
        assert.ok(switches > 0, center.id);
    }
});

test('operational scoring honors inclusive Studio boundaries and preserves unscored readings', () => {
    const panels = Object.values(centers).flatMap(c => c.tabs.flatMap(t => t.sections.flatMap(s => s.panels)));
    const scored = panels.filter(p => p.studioBands);
    assert.equal(new Set(scored.map(p => p.id)).size, 16);
    for (const panel of scored) {
        const { bounds: [low, high], labels } = panel.studioBands;
        const status = n => headline(panel, [panel.id === 'q5_at_risk_count'
            ? { at_risk: n, label: n + ' / 25' } : { [panel.metric]: n }]).status;
        assert.equal(status(low - 0.01), labels[0] ?? undefined, panel.id);
        assert.equal(status(low), labels[1], panel.id);
        assert.equal(status(high), labels[2], panel.id);
        assert.equal(headline(panel, []).status, undefined);
    }
    const ap = scored.find(p => p.id === 'q5_at_risk_count');
    assert.equal(headline(ap, [{ at_risk: 3, label: '3 / 25' }]).label, '3 / 25');
});
