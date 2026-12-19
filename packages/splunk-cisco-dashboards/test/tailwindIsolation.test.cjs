const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const postcss = require('postcss');
const { plugins } = require('../postcss.config');

const entry = path.resolve(__dirname, '../src/main/webapp/common/styles/tailwind.css');
const stylesheet = postcss(plugins).process(fs.readFileSync(entry, 'utf8'), { from: entry });

test('compiled utilities, focus outlines and animation properties stay inside the Splunk app', async () => {
    const compiled = await stylesheet;
    const css = compiled.css;
    assert.doesNotMatch(css, /@property\s+--tw-|var\(--tw-|@keyframes\s+(?:spin|ping|pulse|bounce)\b/);
    assert.match(css, /@property\s+--scd-tw-/);

    const flex = [];
    const outlines = [];
    compiled.root.walkRules(rule => {
        if (rule.selector.endsWith(' .flex') || rule.selector === '.flex') flex.push(rule);
        if (rule.selector.includes('focus\\:outline-none')) {
            rule.walkDecls('outline', declaration => outlines.push(declaration.value));
        }
    });
    assert.ok(flex.length > 0);
    for (const rule of flex) {
        for (const mount of ['#scan-root', '.scd-insights-layer-content', 'data-workspace-modal-portal']) {
            assert.ok(rule.selector.includes(mount), rule.selector);
        }
    }
    assert.ok(outlines.includes('2px solid transparent'), 'keyboard focus must remain visible in forced colors');
});

test('the right-side map and independently scrolling metrics share one compiled sizing rule', async () => {
    const compiled = await stylesheet;
    const layout = {};
    compiled.root.walkRules(rule => {
        const target = rule.selector.match(/\.scd-overview-(split|metrics|map|splitter)\[data-map-position=["']?right/);
        if (!target) return;
        const part = target[1];
        assert.equal(rule.parent.name, 'container');
        assert.match(rule.parent.params, /^workspace-content\s*\(width\s*>=/);
        layout[part] = { query: rule.parent };
        rule.walkDecls(decl => { layout[part][decl.prop] = decl.value; });
    });
    // If the containment rule gets lost, the map grows as tall as all tile
    // sections combined and the sites disappear below the viewport.
    assert.equal(layout.split['flex-direction'], 'row');
    assert.equal(layout.metrics.contain, 'size');
    assert.equal(layout.metrics.position, 'relative', 'offscreen tile labels must scroll with the metrics');
    assert.equal(layout.map.width, 'auto');
    assert.equal(layout.splitter.display, 'flex');
    for (const part of ['metrics', 'map', 'splitter']) {
        assert.ok(layout[part].query === layout.split.query, part);
    }
});

test('the workspace toolbar reserves room for its title and moves secondary controls into the menu in order', async () => {
    const compiled = await stylesheet;
    const breakpoints = {};
    let brand;
    let narrowTitle;
    compiled.root.walkRules(rule => {
        if (rule.selector.includes('.scd-workspace-brand')) {
            rule.walkDecls('flex-basis', decl => { brand = decl.value; });
            if (rule.selector.includes('data-sui-heading-variant')) {
                assert.match(rule.parent.params, /^workspace-brand\s*\(width\s*</);
                rule.walkDecls('font-size', decl => { narrowTitle = decl.value; });
            }
        }
        const option = rule.selector.match(/\.scd-header-(map-layout|refresh-rate|app-version)/);
        if (!option) return;
        rule.walkDecls('display', decl => {
            if (decl.value !== 'none') return;
            assert.equal(rule.parent.name, 'container');
            const query = rule.parent.params.match(/^workspace-content\s*\(width\s*<\s*(\d+)px\)/);
            assert.ok(query, rule.parent.params);
            breakpoints[option[1]] = Number(query[1]);
        });
    });
    assert.match(brand, /min\(100%,\s*\d+px\)/);
    assert.equal(narrowTitle, '20px', 'the compact title overrides the title1 compatibility rule');
    assert.ok(breakpoints['map-layout'] > breakpoints['refresh-rate']);
    assert.ok(breakpoints['refresh-rate'] > breakpoints['app-version']);
    const source = fs.readFileSync(path.resolve(__dirname, '../src/main/webapp/pages/executive_insights/index.tsx'), 'utf8');
    const header = source.slice(source.indexOf('<header className="scd-c3-toolbar'), source.indexOf('</header>'));
    assert.match(header, /<header[^>]*\bflex-wrap\b/);
    const menu = header.slice(header.indexOf('label="Dashboard actions"'));
    for (const action of ['MAP_LAYOUT_OPTIONS.map', 'AUTO_REFRESH_OPTIONS.map', 'App details and upgrades']) {
        assert.ok(menu.includes(action), action);
    }
});
