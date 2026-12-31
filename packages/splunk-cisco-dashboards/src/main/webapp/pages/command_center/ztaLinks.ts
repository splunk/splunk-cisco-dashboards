import type { Center } from './catalog';
import type { CenterRow } from './search';

export function linkedChoices(center: Center) {
    return Array.from(new Set(center.tabs.flatMap(tab => tab.sections.flatMap(section =>
        section.panels.flatMap(panel => panel.drilldownIds)))));
}

// Only this center’s packaged diagnostic IDs are eligible. Never accept saved SPL.
export function resolveLinks(saved: string | null, defaults: string[], allowed: string[]) {
    if (!saved) {return defaults;}
    try {
        const ids: unknown = JSON.parse(saved);
        if (Array.isArray(ids) && ids.every(id => typeof id === 'string' && allowed.includes(id))) {
            return Array.from(new Set<string>(ids));
        }
    } catch { /* Fall back to the packaged order. */ }
    return defaults;
}

export function resultsCsv(rows: CenterRow[]) {
    const columns = Array.from(new Set(rows.flatMap(row => Object.keys(row))));
    const cell = (value: unknown) => {
        const text = String(value ?? '');
        const safe = typeof value !== 'number' && /^[\s\u0000]*[=+@-]/.test(text) ? "'" + text : text;
        return '"' + safe.replace(/"/g, '""') + '"';
    };
    return [columns.map(cell).join(','), ...rows.map(row => columns.map(col => cell(row[col])).join(','))].join('\r\n');
}
