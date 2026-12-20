import type { Center, CenterPanel, CenterSection, CenterTab } from './catalog';
import type { SplunkSearchTimeRange } from '@/common/lib/splunkSearchUrl';

export interface CenterRoute {
    tab: CenterTab;
    section: CenterSection;
    panel?: CenterPanel;
    detail?: string;
    range: SplunkSearchTimeRange;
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
    return { tab, section, panel, detail, range };
}

export function routeUrl(current: string, { tab, section, panel, detail, range }: CenterRoute) {
    const url = new URL(current);
    const params = url.searchParams;
    params.set('tab', tab.id);
    params.set('earliest', range.earliest);
    params.set('latest', range.latest);
    params.delete('section');
    params.delete('panel');
    params.delete('detail');
    if (tab.sections.length > 1) {params.set('section', section.id);}
    if (panel) {params.set('panel', panel.id);}
    if (detail) {params.set('detail', detail);}
    return url;
}

export function studioLink({ tab, section, range }: CenterRoute) {
    const params = new URLSearchParams({
        cc_view: tab.id,
        'form.time_tok.earliest': range.earliest,
        'form.time_tok.latest': range.latest || 'now',
    });
    if (tab.sections.length > 1) {params.set('tab', `layout_${section.id}`);}
    return `dashboard_manager?${params.toString()}#/${tab.id}`;
}
