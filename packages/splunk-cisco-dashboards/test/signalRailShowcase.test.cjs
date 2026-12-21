const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const load = (file, requireFn = require) => {
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
        compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
    }).outputText)(requireFn, mod, mod.exports);
    return mod.exports;
};
const series = load('src/main/webapp/common/lib/signalRailSeries.ts');
test('only live timestamped samples can become a rail trend, including measured zero', () => {
    for (const source of ['loading', 'mock', 'error']) assert.deepEqual(series.observedSignalSeries(source, [1, 2], [10, 20]), []);
    for (const [values, times] of [[[1], [10]], [[1, 2], []], [[1, NaN], [10, 20]], [[1, 2], [10, Infinity]], [[1, 2], [10, 10]]]) {
        assert.deepEqual(series.observedSignalSeries('live', values, times), []);
    }
    assert.deepEqual(series.observedSignalSeries('live', [5, 0], [20, 10]), [{time: 10, value: 0}, {time: 20, value: 5}]);
});
test('trends stay bounded and equality sees time/value updates without reordering inputs', () => {
    const values = Array.from({length: 100}, (_, i) => i);
    const points = series.observedSignalSeries('live', values, values);
    assert.equal(points.length, 60); assert.equal(points[0].time, 40);
    assert.equal(series.sameSignalSeries(points, [...points]), true);
    assert.equal(series.sameSignalSeries(points, [{...points[0], value: 99}, ...points.slice(1)]), false);
    assert.equal(values[0], 0);
});
test('live epoch milliseconds keep their actual date and timezone in hover labels', () => {
    const time = Date.UTC(2026, 10, 12, 18, 30);
    assert.match(series.formatSignalRailTime(time, 'en-US', 'UTC'), /Nov 12, 2026.*06:30.*UTC/);
    assert.deepEqual(series.observedSignalSeries('live', [1, 2], [time, 1e50]), []);
});
const showcaseRequire = id => {
    if (id === '@splunk/splunk-utils/url') return {createStaticURL: p => '/static/' + p};
    if (id === '@/common/lib/signalRailSeries') return series;
    if (id === '@/common/icons/SuiIcon') return {ExternalLink: p => React.createElement('span', p)};
    return require(id);
};
const showcase = load('src/main/webapp/common/components/workspace/SignalRailShowcase.tsx', showcaseRequire).default;
const overflowShowcase = load('src/main/webapp/common/components/workspace/SignalRailShowcase.tsx', id => id === 'react'
    ? {...React, useState: () => [true, () => {}]} : showcaseRequire(id)).default;
const kpis = [
    {id: 'a', label: 'A long unchanged healthy label', value: 0, status: 'healthy', category: 'Network', href: '/search?a', canOpen: true},
    {id: 'b', label: 'Critical signal', value: 57, status: 'critical', category: 'Network'},
    {id: 'c', label: 'Unavailable classification', value: '--', status: 'unknown', category: 'Network'},
];
const render = (variant, extra = {}) => renderToStaticMarkup(React.createElement(showcase, {
    kpis, variant, fontSize: 'standard', density: 'comfortable', rows: 1, durationSeconds: 0, paused: false, ...extra,
}));
test('all three styles retain real values, long labels, unknowns and existing Search links', () => {
    for (const variant of ['prism-pulse', 'signal-orbit', 'event-horizon']) {
        const html = render(variant);
        assert.equal((html.match(/<article /g) || []).length, 3);
        for (const kpi of kpis) assert.ok(html.includes(kpi.label));
        assert.match(html, />0<\/span>/); assert.match(html, /Watching/);
        assert.match(html, /rel="noopener noreferrer"/);
        assert.equal((html.match(/No trend<\/span>/g) || []).length, 3);
        assert.doesNotMatch(html, /Configure Signal Rail/);
    }
});
test('Prism features first critical signal; Orbit preserves order and does not expose gauge percentages', () => {
    assert.ok(render('prism-pulse').indexOf('Critical signal') < render('prism-pulse').indexOf(kpis[0].label));
    const orbit = render('signal-orbit');
    assert.ok(orbit.indexOf(kpis[0].label) < orbit.indexOf('Critical signal'));
    assert.doesNotMatch(orbit, /role="progressbar"|aria-valuenow|<svg/);
    assert.deepEqual(kpis.map(k => k.id), ['a', 'b', 'c']);
});
test('movement waits for an overflow measurement rather than repeating a set that fits', () => {
    assert.equal((render('event-horizon', {durationSeconds: 60}).match(/<article /g) || []).length, 3);
});
test('when overflow is measured, scrolling duplicates are inaccessible and no signals are omitted', () => {
    const html = renderToStaticMarkup(React.createElement(overflowShowcase, {
        kpis, variant: 'event-horizon', fontSize: 'standard', density: 'comfortable', rows: 2,
        durationSeconds: 60, paused: true,
    }));
    assert.match(html, /data-paused="true"/);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /tabindex="-1"/);
    assert.equal((html.match(/<article /g) || []).length, 6);
});
test('Prism keeps one integrated control set outside scrolling duplicates and reserves red facets for critical signals', () => {
    const controls = React.createElement('button', null, 'Preview rail controls');
    const html = renderToStaticMarkup(React.createElement(overflowShowcase, {
        kpis, variant: 'prism-pulse', fontSize: 'standard', density: 'comfortable', rows: 1,
        durationSeconds: 60, paused: true, controls,
    }));
    assert.equal((html.match(/Preview rail controls/g) || []).length, 1);
    assert.match(html, /showcase-integrated-controls/);
    assert.match(html, /prism-critical-facet\.png/);
    const noCritical = render('prism-pulse', { kpis: kpis.filter(k => k.status !== 'critical'), controls });
    assert.doesNotMatch(noCritical, /prism-critical-facet\.png/);
    assert.match(noCritical, /Watching/);
});

test('One Cisco Glass works inside opaque Splunk navigation and respects accessibility preferences', () => {
    const { ServerStyleSheet } = require('styled-components');
    const { SplunkThemeProvider, unstable_splunk1cdThemeCustomizer } = require('@splunk/themes');
    const { TransparencyToggleProvider } = require('@splunk/react-ui/TransparencyToggle');
    const rail = load('src/main/webapp/common/components/workspace/SignalRailTicker.tsx', id => {
        if (id === './OneCdPrimitives') return load('src/main/webapp/common/components/workspace/OneCdPrimitives.tsx');
        if (id === '@/common/lib/utils') return { cn: (...classes) => classes.filter(Boolean).join(' ') };
        if (id === '@/common/config/insightsWorkspaces') return { readUserScopedStorageItem: () => null };
        if (id === '@/common/lib/refinedSignalRail') return load('src/main/webapp/common/lib/refinedSignalRail.ts');
        if (id === './SignalRailShowcase' || id === './RefinedSignalRail') return {};
        if (id === '@/common/icons/SuiIcon') return { ExternalLink: 'span', Palette: 'span', Play: 'span', Pause: 'span' };
        return require(id);
    }).default;

    function renderCard(colorScheme, preference, defaultVariant = 'one-cisco-glass') {
        const sheet = new ServerStyleSheet();
        const original = global.window;
        try {
            global.window = { matchMedia: media => ({
                media, matches: media === preference ||
                    (media === '(prefers-reduced-transparency: no-preference)' && preference !== '(prefers-reduced-transparency: reduce)'),
            }) };
            const app = React.createElement(SplunkThemeProvider, {
                family: 'prisma', colorScheme, density: 'comfortable', customizeTheme: unstable_splunk1cdThemeCustomizer,
            }, React.createElement(TransparencyToggleProvider, { enabled: false },
                React.createElement(rail, { kpis, defaultVariant, durationSeconds: 0 })));
            const html = renderToStaticMarkup(sheet.collectStyles(app));
            assert.match(html, /A long unchanged healthy label/);
            return sheet.getStyleTags();
        } finally {
            sheet.seal();
            if (original === undefined) delete global.window;
            else global.window = original;
        }
    }

    for (const theme of ['dark', 'light']) {
        assert.match(renderCard(theme), /backdrop-filter:\s*blur\(10px\)/);
        assert.doesNotMatch(renderCard(theme, '(prefers-reduced-transparency: reduce)'), /backdrop-filter:/);
        assert.doesNotMatch(renderCard(theme, '(prefers-contrast: more)'), /backdrop-filter:/);
    }
});

test('workspace hover fix disables only backdrop sampling on glass cards and KPI grips', () => {
    const css = fs.readFileSync(path.join(root, 'src/main/webapp/common/styles/tailwind.css'), 'utf8');
    const rules = require('postcss').parse(css).nodes.filter(node => node.type === 'rule');
    const rail = "#scan-root .scd-overview-page [data-variant='one-cisco-glass'] .scd-signal-rail-item";
    const grip = '#scan-root .scd-overview-page .scd-workspace-kpi-tile .group\\/tile-actions > button';
    const rule = rules.find(node => node.selectors.includes(rail));
    assert.deepEqual(rule.selectors, [rail, grip]);
    assert.deepEqual(rule.nodes.map(({ prop, value }) => [prop, value]), [
        ['-webkit-backdrop-filter', 'none'], ['backdrop-filter', 'none'],
    ]);
});
