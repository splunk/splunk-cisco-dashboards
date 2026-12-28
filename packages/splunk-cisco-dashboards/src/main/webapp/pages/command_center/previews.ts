import type { CenterPanel } from './catalog';
import type { CenterRow } from './search';
import { displayCell, numeric } from './presentation';

// Table sources retain their raw result shape for the investigation, pivots and export.
// A missing measure means count returned rows by category, never sum IDs or rates.
type Recipe = [category: string, measure?: string, ...additional: string[]];
export const previews: Record<string, Recipe> = {
    secure_networking_zta_risky_mfa_outcomes_by_application_factor: ['Application / Factor', 'Risky Outcomes'],
    trust_review: ['Why Flagged'],
    ise_failure_reasons: ['Failure Reason', 'Count'],
    ise_by_nas: ['Network Access Server', 'Total'],
    secure_networking_zta_user_activity_cross_source: ['Source Layer|Identity / Security Context', 'Total Events', 'Failures / Blocks'],
    priv_detail: ['User', 'Priv Logons'],
    lockout_detail: ['Locked User', 'Lockouts'],
    failed_detail_users: ['User', 'Failures'],
    failed_detail_sources: ['Source IP', 'Failures'],
    secure_networking_zta_aa_file_source_summary: ['File Source', 'Artifacts'],
    viz_isovalent_detection_detail: ['Detection Type|Policy', 'Detections'],
    viz_isovalent_listener_detail: ['Workload|Port', 'Events'],
    mv_traffic_application_bytes: ['Application|Device', 'ObservedBytes'],
    mv_traffic_decision_rates: ['Device', 'Allowed', 'Denied', 'Unknown'],
    mv_dns_nxdomain_clients: ['Client|Device', 'Records'],
    mv_dns_response_latency: ['Resolver|Device', 'P95Seconds'],
    mv_web_server_errors: ['Destination|Status', 'Records'],
    mv_traffic_remote_administration: ['Source|Destination', 'Records'],
    mod_exec_issues_table: ['Issue', 'Count'],
    mod_selected_issue_detail: ['Priority'],
    mod_client_details: ['Client', 'Health %'],
    secure_networking_fleet_device_health_summary: ['Health State', 'Devices'],
    secure_networking_site_connectivity_summary: ['Site', 'Availability %'],
    secure_networking_sdwan_site_health_breakdown: ['Device Health|Tunnel Health'],
    secure_networking_site_inventory_rollup: ['Site|Source Platform', 'Devices'],
    site_health: ['Site', 'health'],
    site_health_distribution: ['Site', 'Healthy', 'Warning', 'Critical', 'Unknown'],
    top_network_issues: ['Issue', 'Count'],
    top_client_issues: ['Issue', 'Count'],
    topology_device_table: ['DeviceRole'],
    config_detail: ['Who'],
    ise_device_logins: ['Who (AD/ISE user)', 'Events'],
    compliance_detail: ['Status'],
    compliance_report: ['Device Role'],
    health_dist: ['DeviceFamily|health_band', 'count'],
    unreachable: ['Reason'],
    cpu_mem: ['DeviceName', 'CPUUtilization', 'MemoryUtilization'],
    top_issue_devices: ['Device', 'issue_count'],
    issue_by_site: ['Site', 'total_issues'],
    dhcp_events: ['Event', 'Events'],
    intf_util: ['DeviceName', 'issue_count'],
    reboots: ['Site'],
    power_detection: ['event_class', 'events'],
    link_flap_storm: ['host', 'flap_count'],
    routing_reconvergence: ['host', 'events'],
    stp_reconvergence: ['host', 'topology_changes'],
    secure_networking_segmentation_zero_coverage_sites_summary: ['Site', 'Authentication Events'],
    secure_networking_sgt_binding_inventory: ['SGT|Binding Type', 'Bound Prefixes'],
    secure_networking_sgt_assignment_coverage_by_site_device: ['Site|Network Device', 'Coverage %'],
    secure_networking_sgacl_policy_matrix: ['Source SGT|Destination SGT', 'hits'],
    secure_networking_fmc_sgt_correlated_events: ['SGT Name', 'Events'],
    security_isovalent_alerts_by_severity: ['Severity', 'Alerts'],
    secure_networking_sse_cloud_firewall_verdict_split: ['action', 'count'],
    secure_networking_sse_security_event_detail: ['Action'],
    fw_top_blocked: ['Destination IP', 'Blocked Connections'],
    secure_networking_fmc_top_rules_hit: ['_time', 'rule_hits_trend'],
    secure_networking_cloud_native_security_activity: ['Provider|Sourcetype', 'Events'],
    secure_networking_thousandeyes_test_health_summary: ['Test', 'Latest Availability %', 'Peak Loss %'],
    secure_networking_assurance_quality_summary: ['Component', 'Score'],
    secure_networking_assurance_contextual_risk_summary: ['Incident', 'Global Score'],
    secure_networking_thousandeyes_http_availability_summary: ['Test', 'Average Availability %'],
    te_alerts_table: ['Test Name'],
    te_endpoint_traces: ['Status'],
    security_events: ['Source|Event', 'Count'],
    rogue_device_detail: ['Device|Event Type', 'Events'],
    secure_networking_source_health_by_pillar: ['Pillar|Source', 'Age (min)'],
    secure_networking_fmc_top_applications: ['Application|Action', 'Connection Count'],
    secure_networking_sse_amp_threat_detail_table: ['Identity|Disposition', 'Hit Count'],
    persite: ['Site', 'NQI'],
    issues: ['Category|Priority', 'Issues'],
    location_breakdown: ['Building|Floor', 'Unique Devices'],
    annotation_occupancy_spike: ['label'],
    webex_devices: ['Building'],
    room_detail: ['Room', 'Utilization %'],
    env_summary: ['Comfort', 'Readings'],
    env_annotation: ['label'],
    room_util: ['Room', 'Avg Util %', 'Peak Util %'],
    operations_env: ['', 'Min Temp °F', 'Avg Temp °F', 'Max Temp °F'],
    ap_health_table: ['Access Point', 'CPU %', 'Mem %'],
    convergence_annotations: ['label'],
    operations: ['Operation', 'Events'],
    users: ['UserId', 'Events'],
    addresses: ['ClientIP', 'Events'],
    clients: ['UserAgent', 'Events'],
    score_per_site: ['Site', 'NRS'],
    q1_people_per_ap: ['Site', 'Users per AP'],
    q2_capacity_headroom: ['Site', 'Headroom Pct'],
    q3_aps_poor_health: ['AP', 'Open Issues'],
    q9_worst_clients: ['Client MAC', 'Min Health'],
    inventory_table: ['Role'],
    gap_summary: ['device_family|status', 'count'],
    gap_no_data: ['device_family'],
    firewall_gap: ['data_status'],
};

function grouped(rows: CenterRow[], dimensions: string[]) {
    const totals = new Map<string, number>();
    for (const row of rows) {
        if (!dimensions.some(key => row[key] != null)) {continue;}
        const label = dimensions.map(key => displayCell(row[key])).join(' • ');
        totals.set(label, (totals.get(label) ?? 0) + 1);
    }
    return [...totals].sort((a, b) => b[1] - a[1]).map(([category, value]) => ({ category, value }));
}

function correlation(panel: CenterPanel, rows: CenterRow[]) {
    const x = panel.x!;
    const y = panel.y[0];
    const pairs = rows.flatMap(row => {
        const a = numeric(row[x]);
        const b = numeric(row[y]);
        return a === null || b === null ? [] : [{ a, b }];
    });
    const low = Math.min(...pairs.map(p => p.a));
    const high = Math.max(...pairs.map(p => p.a));
    const width = Math.max(1, Math.ceil((high - low + 1) / 8));
    const groups = new Map<number, number[]>();
    for (const { a, b } of pairs) {
        const start = low + Math.floor((a - low) / width) * width;
        const values = groups.get(start) ?? [];
        values.push(b);
        groups.set(start, values);
    }
    const field = y === 'temp_f' ? 'Mean temperature °F' : 'Mean client health';
    return {
        panel: { ...panel, kind: 'column' as const, x: 'category', y: [field], seriesUnit: y === 'temp_f' ? '°F' : '' },
        rows: [...groups].sort(([a], [b]) => a - b).map(([start, values]) => ({
            category: width === 1 ? `${start} people` : `${start}–<${start + width} people`,
            [field]: Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(2)),
        })),
    };
}

export function preview(panel: CenterPanel, rows: CenterRow[]): { panel: CenterPanel; rows: CenterRow[] } {
    if (panel.kind === 'scatter') {return correlation(panel, rows);}
    if (panel.kind !== 'table') {return { panel, rows };}
    const [category, ...measures] = previews[panel.searchId || panel.id] ?? [];
    if (category === undefined) {return { panel: { ...panel, kind: 'bar', y: ['value'] }, rows: [] };}
    const dimensions = category.split('|');
    if (!measures.length) {
        const field = `Rows by ${dimensions.join(' / ').replace(/_/g, ' ')}`;
        return {
            panel: { ...panel, kind: 'bar', x: 'category', y: [field] },
            rows: grouped(rows, dimensions).map(row => ({ category: row.category, [field]: row.value })),
        };
    }
    const y = measures.filter((field): field is string => Boolean(field));
    const seriesUnit = new Map([['ObservedBytes', 'B'], ['P95Seconds', 's'], ['Age (min)', 'min'],
        ['CPUUtilization', '%'], ['Min Temp °F', '°F'], ['health', '/100']]).get(y[0]);
    const time = category === '_time';
    const plotted = time ? rows : rows.map(row => ({
        ...row, category: category ? dimensions.map(key => displayCell(row[key])).join(' • ') : 'Temperature',
    }));
    return {
        panel: { ...panel, kind: time ? 'line' : 'bar', x: time ? '_time' : 'category', y, seriesUnit,
            stacked: y[0] === 'Healthy' || y[0] === 'Allowed' },
        rows: plotted,
    };
}
