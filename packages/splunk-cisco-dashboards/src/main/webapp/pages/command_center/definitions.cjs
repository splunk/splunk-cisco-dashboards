// Build-time only. Keep the original dashboard definitions as the source of truth
// for queries, field selections and drilldowns. No browser-supplied definition,
// external URL, artwork or executable Studio expression is sent to the client.
const fs = require('node:fs');
const path = require('node:path');

const { addOperations, sources } = require('./operations.cjs');

const pillars = {
    zta: {
        title: 'Zero Trust Access',
        tabs: {
            sn_zta_posture: 'Overview',
            sn_zta_authentication_policy_enforcement: 'Authentication',
            sn_zta_policy_management: 'Policy',
            sn_zta_user_activity_monitoring: 'User Activity',
            sn_zta_detection_response: 'Detection & Response',
            sn_zta_ravpn_sessions_and_posture: 'Remote Access VPN',
        },
    },
    infrastructure: {
        title: 'Secure Infrastructure',
        tabs: {
            sn_secure_infrastructure_posture: 'Overview',
            sn_secure_infrastructure_status: 'Infrastructure Health',
            sn_data_center_operations: 'Secure Data Center',
            dc_networking_operations: 'DC Networking',
            sn_hmf_sdwan_network_health: 'SD-WAN',
            sn_network_service_investigations: 'Service Investigations',
        },
    },
    segmentation: {
        title: 'Scalable Network Segmentation',
        tabs: {
            sn_segmentation_readiness: 'Overview',
            sn_segmentation_operations: 'Segmentation Operations',
        },
    },
    firewall: {
        title: 'Hybrid Mesh Firewalling',
        tabs: {
            sn_hmf_enforcement: 'Overview',
            sn_hmf_threat_detection_enforcement: 'Threat Detection',
            sn_hmf_dlp_cloud_native_security: 'DLP & Cloud Security',
        },
    },
    agentic: {
        title: 'Agentic Ops',
        tabs: {
            sn_agentic_ops_operational_intelligence: 'Overview',
            sn_agentic_ops_secure_networking_assurance: 'Network Assurance',
            sn_agentic_ops_executive_assurance: 'Executive Assurance',
        },
    },
};

const defaults = path.resolve(__dirname, '../../../resources/splunk/default');
const studioFile = id => path.join(defaults, 'data/ui/views', id + '.xml');
const searchbaseFile = path.join(defaults, 'searchbase.conf');
const studioViewsByCenter = Object.fromEntries(Object.entries(pillars).map(
    ([id, center]) => ['command_center_' + id, Object.keys(center.tabs)]
));
const commandCenterFiles = [searchbaseFile, ...[...Object.values(studioViewsByCenter).flat(), ...Object.values(sources)].map(studioFile)];

// Some earlier Studio drilldowns referred to display names. Resolve them once
// to stable IDs, failing the build on a broken or ambiguous reference.
function searchResolver(searchTitles) {
    const names = new Map();
    const ids = new Map();
    let stanza;
    for (const line of fs.readFileSync(searchbaseFile, 'utf8').split(/\r?\n/)) {
        const header = line.match(/^\[([^\]]+)\]$/);
        if (header) stanza = header[1];
        const name = line.match(/^search_name\s*=\s*(.+)$/)?.[1].trim();
        if (name && stanza) {
            names.set(stanza, name);
            ids.set(name, ids.has(name) ? null : stanza);
        }
    }
    return (ref) => {
        const id = names.has(ref) ? ref : ids.get(ref);
        if (!id) throw new Error('Unknown or ambiguous Searchbase reference: ' + ref);
        searchTitles[id] = names.get(id);
        return id;
    };
}

// Only the packaged Isovalent tab uses a local base search and postprocessing.
// The search dispatcher can deduplicate the same resolved pipeline across cards.
function runtimeSearch(sources, id, seen = new Set()) {
    const source = sources[id];
    if (seen.has(id) || !source?.options.query || !id.startsWith('ds_isovalent_')) {
        throw new Error('Invalid runtime search dependency: ' + id);
    }
    if (id === 'ds_isovalent_base' && source.type === 'ds.search') return source.options.query;
    if (source.type !== 'ds.chain') throw new Error('Unexpected Studio source: ' + id);
    const parent = runtimeSearch(sources, source.options.extend, seen.add(id));
    return parent + '\n' + source.options.query;
}

function drilldowns(action, resolve) {
    const url = action?.eventHandlers?.find(handler =>
        handler.type === 'drilldown.customUrl' && handler.options.url.startsWith('/drilldown?')
    )?.options.url;
    if (!url) return [];
    const target = new URLSearchParams(url.slice(url.indexOf('?') + 1)).get('target');
    return [...new Set(target.split(',').map(value => resolve(value.trim())))];
}

const clean = text => text?.replace(/\\(.)/g, '$1').replaceAll('**', '').trim();
const fields = expression => [...(expression || '').matchAll(/"([^"]+)"/g)].map(match => match[1]);

// A few captions in Studio refer to controls specific to its layout, and the
// investigation charts there rely on the surrounding page for their context.
const descriptions = {
    secure_networking_zta_ise_auth_failure_rate_trend:
        'Share of Cisco ISE authentication attempts that failed. Check the number of attempts before interpreting a spike.',
    secure_networking_zta_ravpn_connection_attempts_trend:
        'Share of remote access VPN attempts that failed. The columns show successful and failed connections over time.',
    secure_networking_secure_access_dlp_findings_trend:
        'Secure Access data loss prevention findings by severity over time.',
    ds_isovalent_workloads: 'Top ten workloads by observed process executions, grouped by namespace.',
    ds_isovalent_watchlist: 'Process executions matching a behavior indicator. Review the binary and workload before assessing risk.',
    ds_isovalent_detection_trend: 'Runtime alerts and CVE policy events over time.',
    ds_isovalent_detections: 'Detections by type and policy, with affected nodes, binaries and the last observation.',
    ds_isovalent_listener_detail: 'Listener creation events by exposure, address, port, protocol and workload.',
};

function chartFields(kind, options, searchId, usesOverview) {
    if (kind === 'table') {
        const columns = options.columnFormat && Object.keys(options.columnFormat);
        return { y: [], columns };
    }
    if (searchId?.startsWith('dc_workspace_')) {
        const x = kind === 'bar'
            ? (searchId === 'dc_workspace_inventory_products' ? 'Serial' : 'Product')
            : '_time';
        return { x, y: ['Metric'] };
    }
    // The runtime chart postprocess only projects and renames these two
    // fields. Use their original names alongside WindowDetections on the KPI.
    if (usesOverview) return { x: '_time', y: ['RuntimeAlerts', 'CVEPolicyEvents'] };
    const series = fields(options.y);
    const dynamic = options.y?.includes('frameWithoutSeriesNames');
    return {
        x: fields(options.x)[0],
        y: dynamic ? [] : series,
        exclude: dynamic ? series : undefined,
    };
}

function readSection(definition, { label, layoutId }, resolve) {
    const { visualizations, dataSources, layout } = definition;
    const structure = layout.layoutDefinitions[layoutId].structure;
    const panels = [];
    let card;
    let kpi;
    for (const { item } of structure) {
        const viz = visualizations[item];
        if (item.endsWith('_title')) card = item.slice(0, -'_title'.length);
        if (!viz?.dataSources?.primary) continue;
        if (viz.type === 'splunk.singlevalue') {
            kpi = viz;
            continue;
        }
        const kind = viz.type.replace('splunk.', '');
        const primary = viz.dataSources.primary;
        const dataId = kpi?.dataSources.primary || primary;
        const usesOverview = dataId === 'ds_isovalent_overview' && primary === 'ds_isovalent_detection_trend';
        if (dataId !== primary && !usesOverview) throw new Error('Unexpected KPI source for ' + item);
        const source = dataSources[dataId];
        const searchId = source.type === 'ds.searchbase' ? resolve(source.options.ref) : undefined;
        const heading = visualizations[card + '_title']?.options.markdown;
        const description = visualizations[card + '_description']?.options.markdown;
        const action = visualizations[card + '_drilldown_trigger'] || visualizations[card + '_action']
            || visualizations[item.replace(/^viz_/, 'detail_')];
        const options = kpi?.options;
        const sparkline = fields(options?.sparklineValues)[0];
        const metric = options?.majorValue?.includes('sparklineValues')
            ? sparkline : fields(options?.majorValue)[0];
        if (kpi && !metric) throw new Error('Cannot resolve KPI for ' + item);
        panels.push({
            id: item,
            title: clean(heading || viz.title || source.name),
            description: descriptions[searchId || dataId] || clean(description || viz.description || ''),
            kind,
            searchId,
            spl: searchId ? undefined : runtimeSearch(dataSources, dataId),
            metric,
            sparkline,
            suffix: options?.unit?.trim() === '%' ? '%' : options?.unit,
            precision: options?.numberPrecision,
            ...chartFields(kind, viz.options, searchId, usesOverview),
            stacked: viz.options.stackMode === 'stacked',
            colors: viz.options.seriesColorsByField,
            drilldownIds: drilldowns(action, resolve),
        });
        card = undefined;
        kpi = undefined;
    }
    const section = { id: layoutId.replace(/^layout_/, ''), label, panels };
    if (visualizations.viz_interface_action) {
        section.relatedIds = drilldowns(visualizations.viz_interface_action, resolve);
    }
    return section;
}

function readDefinition(id) {
    const xml = fs.readFileSync(studioFile(id), 'utf8');
    const json = xml.match(/<definition>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/definition>/);
    if (!json) throw new Error('Missing Studio definition in ' + id);
    return JSON.parse(json[1]);
}

function readTab(id, label, resolve) {
    const definition = readDefinition(id);
    return {
        id,
        label,
        title: definition.title,
        description: id === 'dc_networking_operations'
            ? 'Review faults, telemetry coverage and inventory across five data center products.'
            : definition.description,
        sections: definition.layout.tabs.items.map(tab => readSection(definition, tab, resolve)),
    };
}

function readCommandCenters() {
    const searchTitles = {};
    const resolve = searchResolver(searchTitles);
    const centers = {};
    for (const [id, { title, tabs }] of Object.entries(pillars)) {
        centers[id] = {
            id,
            title,
            tabs: Object.entries(tabs).map(([view, label]) => readTab(view, label, resolve)),
        };
    }
    const filters = Object.fromEntries(addOperations(centers, readDefinition, resolve));
    return JSON.stringify({ centers, searchTitles, filters });
}

module.exports = { commandCenterFiles, readCommandCenters, studioViewsByCenter };

// Only the app's exact legacy view IDs redirect. Customer-created dashboards,
// copies and edit URLs remain owned by Dashboard Manager.
const destinations = Object.fromEntries(Object.entries(pillars).flatMap(([center, { tabs }]) =>
    Object.keys(tabs).map(view => [view, { default: [center, view] }])));
const campus = section => ['infrastructure', 'campus_wireless', section];
const catalyst = { default: campus('overview'), exec: campus('devices'), client: campus('clients') };
Object.assign(destinations, {
    netops_catalyst_operations: catalyst,
    netops_catalyst_health: catalyst,
    netops_critical_systems_health: {
        default: campus('it'), user_experience: campus('clients'), thousandeyes: ['agentic', 'digital_experience'],
        details: campus('sites'), cc_intel: campus('events'),
    },
    netops_readiness: {
        default: ['readiness', 'score'], tab_b: ['readiness', 'before'], tab_c: ['readiness', 'during'],
        tab_d: ['readiness', 'after'],
    },
    secops_resilience: { default: ['security', 'resilience'], details: ['security', 'access'] },
    workplace_operations_overview: { default: ['workplace', 'overview'] },
    workplace_building_intelligence: {
        default: ['workplace', 'building'], trust: ['zta', 'sn_zta_authentication_policy_enforcement', 'wireless'],
        collab: ['workplace', 'building', 'collaboration'],
    },
    workplace_spaces_intelligence: {
        default: ['workplace', 'environment'], capacity: ['workplace', 'capacity'], rooms: ['workplace', 'rooms'],
        operations: ['workplace', 'operations'], visitors: ['workplace', 'visitors'],
        tab_6: ['workplace', 'operations', 'network'], network: ['workplace', 'operations', 'network'],
    },
    admin_asset_inventory: { default: ['inventory', 'inventory'], gap_analysis: ['inventory', 'coverage'] },
});
module.exports.destinations = destinations;
