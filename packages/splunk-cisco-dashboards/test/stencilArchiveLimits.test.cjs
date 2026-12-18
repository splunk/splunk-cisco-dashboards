const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const fflate = require('fflate');

const filename = path.join(__dirname, '../src/main/webapp/common/components/diagram/ShapesTab.tsx');
const source = fs.readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source + '\nexport { collectStencilEntries };', {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
}).outputText;
function loadCollector(unzipSync) {
    const api = {};
    const load = name => name === 'fflate' ? { ...fflate, unzipSync } : {};
    new Function('exports', 'require', compiled)(api, load);
    return api.collectStencilEntries;
}

test('a normal nested Visio import retains the image bytes', () => {
    const image = Uint8Array.of(1, 2, 3);
    const nested = fflate.zipSync({ 'visio/media/image.png': image });
    const result = loadCollector(fflate.unzipSync)(fflate.zipSync({ 'stencils.vssx': nested }));
    assert.deepEqual(result.entries.get('stencils.vssx/visio/media/image.png').bytes, image);
});

test('size limits are checked before allocation, including stored entries and nested totals', () => {
    const MiB = 1024 * 1024;
    function run(entries, nestedEntries = []) {
        const calls = [entries, nestedEntries];
        return loadCollector((bytes, { filter }) => {
            for (const entry of calls.shift()) filter(entry);
            return calls.length ? { 'inner.vssx': Uint8Array.of(1) } : {};
        })(Uint8Array.of(1));
    }
    const deflated = { compression: 8, size: 1, originalSize: 32 * MiB };
    assert.doesNotThrow(() => run([deflated]));
    assert.throws(() => run([{ ...deflated, originalSize: 32 * MiB + 1 }]), /import limits/);
    assert.throws(() => run([{ compression: 0, size: 32 * MiB + 1, originalSize: 1 }]), /import limits/);
    assert.throws(() => run(Array(4).fill(deflated), [deflated]), /import limits/);
    const empty = { compression: 0, size: 0, originalSize: 0 };
    assert.throws(() => run(Array(8192).fill(empty), [empty]), /import limits/);
});
