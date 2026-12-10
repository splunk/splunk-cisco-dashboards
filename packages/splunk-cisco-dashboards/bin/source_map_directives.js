const { tokenizer } = require('acorn');

function sourceMapDirectives(source) {
    const ranges = [];
    if (!/[#@]\s*sourceMappingURL\s*=/.test(source)) return ranges;
    // Dependency code can build CSS source-map comments inside template strings.
    // Only JavaScript comments belong to the output bundle's source map.
    const tokens = tokenizer(source, {
        ecmaVersion: 'latest',
        onComment(block, text, start, end) {
            if (/^[#@]\s*sourceMappingURL\s*=/.test(text)) ranges.push([start, end]);
        },
    });
    while (tokens.getToken().type.label !== 'eof') { /* scan comments */ }
    return ranges;
}

function stripSourceMapDirectives(source, ranges = sourceMapDirectives(source)) {
    if (!ranges.length) return source;
    let start = 0;
    const parts = [];
    for (const [from, to] of ranges) {
        parts.push(source.slice(start, from), source.slice(from, to).replace(/[^\r\n]+/g, ' '));
        start = to;
    }
    return parts.join('') + source.slice(start);
}

module.exports = { sourceMapDirectives, stripSourceMapDirectives };
