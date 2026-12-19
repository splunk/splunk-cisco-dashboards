import type { AppColorScheme } from './userTheme';

// These links open Splunk's own XML shell, which chooses its navigation
// colors before app scripts run. Dashboard Manager owns its own React shell.
const xmlView = /\/app\/splunk-cisco-dashboards\/(?:setup|user_guide|netops_health_monitoring|secops_overview|workplace_m365_activity_monitoring|studio_expandable_search_example|expandable_search_example|secure_networking_pillars|searchbase_canvas|network_diagram|sn_topology_canvas)\/?$/;

export function navigationHref(href: string, origin: string, scheme: AppColorScheme) {
    const url = new URL(href, origin);
    if (url.origin !== origin || !xmlView.test(url.pathname) || url.searchParams.get('theme') === scheme) {
        return href;
    }
    url.searchParams.set('theme', scheme);
    return url.href;
}

// The platform renders menu flyouts lazily. Keep native anchors, keyboard
// activation and opening in another tab, without replacing the menu.
export function themeDashboardLinks(scheme: AppColorScheme) {
    const prepare = ({ target }: Event) => {
        const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
        if (link?.href) {
            const href = navigationHref(link.href, window.location.origin, scheme);
            if (href !== link.href) {
                link.href = href;
            }
        }
    };
    document.addEventListener('pointerdown', prepare, true);
    document.addEventListener('focusin', prepare, true);
    document.addEventListener('click', prepare, true);
}
