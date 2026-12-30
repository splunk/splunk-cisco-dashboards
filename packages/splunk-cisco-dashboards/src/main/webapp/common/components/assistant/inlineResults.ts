import { canValidateDraft } from '@/common/services/askAiToolkit';

export type ResultRow = Record<string, string>;
export const rowLimit = 100;

// Require a literal pipeline even inside quoted expressions. Only a leading
// index filter may expand, and validateDraft resolves it before dispatch.
export function inlineEligible(spl: string) {
    const literal = spl.trim().replace(/^((?:search\s+)?)`index_[a-z][a-z0-9_]*`(?=\s|\||$)/i, '$1index=placeholder');
    return Boolean(literal && literal.length <= 9000 && !/[`[\]$]|\b(?:earliest|latest|_index_earliest|_index_latest)\s*=/i.test(literal)
        && canValidateDraft(spl) && literal.split('|').slice(1).every(stage =>
            /^\s*(?:search|tstats|stats|timechart|chart|where|eval|fields|table|rename|sort|head|tail|dedup|bin|fillnull|eventstats|streamstats|rex|regex|spath|mvexpand|top|rare|rangemap|reverse|convert|addtotals|xyseries)(?:\s|$)/i.test(stage)));
}

export function preview(results: object[]) {
    const fields = [...new Set(results.slice(0, rowLimit).flatMap(row => Object.keys(row)))];
    const columns = fields.slice(0, 20);
    let clipped = fields.length > columns.length || results.length > rowLimit;
    const rows: ResultRow[] = results.slice(0, rowLimit).map(row => Object.fromEntries(columns.map(field => {
        const value = String((row as Record<string, unknown>)[field] ?? '');
        if (value.length > 512) {clipped = true;}
        return [field, value.slice(0, 512)];
    })));
    const summary = columns.flatMap(field => {
        if (!/^(?:count|total|sum|avg|average|min|max|rate|percent|failures|successes|events|attempts|bytes)(?:\b|_)/i.test(field)) {return [];}
        const values = rows.map(row => row[field]).filter(v => v.trim() && Number.isFinite(Number(v))).map(Number);
        return values.length ? [{ field, observations: values.length, min: Math.min(...values), max: Math.max(...values),
            mean: Number((values.reduce((a, b) => a + b, 0) / values.length).toPrecision(6)) }] : [];
    });
    return { rows, columns, clipped, summary };
}

// Standalone models can return a JSON envelope even for a plain-text answer.
// Accept narrative text only, never draft actions from a result explanation.
export function resultExplanation(reply: string) {
    const text = reply.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    if (!text) {throw new Error('Empty result explanation');}
    if (!text.startsWith('{')) {return text;}
    const body = JSON.parse(text);
    const explanation = body.explanation ?? body.response ?? body.answer;
    if (typeof explanation !== 'string' || !explanation.trim()) {throw new Error('Missing result explanation');}
    return explanation.trim();
}
