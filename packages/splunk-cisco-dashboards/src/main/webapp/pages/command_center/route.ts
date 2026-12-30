import type { Center, CenterPanel, CenterSection, CenterTab } from './catalog';
import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';

export type Scope = Partial<Record<'dc_account' | 'dc_fabric' | 'dc_device' | 'filter_type' | 'filter_source' |
    'site_tok' | 'client_type_tok' | 'user' | 'issue' | 'client' | 'verdict' | 'readinessSite', string>>;

export interface CenterRoute {
    scope?: Scope;
    tab: CenterTab;
    section: CenterSection;
    panel?: CenterPanel;
    detail?: string;
    perspective?: string;
    range: SplunkSearchTimeRange;
}

// Include only filters for the visible workflow. Never forward a filter to
// another tab or convert a caller-selected field name into a query.
export function scopeKeys(tab: CenterTab, section: CenterSection): (keyof Scope)[] {
    if (tab.id === 'dc_networking_operations') {return ['dc_account', 'dc_fabric', 'dc_device'];}
    if (tab.id === 'inventory') {return ['filter_type', 'filter_source'];}
    if (tab.id === 'score') {return ['readinessSite'];}
    if (section.id === 'decisions') {return ['verdict'];}
    if (section.id === 'identity') {return ['user'];}
    if (tab.id === 'campus_wireless') {
        if (section.id === 'devices') {return ['issue'];}
        if (section.id === 'clients') {return ['site_tok', 'client_type_tok', 'client'];}
        if (section.panels.some(item => item.spl?.includes('$site_tok$'))) {return ['site_tok'];}
    }
    return [];
}

const defaultRange = { earliest: '-24h@h', latest: 'now' };

// Resolve IDs against the selected tab, never dispatch an arbitrary stanza from the URL.
export function readRoute(center: Center, query: string): CenterRoute {
    const params = new URLSearchParams(query);
    const tab = center.tabs.find(item => item.id === params.get('tab')) ?? center.tabs[0];
    const section = tab.sections.find(item => item.id === params.get('section')) ?? tab.sections[0];
    const panel = section.panels.find(item => item.id === params.get('panel'));
    const detail = (panel?.drilldownIds ?? section.relatedIds)?.find(id => id === params.get('detail'));
    const earliest = params.get('earliest');
    const latest = params.get('latest');
    const safe = /^[a-z0-9@._:+\-*/ ]{1,128}$/i;
    const range = earliest && safe.test(earliest) && latest !== null && (!latest || safe.test(latest))
        ? { earliest, latest } : defaultRange;
    const route: CenterRoute = { tab, section, panel, detail, range };
    for (const key of scopeKeys(tab, section)) {
        const value = params.get(key);
        if (value && value !== '*') {route.scope = { ...route.scope, [key]: value };}
    }
    const lens = params.get('perspective');
    if (center.id === 'zta' && panel && lens && /^[A-Za-z ]{1,24}$/.test(lens)) {route.perspective = lens;}
    return route;
}

export function routeUrl(current: string, { tab, section, panel, detail, range, scope, perspective }: CenterRoute) {
    const url = new URL(current);
    const params = url.searchParams;
    const theme = params.get('theme');
    url.search = '';
    if (theme) {params.set('theme', theme);}
    for (const key of scopeKeys(tab, section)) {
        const value = scope?.[key];
        if (value && value !== '*') {params.set(key, value);}
    }
    params.set('tab', tab.id);
    params.set('earliest', range.earliest);
    params.set('latest', range.latest);
    params.delete('section');
    params.delete('panel');
    params.delete('detail');
    if (tab.sections.length > 1) {params.set('section', section.id);}
    if (panel) {params.set('panel', panel.id);}
    if (detail) {params.set('detail', detail);}
    if (panel && perspective) {params.set('perspective', perspective);}
    return url;
}
