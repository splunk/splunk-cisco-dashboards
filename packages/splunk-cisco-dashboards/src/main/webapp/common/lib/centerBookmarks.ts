// A compact build-time allowlist, shared by old Splunk Web bookmarks and the
// Manager hash router. Keep search text and arbitrary URL parameters out.
declare const PACKAGED_CENTER_BOOKMARKS: Record<string, Record<string, [string, string, string?]>>;

export function centerBookmark(view: string, query: string) {
    const routes = PACKAGED_CENTER_BOOKMARKS;
    if (!Object.prototype.hasOwnProperty.call(routes, view)) {return undefined;}
    const source = new URLSearchParams(query);
    const layout = (source.get('tab') || '').replace(/^layout_/, '');
    const options = routes[view];
    const [center, tab, selected] = Object.prototype.hasOwnProperty.call(options, layout)
        ? options[layout] : options.default;
    const section = selected || (view === 'sn_data_center_operations' ? layout : '');
    const params = new URLSearchParams({ tab });
    if (section) {params.set('section', section);}
    for (const name of ['earliest', 'latest']) {
        const value = source.get(`form.time_tok.${name}`) ?? source.get(`form.global_time.${name}`) ?? source.get(name);
        if (value !== null) {params.set(name, value);}
    }
    for (const key of ['dc_account', 'dc_fabric', 'dc_device', 'site_tok', 'client_type_tok', 'filter_type', 'filter_source']) {
        const value = source.get(`form.${key}`);
        if (value) {params.set(key, value);}
    }
    return `command_center_${center}?${params.toString()}`;
}
