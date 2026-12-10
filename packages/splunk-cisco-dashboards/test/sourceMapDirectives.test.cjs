const assert = require('node:assert/strict');
const test = require('node:test');
const { stripSourceMapDirectives } = require('../bin/source_map_directives');

test('preserves embedded CSS source-map text and subsequent chart code', () => {
    const body = 'const css = `\n/*# sourceMappingURL=data:,` + url;\nchart.render();';
    assert.equal(stripSourceMapDirectives(body), body);
    assert.equal(stripSourceMapDirectives(body + '\n//# sourceMappingURL=chart.js.map').trimEnd(), body);
    assert.equal(stripSourceMapDirectives('a/*# sourceMappingURL=a.map */+b'), 'a +b');
});
