import { getDefaultFetchInit } from '@splunk/splunk-utils/fetch';
import { INSIGHTS_APP_ID } from './constants';
import { isAllowedDashboardBackgroundUpload } from './imageSource';
import { escapeCdata } from './xmlCdata';

const jsonParams = new URLSearchParams({ output_mode: 'json' });
const jsonCountParams = new URLSearchParams({ output_mode: 'json', count: '0' });

const requestJson = async (url, init = {}) => {
    const response = await fetch(url, {
        ...getDefaultFetchInit(),
        ...init,
        headers: {
            ...(getDefaultFetchInit().headers || {}),
            ...(init.headers || {}),
        },
    });
    const responseText = await response.text();
    let data;

    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        data = {
            messages: [
                {
                    type: 'ERROR',
                    text: responseText || `Request failed with status ${response.status}.`,
                },
            ],
        };
    }

    return {
        ...(data && typeof data === 'object' && !Array.isArray(data) ? data : { data }),
        status: response.status,
    };
};

const getBootstrapSplunkUsername = () => {
    if (typeof window === 'undefined') {
        return '';
    }

    const bootstrap = window.$C || {};
    const rawUsername =
        bootstrap.USERNAME ||
        bootstrap.username ||
        bootstrap.USER?.username ||
        bootstrap.USER?.name ||
        bootstrap.user?.username ||
        bootstrap.user?.name ||
        '';

    return typeof rawUsername === 'string' ? rawUsername.trim() : '';
};

let currentSplunkUsernamePromise;

export const getCurrentSplunkUsername = async () => {
    const bootstrapUsername = getBootstrapSplunkUsername();
    if (bootstrapUsername) {
        return bootstrapUsername;
    }
    if (typeof window === 'undefined') {
        return '';
    }

    if (!currentSplunkUsernamePromise) {
        currentSplunkUsernamePromise = requestJson(
            '/en-US/splunkd/__raw/services/authentication/current-context?output_mode=json',
            { method: 'GET' },
        ).then((response) => {
            if (response.status < 200 || response.status > 299) {
                return '';
            }

            const content = response.entry?.[0]?.content || {};
            const rawUsername = content.username || content.user || content.name || '';
            return typeof rawUsername === 'string' ? rawUsername.trim() : '';
        });
    }

    return currentSplunkUsernamePromise;
};

const resolveDashboardOwner = async (owner, fallback = '') => {
    const explicitOwner = typeof owner === 'string' ? owner.trim() : '';
    if (explicitOwner) {
        return explicitOwner;
    }

    return (await getCurrentSplunkUsername()) || fallback;
};

const dashboardUrl = (owner, dashboardId = '', app = INSIGHTS_APP_ID) =>
    `/en-US/splunkd/__raw/servicesNS/${encodeURIComponent(owner)}/${encodeURIComponent(
        app,
    )}/data/ui/views${dashboardId ? `/${encodeURIComponent(dashboardId)}` : ''}`;

export const normalizeDashboardTheme = (theme, fallback) => {
    if (theme === 'dark' || theme === 'light') {
        return theme;
    }

    return fallback === 'dark' || fallback === 'light' ? fallback : undefined;
};

export async function getDashboards(owner) {
    const namespaceOwner = await resolveDashboardOwner(owner, 'nobody');
    return requestJson(`${dashboardUrl(namespaceOwner)}?${jsonCountParams.toString()}`, {
        method: 'GET',
    });
}

export async function getDashboard(dashboardID, owner) {
    const namespaceOwner = await resolveDashboardOwner(owner, 'nobody');
    return requestJson(`${dashboardUrl(namespaceOwner, dashboardID)}?${jsonParams.toString()}`, {
        method: 'GET',
    });
}

export const dashboardPermissionEnabled = (value) =>
    value === true || value === 1 || value === '1';

// Splunk evaluates role membership for each object. A shared dashboard can
// be writable by a non-owner, and permission to remove it is independent.
export function getDashboardActions(acl, username) {
    const accessible = acl?.app === INSIGHTS_APP_ID && Boolean(acl.owner) &&
        (['app', 'global'].includes(acl.sharing) ||
            (acl.sharing === 'user' && acl.owner !== 'nobody' && acl.owner === username));
    return {
        canEdit: accessible && dashboardPermissionEnabled(acl.can_write),
        canDelete: accessible && dashboardPermissionEnabled(acl.removable),
    };
}

const libraryUrl = `/en-US/splunkd/__raw/servicesNS/nobody/${INSIGHTS_APP_ID}/configs/conf-dashboard_library`;

export async function readDashboardLibrary() {
    const result = await requestJson(`${libraryUrl}?${jsonCountParams}`, { method: 'GET' });
    const entries = result.entry?.filter((row) => row.acl?.app === INSIGHTS_APP_ID && row.acl.sharing !== 'user');
    const library = entries?.find((row) => row.name === 'library');
    if (result.status !== 200 || !library) {
        throw new Error('Dashboard library visibility is unavailable.');
    }
    const settings = new Map();
    entries.forEach(({ name, content }) => {
        if (name.startsWith('view.')) {
            settings.set(name.slice(5), /^(true|1|yes)$/i.test(String(content.hidden)));
        }
    });
    return { canManage: dashboardPermissionEnabled(library.acl.can_write), settings };
}

export async function setLibraryHidden(dashboard, library, hidden) {
    const { title, acl } = dashboard;
    if (!library?.canManage || acl?.app !== INSIGHTS_APP_ID ||
        !['app', 'global'].includes(acl.sharing) || !/^[a-zA-Z0-9_-]+$/.test(title)) {
        throw new Error('Only shared dashboards in this app can be hidden.');
    }
    const name = `view.${title}`;
    const exists = library.settings.has(title);
    const body = new URLSearchParams({ hidden: hidden ? '1' : '0' });
    if (!exists) {
        body.set('name', name);
    }
    const response = await requestJson(`${libraryUrl}${exists ? `/${name}` : ''}?${jsonParams}`, {
        method: 'POST', body: body.toString(),
    });
    if (response.status < 200 || response.status >= 300) {
        throw new Error('Could not save dashboard visibility.');
    }
    const updated = await readDashboardLibrary();
    if (updated.settings.get(title) !== hidden) {
        throw new Error('Could not confirm dashboard visibility.');
    }
    return updated;
}

export const canSetDashboardSharing = (acl, sharing) =>
    ['user', 'app'].includes(sharing) &&
    dashboardPermissionEnabled(acl?.can_change_perms) &&
    dashboardPermissionEnabled(acl?.[`can_share_${sharing}`]);

export async function getDashboardPermissions(dashboardID, owner, app = INSIGHTS_APP_ID) {
    const namespaceOwner = await resolveDashboardOwner(owner, 'nobody');
    return requestJson(`${dashboardUrl(namespaceOwner, dashboardID, app)}?${jsonParams}`, {
        method: 'GET',
    });
}

// Check the exact target again before writing. A private view can disappear or
// be promoted while the editor is open, exposing an unrelated shared view.
export async function verifyDashboardWrite(id, app, owner, sharing) {
    const deny = (status, text) => ({ error: { status, messages: [{ type: 'ERROR', text }] } });
    const changed = () => deny(409, 'Dashboard ownership or sharing changed. Reload Dashboard Manager before saving.');
    if (!id || !owner || app !== INSIGHTS_APP_ID || !['user', 'app', 'global'].includes(sharing)) {
        return changed();
    }
    if (sharing === 'user' && (owner === 'nobody' || owner !== await getCurrentSplunkUsername())) {
        return deny(403, 'Only the owner can save a private dashboard.');
    }
    const namespaceOwner = sharing === 'user' ? owner : 'nobody';
    const response = await getDashboardPermissions(id, namespaceOwner, app);
    const entry = response.entry?.[0];
    const acl = entry?.acl;
    if (response.status !== 200) {
        return deny(response.status || 503, 'Could not verify dashboard access. Reload Dashboard Manager before saving.');
    }
    if (entry?.name !== id || acl?.app !== app ||
        acl.owner !== owner || acl.sharing !== sharing) {
        return changed();
    }
    if (!dashboardPermissionEnabled(acl.can_write)) {
        return deny(403, 'You do not have permission to edit this dashboard.');
    }
    return { namespaceOwner };
}

const permissionFingerprint = (acl) => JSON.stringify({
    owner: acl?.owner,
    app: acl?.app,
    sharing: acl?.sharing,
    read: [...(acl?.perms?.read || [])].sort(),
    write: [...(acl?.perms?.write || [])].sort(),
});

export async function updateDashboardPermissions(dashboardID, owner, app, sharing, expectedAcl) {
    const failure = (status, text) => ({ status, messages: [{ type: 'ERROR', text }] });
    if (!['user', 'app'].includes(sharing)) {
        return failure(400, 'Choose Private or Shared in App.');
    }
    const current = await getDashboardPermissions(dashboardID, owner, app);
    if (current.status < 200 || current.status > 299) {
        return current;
    }
    const acl = current.entry?.[0]?.acl;
    if (!acl?.owner || !acl?.sharing || !expectedAcl) {
        return failure(502, 'Unable to read dashboard permissions. Close this dialog and try again.');
    }
    if (permissionFingerprint(acl) !== permissionFingerprint(expectedAcl)) {
        return failure(409, 'Dashboard permissions changed while this dialog was open. Close it and reopen Permissions to review the latest settings.');
    }
    if (acl.sharing === sharing) {
        return current;
    }
    if (!['user', 'app'].includes(acl.sharing) || !canSetDashboardSharing(acl, sharing)) {
        return failure(403, 'Splunk does not allow you to make this visibility change. Ask the dashboard owner or a Splunk administrator.');
    }
    const body = new URLSearchParams({ owner: acl.owner, sharing });
    // Promotion explicitly grants read access to app users. Omitted write grants
    // stay unchanged; moving back to private does not replace role permissions.
    if (sharing === 'app') {
        body.set('perms.read', '*');
    }
    return requestJson(`${dashboardUrl(acl.owner, dashboardID, app)}/acl?${jsonParams}`, {
        method: 'POST',
        body: body.toString(),
    });
}

const escapeXml = (value = '') =>
    String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

export async function addDash(
    dashName,
    jsonDefinition,
    dashLabel = undefined,
    dashDescription = '',
    dashTag = '',
    dashTheme = 'light',
    owner = undefined,
    sharing = 'user',
    updateExisting = false,
) {
    const target = updateExisting
        ? await verifyDashboardWrite(dashName, INSIGHTS_APP_ID, owner, sharing)
        : { namespaceOwner: await resolveDashboardOwner(owner) };
    if (target.error) {
        return target.error;
    }
    const { namespaceOwner } = target;
    if (!namespaceOwner) {
        return {
            status: 401,
            messages: [
                {
                    type: 'ERROR',
                    text: 'Dashboard Manager could not identify the signed-in Splunk user.',
                },
            ],
        };
    }

    if (!updateExisting) {
        // The user namespace also exposes shared views. Check before creating a
        // private shadow that cannot later be promoted to the same app-level ID.
        const lookupParams = new URLSearchParams({
            output_mode: 'json',
            count: '0',
            search: `name=${JSON.stringify(dashName)}`,
            f: 'name',
        });
        const existing = await requestJson(`${dashboardUrl(namespaceOwner)}?${lookupParams}`, {
            method: 'GET',
        });
        if (existing.status < 200 || existing.status > 299) {
            return existing;
        }
        if (!Array.isArray(existing.entry)) {
            return { status: 502, messages: [{ type: 'ERROR', text: 'Unable to check existing dashboards. Try again after reloading Dashboard Manager.' }] };
        }
        if (existing.entry.length > 0) {
            return { status: 409, messages: [{ type: 'ERROR', text: 'A dashboard with this ID already exists. Choose a different title, or open the existing dashboard to edit it.' }] };
        }
    }

    const dashboardTheme = normalizeDashboardTheme(dashTheme, 'light');
    const definition = `<dashboard version="2" theme="${dashboardTheme}" isVisible="false">
   <label>${escapeXml(dashLabel || dashName)}</label>
   <description>${escapeXml(dashDescription)}</description>
   <definition><![CDATA[${escapeCdata(jsonDefinition)}]]></definition>
   <tag>${escapeXml(dashTag)}</tag>
   <meta type="hiddenElements"><![CDATA[
        {
        "hideEdit": true,
        "hideOpenInSearch": false,
        "hideExport": false
        }
   ]]></meta>
</dashboard>`;

    const createBody = new URLSearchParams({
        name: dashName,
        'eai:data': definition,
    });

    const savedResponse = await requestJson(`${dashboardUrl(namespaceOwner, updateExisting ? dashName : '')}?${jsonParams.toString()}`, {
        method: 'POST',
        body: updateExisting
            ? new URLSearchParams({ 'eai:data': definition }).toString()
            : createBody.toString(),
    });

    // Metadata edits must preserve the existing owner and role permissions.
    if (savedResponse.status < 200 || savedResponse.status > 299 || sharing !== 'app' || updateExisting) {
        return savedResponse;
    }

    let aclResponse;
    try {
        aclResponse = await requestJson(`${dashboardUrl(namespaceOwner, dashName)}/acl?${jsonParams.toString()}`, {
            method: 'POST',
            body: new URLSearchParams({
                owner: namespaceOwner,
                sharing: 'app',
                'perms.read': '*',
            }).toString(),
        });
    } catch {
        aclResponse = { status: 503, messages: [{ type: 'ERROR', text: 'The sharing request could not be confirmed.' }] };
    }

    return aclResponse.status >= 200 && aclResponse.status <= 299
        ? savedResponse
        : { ...aclResponse, dashboardSaved: true, dashboardId: dashName };
}

export async function syncDashboardManagerNavigation(dashboards = []) {
    // Dashboard Manager used to POST a complete nav XML payload to data/ui/nav/default
    // so the "My Views" menu stayed current. Splunk persists that as local/default.xml,
    // which shadows the app's packaged nav and makes future nav changes look "localized".
    // Keep the public helper as a successful no-op so existing dashboard flows stay intact.
    return { status: 204, entry: [], dashboards };
}

export async function updateDashMetadata(
    dashName,
    dashboardDefinition,
    dashLabel,
    dashDescription = '',
    dashTag = '',
    dashTheme = 'light',
    owner = undefined,
    sharing = 'user',
) {
    const updatedDefinition = {
        ...dashboardDefinition,
        title: dashLabel,
        description: dashDescription,
        tag: dashTag,
    };

    return addDash(
        dashName,
        JSON.stringify(updatedDefinition),
        dashLabel,
        dashDescription,
        dashTag,
        dashTheme,
        owner,
        sharing,
        true,
    );
}

const normalizeDeleteTarget = (target) => {
    if (!target) {
        return undefined;
    }
    if (/^https?:\/\//i.test(target)) {
        const url = new URL(target);
        return `${url.pathname}${url.search}`;
    }
    if (target.startsWith('/en-US/splunkd/__raw')) {
        return target.includes('?') ? target : `${target}?${jsonParams.toString()}`;
    }
    if (target.startsWith('/services') || target.startsWith('/servicesNS')) {
        const rawTarget = `/en-US/splunkd/__raw${target}`;
        return rawTarget.includes('?') ? rawTarget : `${rawTarget}?${jsonParams.toString()}`;
    }
    return target;
};

export async function deleteDashboard(
    dashName,
    app = INSIGHTS_APP_ID,
    owner = 'nobody',
    sharing = 'app',
    deleteLink = undefined,
) {
    const targets = [];
    const normalizedDeleteLink = normalizeDeleteTarget(deleteLink);
    if (normalizedDeleteLink) {targets.push(normalizedDeleteLink);}

    const namespaceOwners =
        sharing === 'user' ? [owner] : Array.from(new Set([owner, 'nobody'].filter(Boolean)));
    namespaceOwners.forEach((namespaceOwner) => {
        targets.push(
            `/en-US/splunkd/__raw/servicesNS/${encodeURIComponent(
                namespaceOwner,
            )}/${encodeURIComponent(app)}/data/ui/views/${encodeURIComponent(
                dashName,
            )}?${jsonParams.toString()}`,
        );
    });
    targets.push(
        `/en-US/splunkd/__raw/servicesNS/-/${encodeURIComponent(
            app,
        )}/data/ui/views/${encodeURIComponent(dashName)}?${jsonParams.toString()}`,
    );

    let lastResponse;
    for (const target of Array.from(new Set(targets))) {
        // eslint-disable-next-line no-await-in-loop -- Try the next ownership namespace only when removal in the current namespace fails.
        const data = await requestJson(target, { method: 'DELETE' });
        if (data.status !== 404) {
            return data;
        }
        lastResponse = data;
    }

    return lastResponse;
}

export async function getServerInfo() {
    return requestJson(
        `/en-US/splunkd/__raw/services/server/info?${jsonCountParams.toString()}`,
        {
            method: 'GET',
        },
    );
}

export async function getBackgrounds() {
    return requestJson(
        `/en-US/splunkd/__raw/servicesNS/nobody/${encodeURIComponent(
            INSIGHTS_APP_ID,
        )}/configs/conf-templates?${jsonParams.toString()}`,
        {
            method: 'GET',
        },
    ).catch(() => ({ status: 404, entry: [] }));
}

export async function addBackgrounds(image) {
    if (!isAllowedDashboardBackgroundUpload(image)) {
        return {
            status: 400,
            messages: [
                {
                    type: 'ERROR',
                    text: 'Background uploads must be bounded PNG, JPEG, GIF, or WebP images.',
                },
            ],
        };
    }
    const name = `background://bg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const body = new URLSearchParams({
        name,
        data: image,
    });

    return requestJson(
        `/en-US/splunkd/__raw/servicesNS/nobody/${encodeURIComponent(
            INSIGHTS_APP_ID,
        )}/scd_dashboard_backgrounds?${jsonParams.toString()}`,
        {
            method: 'POST',
            body: body.toString(),
        },
    );
}

export async function isAppInstalled(appId) {
    const data = await requestJson(
        `/en-US/splunkd/__raw/services/apps/local/${encodeURIComponent(
            appId,
        )}?${jsonParams.toString()}`,
        { method: 'GET' },
    ).catch(() => ({ status: 404 }));
    return data.status >= 200 && data.status < 300 ? data.entry?.[0] || true : false;
}

export function isVersionLower(current, target) {
    const currentParts = String(current || '').split('.').map(Number);
    const targetParts = String(target || '').split('.').map(Number);
    const length = Math.max(currentParts.length, targetParts.length);

    for (let i = 0; i < length; i += 1) {
        const c = currentParts[i] || 0;
        const t = targetParts[i] || 0;
        if (c < t) {
            return true;
        }
        if (c > t) {
            return false;
        }
    }

    return false;
}
