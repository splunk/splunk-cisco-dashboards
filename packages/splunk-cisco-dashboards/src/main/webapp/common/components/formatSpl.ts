// Display only. Never use formatted text for dispatch, editing or clipboard actions.
export function formatSpl(spl: string): string {
    const lines: string[] = [];
    let line = '';
    let depth = 0;
    let indent = 0;
    let parentheses = 0;
    let caseDepth = 0;
    let continuation = false;
    let timechart = false;
    const flush = () => {
        if (line.trim()) {lines.push('    '.repeat(Math.min(indent, 12)) + line.trim());}
        line = '';
        indent = depth;
    };
    for (let i = 0; i < spl.length; i += 1) {
        const ch = spl[i];
        if (ch === '\\') {
            line += spl.slice(i, i + 2);
            i += 1;
        } else if (ch === '"' || ch === "'" || ch === '`') {
            const delimiter = spl.startsWith('```', i) ? '```' : ch;
            const start = i;
            i += delimiter.length;
            while (i < spl.length && !spl.startsWith(delimiter, i)) {
                i += spl[i] === '\\' ? 2 : 1;
            }
            if (i >= spl.length) {return spl;}
            i += delimiter.length - 1;
            line += spl.slice(start, i + 1);
        } else if (ch === '|') {
            flush();
            continuation = false;
            timechart = /^\|\s*timechart\b/i.test(spl.slice(i, i + 24));
            line = '|';
        } else if (ch === '[') {
            line += ch;
            depth += 1;
            flush();
        } else if (ch === ']') {
            if (!depth) {return spl;}
            depth -= 1;
            flush();
            line = ']';
        } else if (ch === '(') {
            parentheses += 1;
            const isCase = !caseDepth && /\bcase\s*$/i.test(line);
            line += ch;
            if (isCase) {
                caseDepth = parentheses;
                continuation = false;
                depth += 1;
                flush();
            }
        } else if (ch === ')') {
            if (!parentheses) {return spl;}
            if (parentheses === caseDepth) {
                depth -= 1;
                flush();
                caseDepth = 0;
            }
            parentheses -= 1;
            line += ch;
        } else if (ch === ',' && caseDepth && parentheses === caseDepth) {
            line += ch;
            if (continuation) {flush();}
            continuation = !continuation;
        } else if (ch === ',' && !parentheses && line.length > 55) {
            line += ch;
            flush();
            indent = depth + 1;
        } else if (ch === '\n') {
            flush();
        } else if (/\s/.test(ch)) {
            if (line && !line.endsWith(' ')) {line += ' ';}
        } else {
            if (timechart && !parentheses && (!line || line.endsWith(' ')) && /^count\(/i.test(spl.slice(i, i + 6))) {
                flush();
                indent = depth + 1;
            }
            line += ch;
        }
    }
    if (depth || parentheses) {return spl;}
    flush();
    return lines.join('\n');
}
