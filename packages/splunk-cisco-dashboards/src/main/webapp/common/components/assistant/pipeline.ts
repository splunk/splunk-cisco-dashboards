/**
 * Presentation only. Never rebuild dispatched SPL from these fragments.
 * Nested pipelines and quoted pipes (including regex alternatives) belong
 * to their outer command. Fall back to the original text on incomplete edits.
 */
export function stages(spl: string) {
    const parts: string[] = [];
    let quote = '';
    let depth = 0;
    let start = 0;
    for (let index = 0; index < spl.length; index += 1) {
        const char = spl[index];
        if (char === '\\') {
            index += 1;
        } else if (quote) {
            if (spl.startsWith(quote, index)) {
                index += quote.length - 1;
                quote = '';
            }
        } else if (char === '"' || char === "'" || char === '`') {
            quote = spl.startsWith('```', index) ? '```' : char;
            index += quote.length - 1;
        } else if (char === '[') {
            depth += 1;
        } else if (char === ']') {
            depth -= 1;
            if (depth < 0) {return [spl];}
        } else if (char === '|' && !depth) {
            const part = spl.slice(start, index).trim();
            if (part) {parts.push(part);}
            start = index;
        }
    }
    if (quote || depth) {return [spl];}
    const remaining = spl.slice(start).trim();
    if (remaining) {parts.push(remaining);}
    return parts;
}

const keyword = (stage: string) => stage.match(/^\|\s*(\w+)/)?.[1].toLowerCase() ?? 'search';
const fieldName = /^[a-z_][\w.:-]*$/i;

// Report only explicit columns. In particular a timechart BY clause
// describes dynamic series, not a column with the name of the split field.
export function outputFields(parts: string[]) {
    let fields: string[] = [];
    for (const part of parts) {
        const command = keyword(part);
        const body = part.replace(/^\|\s*\w+\s*/, '');
        if (command === 'table' || (command === 'fields' && !body.startsWith('-'))) {
            const names = body.replace(/^\+\s*/, '').split(/[\s,]+/);
            fields = names.every(name => fieldName.test(name)) ? names : [];
        } else if (command === 'stats') {
            const [aggregations, group, extra] = body.split(/\s+by\s+/i);
            if (extra !== undefined) {fields = []; continue;}
            const names = group?.split(/[\s,]+/) ?? [];
            // Count aliases only when the complete aggregate list is recognized.
            const remainder = aggregations.replace(/\b(?:\w+\((?:[^()]|\([^()]*\))*\)|count)\s+as\s+([a-z_][\w.:-]*)/gi,
                (_, name) => {names.push(name); return '';});
            if (/^count$/i.test(remainder.trim())) {names.push('count');}
            fields = (/^[\s,]*$/.test(remainder) || /^count$/i.test(remainder.trim())) &&
                names.every(name => fieldName.test(name)) ? names : [];
        } else if (command === 'eval' && fields.length) {
            const name = body.match(/^([a-z_][\w.:-]*)\s*=/i)?.[1];
            if (name && !fields.includes(name)) {fields.push(name);}
        } else if (command === 'rename' && fields.length) {
            const renamed = new Map<string, string>();
            for (const pair of body.split(',')) {
                const names = /^(\w+)\s+as\s+(?:"([\w %.-]+)"|(\w+))$/i.exec(pair.trim());
                if (!names || !fields.includes(names[1]) || renamed.has(names[1])) {
                    fields = [];
                    break;
                }
                renamed.set(names[1], names[2] ?? names[3]);
            }
            fields = fields.map(name => renamed.get(name) ?? name);
        } else if (!['where', 'search', 'sort', 'head', 'tail', 'dedup'].includes(command)) {
            fields = [];
        }
    }
    return Array.from(new Set(fields));
}

const titles: Record<string, string> = {
    search: 'Select matching events', stats: 'Aggregate the results', eval: 'Calculate a field',
    timechart: 'Group observations by time', where: 'Filter the results', sort: 'Rank the results',
    head: 'Keep the first rows', tail: 'Keep the last rows', fields: 'Select fields', table: 'Arrange columns',
    bin: 'Group values into buckets', dedup: 'Remove duplicates', eventstats: 'Add summary values',
    rename: 'Rename fields', lookup: 'Match lookup records', rex: 'Extract fields', streamstats: 'Calculate running statistics',
};

function sortFields(body: string) {
    const keys = body.replace(/([+-])\s+/g, '$1').split(/[\s,]+/);
    const count = /^\d+$/.test(keys[0]) ? keys.shift() : undefined;
    if (!keys.length || !keys.every(key => fieldName.test(key.replace(/^[+-]/, '')) && !/^(asc|desc)$/i.test(key))) {
        return undefined;
    }
    return { count, keys: keys.map(key => ({ field: key.replace(/^[+-]/, ''), high: key.startsWith('-') })) };
}

function describeSort(body: string) {
    const sort = sortFields(body);
    if (!sort) {return undefined;}
    const { count, keys } = sort;
    const [first, ...others] = keys;
    const order = first.high ? 'highest to lowest' : 'lowest to highest';
    const ties = others.map(item => `${item.field} ${item.high ? 'descending' : 'ascending'}`).join(', then ');
    const label = count && count !== '0' ? `Return the top ${count}` : 'Rank the results';
    const rule = ties ? ` Break ties by ${ties}.` : '';
    return { title: label, text: `Sort by ${first.field} from ${order}.${rule}` };
}

function percentage(body: string) {
    const rate = /^([\w.]+)\s*=\s*100\s*\*\s*([\w.]+)\s*\/\s*([\w.]+)$/.exec(body);
    const product = /^([\w.]+)\s*=\s*([\w.]+)\s*\/\s*([\w.]+)\s*\*\s*100$/.exec(body);
    const match = rate ?? product;
    if (!match) {return undefined;}
    const [, field, numerator, denominator] = match;
    return { title: `Calculate ${field}`, text: `Divide ${numerator} by ${denominator} and multiply by 100 to get a percentage.` };
}

function describeCount(body: string) {
    const match = /^count\s+as\s+(\w+)[,\s]+count\(eval\(([^()]+)\)\)\s+as\s+(\w+)\s+by\s+(\w+)$/i.exec(body);
    if (!match) {return undefined;}
    const [, total, condition, subset, group] = match;
    return { title: `Count by ${group}`, text: `Count matching events as ${total}. Count only those where ${condition} as ${subset}.` };
}

export function describeStage(part: string) {
    const command = keyword(part);
    const body = part.replace(/^\|\s*\w+\s*/, '');
    const title = Object.prototype.hasOwnProperty.call(titles, command) ? titles[command] : command;
    if (command === 'sort') {return describeSort(body) ?? { title, text: part };}
    if (command === 'stats') {
        const group = body.match(/\s+by\s+([\w.,\s]+)$/i)?.[1];
        return describeCount(body) ?? { title: group ? `Group by ${group.trim()}` : title,
            text: group ? body.slice(0, -group.length).replace(/\s+by\s+$/i, '') : body };
    }
    if (command === 'where') {
        const threshold = /^([\w.]+)\s*>=\s*(\d+)$/.exec(body);
        if (threshold) {return { title: 'Apply the minimum', text: `Keep only rows with at least ${threshold[2]} ${threshold[1]}.` };}
        return { title, text: `Keep rows where ${body}.` };
    }
    if (command === 'eval') {
        const round = /^([\w.]+)\s*=\s*round\(\s*\1\s*,\s*(\d+)\s*\)$/.exec(body);
        if (round) {return { title: `Round ${round[1]}`, text: `Round ${round[1]} to ${round[2]} decimal places.` };}
        return percentage(body) ?? { title, text: body };
    }
    if (command === 'table') {return { title, text: `Show ${body}.` };}
    if (command === 'search') {
        const source = body.match(/(?:^|\s)sourcetype\s*=\s*"?([\w.:-]+)"?(?:\s|$)/i)?.[1];
        return { title: source ? `Select ${source} events` : title, text: body };
    }
    return { title, text: part };
}

// A display rounding operation after a sort belongs with that ranking.
// Keep every condition in the explanation, including filters between stages.
export function explanationSteps(parts: string[]) {
    const steps: ReturnType<typeof describeStage>[] = [];
    parts.forEach((part, index) => {
        const step = describeStage(part);
        if (index && keyword(parts[index - 1]) === 'sort' && keyword(part) === 'eval' && step.title.startsWith('Round ')) {
            steps[steps.length - 1].text += ` ${step.text}`;
        } else {
            steps.push(step);
        }
    });
    return steps;
}

export function changesBetween(before: string, after: string) {
    const left = stages(before);
    const right = stages(after);
    let start = 0;
    let end = 0;
    const common = Math.min(left.length, right.length);
    while (start < common && left[start] === right[start]) {start += 1;}
    while (end < common - start && left[left.length - end - 1] === right[right.length - end - 1]) {end += 1;}
    return { before: left.slice(start, left.length - end), after: right.slice(start, right.length - end) };
}
