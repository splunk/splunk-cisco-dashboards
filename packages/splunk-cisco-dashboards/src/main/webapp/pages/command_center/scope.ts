import { applyDcNetworkingScope } from '@/common/lib/dcNetworkingScope';
import { cloudFirewallDetailSearch, identityActivitySearch } from '../secure_operations_glass/search';
import { filters } from './catalog';
import type { Scope } from './route';

export const scopeLabels: Record<keyof Scope, string> = {
    dc_account: 'Account', dc_fabric: 'Fabric', dc_device: 'Device',
    site_tok: 'Site', client_type_tok: 'Client type', filter_type: 'Device type',
    filter_source: 'Management source', user: 'Username or wildcard', issue: 'Issue',
    client: 'Client MAC', verdict: 'Verdict', readinessSite: 'Site',
};

// Validate both manually entered values and deep links. Values originating in
// event fields receive the same checks. No SPL commands or field names are inputs.
export function scopeError(scope: Scope) {
    for (const [key, value] of Object.entries(scope)) {
        if (!value || value === '*') {continue;}
        const choices = filters[key];
        if (choices && !choices.some(choice => choice.value === value)) {
            return 'Choose a value from the available options.';
        }
        if (key === 'user' && !/^[a-zA-Z0-9@._:* -]{1,128}$/.test(value)) {
            return 'Enter a username or wildcard up to 128 characters.';
        }
        if (key.startsWith('dc_') && !/^[a-zA-Z0-9_.:/@ ()[\]-]{1,128}$/.test(value)) {
            return 'Use an exact name or address up to 128 characters.';
        }
        // eslint-disable-next-line no-control-regex -- Reject control bytes in a quoted SPL filter.
        if (key !== 'user' && (value.length > 180 || /[\x00-\x1f\x7f`$|"\\*]/.test(value))) {
            return 'Use a plain name up to 180 characters without quotes, commands or wildcards.';
        }
    }
    return undefined;
}

export type PrepareSearch = (id: string, spl: string, saved: boolean) => string;

// The firewall add-on's positional CSV extraction can put a JSON fragment in
// verdict. Resolve the same field before grouping and before filtering events.
function firewallActions(spl: string) {
    const marker = /\|\s*eval\s+([Aa]ction)\s*=\s*coalesce\(action,\s*verdict,\s*"Unknown"\)/;
    if (!marker.test(spl)) {throw new Error('Unsupported cloud firewall action search');}
    return spl.replace(marker, (_match, field: string) => [
        `| eval ${field}=trim(if(match(_raw, "^[[:space:]]*[{]"),`,
        '    coalesce(spath(_raw,"action"),spath(_raw,"verdict"),spath(_raw,"Action"),spath(_raw,"Verdict"),action,verdict),',
        '    coalesce(action,verdict)))',
        `| eval ${field}=if(match(${field},"^[[:alnum:] _./:+()-]{1,180}$"),${field},"Unknown")`,
    ].join('\n'));
}

export function scopedSearch(scope: Scope = {}, section?: string): PrepareSearch {
    return (id, spl, saved) => {
        const error = scopeError(scope);
        if (error) {throw new Error(error);}
        if (id === 'secure_networking_zta_user_activity_cross_source' && scope.user) {
            return identityActivitySearch(spl, scope.user);
        }
        if (section === 'decisions') {
            if (id === 'secure_networking_sse_cloud_firewall_verdict_split') {
                return firewallActions(spl);
            }
            if (id === 'secure_networking_sse_security_event_detail') {
                return firewallActions(cloudFirewallDetailSearch(spl, scope.verdict || null));
            }
        }
        if (id === 'mod_selected_issue_detail' && !scope.issue) {
            return '';
        }
        if (scope.dc_account || scope.dc_fabric || scope.dc_device) {
            return applyDcNetworkingScope(spl, {
                account: scope.dc_account, fabric: scope.dc_fabric, device: scope.dc_device,
            });
        }
        if (saved) {return spl;}
        let pipeline = spl;
        if (scope.client && id === 'mod_client_activity_7d') {
            const marker = '| bin _time span=1d';
            if (!spl.includes(marker)) {throw new Error('Unexpected client activity query.');}
            pipeline = spl.replace(marker, `| where macAddress="${scope.client}"\n${marker}`);
        }
        if (scope.readinessSite && id === 'score_per_site') {
            pipeline += `\n| where Site="${scope.readinessSite}"`;
        }
        // These tokens appear only inside quoted literals in the eight
        // maintained operational sources. Leave unrelated Searchbase SPL intact.
        return pipeline.replace(/\$(filter_type|filter_source|site_tok|client_type_tok|selected_issue)\$/g,
            (_match, key: keyof Scope | 'selected_issue') => scope[key === 'selected_issue' ? 'issue' : key] || '*');
    };
}

export function thousandEyesUrl(value: string) {
    try {
        const url = new URL(value);
        if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
            (url.hostname === 'thousandeyes.com' || url.hostname.endsWith('.thousandeyes.com'))) {
            return url.href;
        }
    } catch {
        // Plain text is safer than a malformed destination from a search row.
    }
    return undefined;
}
