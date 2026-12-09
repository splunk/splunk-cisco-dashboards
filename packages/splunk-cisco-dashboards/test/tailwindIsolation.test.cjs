const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const postcss = require('postcss');
const { plugins } = require('../postcss.config');

test('compiled utilities, focus outlines and animation properties stay inside the Splunk app', async () => {
    const entry = path.resolve(__dirname, '../src/main/webapp/common/styles/tailwind.css');
    const compiled = await postcss(plugins).process(fs.readFileSync(entry, 'utf8'), { from: entry });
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
