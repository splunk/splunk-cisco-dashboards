// Build-time migration of the operational dashboards. Only locally authored
// searches are compiled. No Studio renderer, expressions or URL actions run.
const sources = {
    catalyst: 'netops_catalyst_operations',
    health: 'netops_critical_systems_health',
    security: 'secops_resilience',
    building: 'workplace_building_intelligence',
    spaces: 'workplace_spaces_intelligence',
    overview: 'workplace_operations_overview',
    inventory: 'admin_asset_inventory',
    readiness: 'netops_readiness',
};

const metrics = {
    total_devices: 'total', total_with_ip: 'total', total_with_serial: 'total', last_refresh: 'last_refresh',
    gap_kpi_total: 'total', gap_kpi_sending: 'sending', gap_kpi_nodata: 'no_data', gap_kpi_pct: 'coverage_pct',
    fw_kpi_sending: 'fw_sending', fw_kpi_expected: 'expected', fw_kpi_gap: 'gap', fw_kpi_pairs: 'ha_pairs',
    kpi_wireless_health: 'Wireless Health', kpi_wireless_total: 'Wireless Clients',
    kpi_wired_health: 'Wired Health', kpi_wired_total: 'Wired Clients',
    mod_device_summary_total: 'total', kpi_cs_health: 'Client Health Score', kpi_cs_total: 'Total Connected Clients',
    kpi_net_health: 'score', kpi_dev_health: 'score', kpi_issues: 'issues', kpi_syslog: 'count',
    inv_total: 'total', config_changes: 'count', compliance: 'pct', wow_health: 'score',
    kpi_unreachable: 'Unreachable Devices', kpi_cpu_mem: 'CPU/Memory Alerts', kpi_reboots: 'Recent Reboots',
    kpi_dhcp: 'DHCP Pool Events', power_summary_count: 'count',
    score_a: 'score', score_r: 'score', score_q: 'score', score_drisk: 'score',
    kpi_fw_blocked: 'Blocked', kpi_fw_allowed: 'Allowed', kpi_ise_fail: 'ISE Failures',
    kpi_rogue: 'Rogue Devices', kpi_unauth: 'Unauth Wireless', cloud_fw_blocked: 'count',
    psirt_count: 'advisories', ise_auth: 'score', kpi_ids: 'IDS/IPS Alerts', kpi_email: 'Email Threats',
    kpi_web: 'Web Blocked', kpi_sdwan: 'SD-WAN UTD', kpi_failed: 'Failed (ISE+AD)',
    kpi_lockouts: 'Lockouts (AD)', kpi_privileged: 'Privileged (AD)',
    kpi_devices: 'Connected Devices', kpi_users: 'Active Users', building_occupancy: 'Rooms Occupied',
    kpi_ssids: 'Active SSIDs', kpi_webex_count: 'Webex Devices', trust_review_count: 'count',
    t1_occupancy_kpi: 'Total Endpoints', t3_network_power_kpi: 'Network Power', t4_security_kpi: 'Active Risks',
    env_kpi_temp: 'Temp °F', env_kpi_humidity: 'Humidity %', kpi_peak_today: 'Peak Concurrent Users',
    kpi_avg_week: 'Avg Concurrent Users', capacity_gauge_first: 'Capacity %', capacity_gauge_second: 'Capacity %',
    room_kpi_total: 'Total Rooms', room_kpi_ghost: 'Ghost Rooms', room_kpi_hot: 'Hot Rooms',
    operations_kpi_peak: 'Peak Users', operations_kpi_capacity: 'Peak Capacity %',
    operations_kpi_temp: 'Avg Temp °F', operations_kpi_ssid: 'Total Associations', operations_compare_kpi: 'multiplier',
    kpi_unique_visitors: 'Unique Devices', kpi_repeat_pct: 'Repeat %', inter_campus: 'Inter-Campus Travelers',
    net_kpi_health: 'Network Health', net_kpi_client_health: 'Client Health',
    net_kpi_issues: 'Active Issues', net_kpi_compliance: 'Compliance Rate',
};

const axes = {
    filtered_count_by_type: 'device_type', filtered_count_by_source: 'management_source',
    count_by_family: 'device_family', count_by_location: 'location', cs_by_ssid: 'ssid',
    mod_device_health_distribution: 'Fleet', mod_device_inventory_bar: 'Device Type',
    mod_client_os_dist: 'OS', mod_client_location_dist: 'Site', issue_by_severity: 'severity',
    syslog_severity: 'severity', device_inventory: 'category', compliance_donut: 'status',
    uxh_top_device_types: 'Device Type', uxh_top_client_os: 'os', te_alerts_summary: 'Severity',
    top_sites_issues: 'site', issue_category_split: 'category', ap_by_location: 'Location',
    switch_by_location: 'Site', topology_by_role: 'Role', issue_by_priority: 'IssueSpecificPriority',
    score_per_site_nrs_only: 'Site', q8_surge_per_building: 'site', device_by_building: 'Building',
    ssid_clients: 'SSID', trust_summary: 'Segment', rooms: 'Building', webex_by_building: 'Building',
    room_tier_pie: 'tier', room_top_bar: 'Room', operations_compare_chart: 'metric', ssid_composition: 'category',
    dwell_distribution: 'Dwell Time', ap_health_dist: 'tier', band_distribution: 'band', issues_by_site: 'Site',
    user_count_city: 'city', env_scatter: 'users', occupancy_vs_health: 'occupancy',
};
const series = {
    env_scatter: ['temp_f'], occupancy_vs_health: ['client_health'], room_top_bar: ['Util %'],
    q8_surge_per_building: ['Multiplier'], user_count_city: ['Peak Users'],
};
const pivots = {
    mod_exec_issues_table: ['Issue', 'issue'], mod_client_details: ['Client', 'client'],
    score_per_site: ['Site', 'readinessSite'], score_per_site_nrs_only: ['Site', 'readinessSite'],
    te_alerts_table: ['Permalink', 'thousandeyes'],
    te_endpoint_traces: ['TE Link', 'thousandeyes'],
};
const titles = {
    kpi_fw_blocked: 'Network traffic blocked', kpi_fw_allowed: 'Network traffic allowed',
    fw_trend: 'Firewall actions over time',
    temp_trend: 'Temperature by floor', humidity_trend: 'Humidity by floor',
    operations_env: 'Temperature and humidity summary', env_occupancy_overlay: 'Occupancy and temperature',
    convergence_health: 'Network and client health', score_nrs_trend: 'Network readiness over time',
    correlation_strip: 'Access point health, active issues and concurrent users',
    q4_onboarding_per_site: 'Onboarding time by site', q4_concurrent_users: 'Concurrent users by site',
    q6_issues_severity: 'Issues by severity', q6_occupancy_overlay: 'Occupancy and saturated access points',
    q10_recovery_health: 'Client health during recovery', q10_recovery_onboarding: 'Onboarding time during recovery',
    q10_recovery_issues: 'Issues during recovery', q8_surge_per_building: 'Demand relative to baseline by building',
    score_nrs_spark: 'Network Readiness Score', t1_occupancy_kpi: 'Concurrent endpoints',
    mod_past_week_client_trends: 'Wired and wireless clients', mod_client_activity_7d: 'Client activity and onboarding',
    mod_client_details: 'Client details', user_count_city: 'Peak users by city',
    q5_ap_saturation: 'Saturated access points', operations_compare_kpi: 'Occupancy surge multiplier',
    kpi_peak_today: 'Peak concurrent users', trust_summary: 'Wireless endpoints by identity status',
    last_refresh: 'Last inventory refresh', q5_at_risk_count: 'Saturated access points / total',
    visitor_map: 'Visitor volume by campus', sankey_flow: 'Movement between campuses',
    link_graph: 'Device roles by site', room_punchcard: 'Occupancy by day and hour',
};

function pipeline(data, id, visited = new Set()) {
    const source = data[id];
    if (!source?.options?.query || visited.has(id)) throw new Error('Missing or circular operational search ' + id);
    const { query, extend } = source.options;
    if (source.type === 'ds.search') return query.trim();
    if (source.type !== 'ds.chain' || !query.trim().startsWith('|')) throw new Error('Unsupported source ' + id);
    return pipeline(data, extend, visited.add(id)) + '\n' + query.trim();
}

// Studio ranges include their lower bound. Keep that convention separate
// from Searchbase limits, where a reading equal to the limit is allowed.
function studioBands(kpi) {
    const expression = kpi?.options.majorColor;
    if (!expression?.includes('rangeValue(')) return undefined;
    const config = expression.match(/rangeValue\((\w+)\)/)?.[1];
    const ranges = kpi.context?.[config];
    const array = name => JSON.parse(expression.match(new RegExp(name + '=(\\[[^\\]]+\\])'))?.[1] || '[]');
    const bounds = ranges ? ranges.slice(1).map(item => item.from) : array('thresholds');
    const colors = ranges ? ranges.map(item => item.value) : array('colors');
    const labels = { '#4cbf7f': 'Healthy', '#fa5762': 'Critical', '#f0c243': 'Warning',
        '#f7782f': 'Warning', '#a6adb6': null };
    if (bounds.length !== 2 || !bounds.every(Number.isFinite) || bounds[0] >= bounds[1] ||
        colors.length !== 3 || colors.some(color => !Object.hasOwn(labels, color)) ||
        ranges?.slice(0, 2).some((item, index) => item.to !== bounds[index])) {
        throw new Error('Review scoring bands for ' + kpi.title);
    }
    return { bounds, labels: colors.map(color => labels[color]) };
}

function compilePanel(view, definition, key) {
    const id = 'ds_' + key;
    const views = Object.values(definition.visualizations).filter(v => v.dataSources?.primary === id);
    const kpi = views.find(v => v.type.startsWith('splunk.singlevalue'));
    const chart = views.find(v => v !== kpi && !v.type.startsWith('splunk.singlevalue'));
    if (!views.length) throw new Error('Unknown operational panel ' + view + '/' + key);
    const spl = pipeline(definition.dataSources, id);
    const metric = kpi?.options.majorValue?.match(/seriesByName\(['"](.+?)['"]\)/)?.[1] || metrics[key];
    if (kpi && !metric) throw new Error('Unmapped KPI ' + key);
    const x = axes[key] || '_time';
    const type = chart?.type.slice(7);
    const unit = kpi?.options.unit?.trim();
    const overlay = key === 'env_occupancy_overlay' ? ['Temperature (F)'] : chart?.options.overlayFields;
    const overlayFields = typeof overlay === 'string' ? overlay.split(',').map(field => field.trim()) : overlay;
    // Show exact records for multi-dimensional results. Ranking the category
    // counts avoids ambiguous slice labels in a narrow operational panel.
    let kind = type || 'table';
    if (['pie', 'bar'].includes(type)) kind = x === '_time' ? 'column' : 'bar';
    if (['gap_summary', 'health_dist', 'site_health_distribution', 'operations_env'].includes(key)) kind = 'table';
    if (!chart && /\b_time\b/.test(spl.split('|').pop()) && metric) kind = 'line';
    if (!['line', 'area', 'column', 'bar', 'table', 'scatter', 'linkgraph', 'map', 'sankey', 'punchcard'].includes(kind)) throw new Error('Unknown chart ' + kind);
    const title = titles[key] || (kpi || chart).title.replace(/^Q\d+[a-z]? - /, '').replaceAll('\\', '');
    return {
        id: key, sourceView: view, title, description: [...new Set(views.map(v => v.description).filter(Boolean))].join(' '), kind,
        studioBands: [sources.spaces, sources.overview, sources.inventory, sources.readiness].includes(view) ? studioBands(kpi) : undefined,
        sparkline: [sources.security, sources.building].includes(view) && kpi?.options.showTrendIndicator && x === '_time' && /\btimechart\b/.test(spl) ? metric : undefined,
        spl, metric, summaryOnly: Boolean(kpi && !chart && kind === 'table'),
        suffix: unit && /^[a-z]{2}/i.test(unit) ? ' ' + unit : unit, precision: kpi?.options.numberPrecision,
        x, y: series[key] || (metric && kind !== 'table' ? [metric] : []),
        colors: chart?.options.seriesColorsByField, overlayFields,
        stacked: chart?.options.stackMode === 'stacked', drilldownIds: [], pivot: pivots[key],
    };
}

// Keep the operational references once per source, including when a metric
// appears in several centers. Only text is exposed to the client.
const references = {
    security: ['Security resilience', 'about_purpose', 'about_sources', 'info_overview', 'info_panel'],
    building: ['Building intelligence', 'about_purpose', 'about_sources', 'info_collab', 'info_overview', 'info_trust', 'why_splunk'],
    spaces: ['Spaces intelligence', 'about_body'],
    overview: ['Workplace overview', 'about_md', 'corr_title', 'main_trend_title'],
    inventory: ['Asset inventory', 'about_purpose', 'about_sources', 'info_charts', 'info_gap'],
    readiness: ['Network readiness', 'about'],
};

function referenceTopics(visualizations, ids) {
    const topics = [];
    for (const id of ids) {
        const text = visualizations['viz_' + id].options.markdown;
        for (const block of text.split(/^#{1,4} /m)) {
            const [title, ...body] = block.trim().split('\n');
            if (!title || /^(How to Navigate|Architecture|Color coding|Tab Guide)/i.test(title)) continue;
            const lines = body.map(line => line.replace(/^(> |[-*] )/, '')
                .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
                .replace(/Milestone annotations.*$/, '')
                .replace(/The remaining 15%.*?For now, treat/, 'Treat')
                .replace(/Tile thresholds.*?macros\./, '').replaceAll('**', '').replaceAll('`', '').trim())
                .filter(line => line && line !== '---' && !line.includes('IT Operations milestones'));
            if (lines.length) topics.push({ title: title.replace(/^Tab \d+ - /, '').replace(/ Tab$/, ''), lines });
        }
    }
    return topics;
}

function addOperations(centers, readDefinition, resolve, guides = {}) {
    const docs = Object.fromEntries(Object.entries(sources).map(([key, view]) => [key, readDefinition(view)]));
    for (const [source, [title, ...ids]] of Object.entries(references)) {
        guides[sources[source]] = { title, topics: referenceTopics(docs[source].visualizations, ids) };
    }
    const panels = (source, keys) => keys.split(/\s+/).filter(Boolean)
        .map(key => compilePanel(sources[source], docs[source], key));
    // Keep data-backed chart annotations inspectable. Synthetic calendar
    // checkpoints generated by makeresults are not observed events.
    const events = (source, id, title) => ({
        id, title, kind: 'table', description: '', sourceView: sources[source],
        spl: pipeline(docs[source].dataSources, 'ds_' + id),
        columns: ['_time', 'label'], y: [], drilldownIds: [],
    });
    const group = (id, label, items) => ({ id, label, panels: items });
    const tab = (id, label, description, sections) => ({ id, label, title: label, description, sections });
    const single = (id, label, description, items) => tab(id, label, description, [group(id, label, items)]);
    const addSection = (center, id, ...sections) => {
        const current = centers[center].tabs.find(item => item.id === id);
        current.sections[0].label = current.label;
        current.sections.push(...sections);
    };
    const record = (ref, title, details = []) => ({
        id: ref, title, description: '', kind: 'table', searchId: resolve(ref), y: [],
        drilldownIds: details.map(resolve),
    });
    const signal = (key, title, metric, suffix) => ({
        ...record('secure_networking_' + key, title), metric, suffix, summaryOnly: true,
    });
    const usage = (key, title, x, field) => ({
        ...record('catalyst_center_' + key, title), x, y: field ? [field] : [],
        kind: x === '_time' ? 'line' : 'bar',
    });
    // Limit these searches to the viewer's default indexes and aggregate audit
    // events before returning results. Do not treat missing telemetry as zero.
    const activity = (id, title, pipeline, kind = 'table') => ({
        id, title, kind, description: '', x: '_time', y: [], drilldownIds: [],
        spl: 'sourcetype="o365:management:activity" | ' + pipeline,
    });
    const security = keys => panels('security', keys);
    const health = keys => panels('health', keys);
    const spaces = keys => panels('spaces', keys);
    const readiness = keys => panels('readiness', keys);
    const identity = security('kpi_failed kpi_lockouts kpi_privileged priv_detail priv_trend lockout_detail identity_detail_trend failed_detail_users failed_detail_sources');
    const trust = panels('building', 'trust_review_count trust_summary trust_review');
    const verdicts = record('secure_networking_sse_cloud_firewall_verdict_split', 'Cloud firewall verdicts');
    verdicts.pivot = ['action', 'verdict'];
    addSection('zta', 'sn_zta_user_activity_monitoring',
        group('identity', 'User investigation', [
            record('secure_networking_zta_user_activity_cross_source', 'Activity across sources'),
            ...identity,
        ]));
    addSection('zta', 'sn_zta_authentication_policy_enforcement',
        group('wireless', 'Wireless trust', trust),
        group('failures', 'Failure details', security('kpi_ise_fail ise_failure_reasons ise_by_nas ise_trend')));
    addSection('segmentation', 'sn_segmentation_operations', group('enforcement', 'Endpoint enforcement', [
        record('secure_networking_sgt_binding_inventory', 'Endpoint group bindings', ['secure_networking_ip_sgt_bindings_by_group']),
        record('secure_networking_sgt_assignment_coverage_by_site_device', 'Assignment coverage by site and device'),
        record('secure_networking_sgacl_policy_matrix', 'Group policy matrix', ['secure_networking_sgacl_deny_pairs']),
        record('secure_networking_fmc_sgt_correlated_events', 'Firewall events with group tags'),
    ]));
    addSection('firewall', 'sn_hmf_threat_detection_enforcement', group('decisions', 'Firewall investigations', [
        verdicts, record('secure_networking_sse_security_event_detail', 'Cloud firewall events'),
        ...security('fw_top_blocked kpi_fw_blocked kpi_fw_allowed fw_trend kpi_ids'),
        record('secure_networking_fmc_top_rules_hit', 'Most frequently matched rules',
            ['secure_networking_fmc_top_policies_by_action', 'secure_networking_fmc_blocked_connection_detail']),
    ]));
    centers.infrastructure.tabs.push(tab('campus_wireless', 'Campus & Wireless', '', [
        group('overview', 'Campus health', [
            ...panels('catalyst', 'kpi_wireless_health kpi_wireless_total kpi_wireless_healthy kpi_wired_health kpi_wired_total kpi_wired_healthy mod_wireless_client_trend_health mod_wired_client_trend_health cs_by_ssid mod_past_week_client_trends'),
            ...health('uxh_top_device_types uxh_top_client_os'),
        ]),
        group('devices', 'Devices & issues', panels('catalyst', 'mod_device_health_ap mod_device_health_switches mod_device_health_routers mod_device_health_firewalls mod_device_summary_total mod_device_health_distribution mod_device_inventory_bar mod_exec_issues_table mod_selected_issue_detail')),
        group('clients', 'Clients', [
            ...panels('catalyst', 'kpi_cs_health kpi_cs_total mod_client_distribution_score cs_count_over_time mod_client_os_dist mod_client_location_dist mod_client_details mod_client_activity_7d'),
            ...health('uxh_wireless_health uxh_wired_health uxh_client_trend'),
        ]),
        group('usage', 'Client usage', [
            usage('session_hours_by_band', 'Session hours by band', 'band', 'total_hours'),
            usage('traffic_by_band_mb', 'Traffic by band (MB)', 'band', 'traffic_mb'),
            usage('session_hours_by_protocol', 'Session hours by protocol', 'Protocol', 'total_hours'),
            // Use the same wireless events as the SSID chart when protocol is
            // absent from the accelerated dataset. Keep the model as a drilldown.
            {
                id: 'wireless_protocol_bytes', title: 'Traffic by protocol (bytes)', kind: 'line', x: '_time', y: [],
                description: 'Wireless client traffic from Catalyst events. Drill down to compare the data model.',
                drilldownIds: [resolve('catalyst_center_traffic_by_protocol_over_time')],
                spl: '`index_catalyst` sourcetype IN (cisco:dnac:client,cisco:catalyst:client) type="Wireless"'
                    + ' | rename connection.protocol as Protocol, traffic.txBytes as tx, traffic.rxBytes as rx'
                    + ' | eval tx=tonumber(mvindex(mvdedup(tx),0)), rx=tonumber(mvindex(mvdedup(rx),0))'
                    + ' | where isnotnull(tx) OR isnotnull(rx)'
                    + ' | eval total_bytes=coalesce(tx,0)+coalesce(rx,0) | timechart sum(total_bytes) as traffic_bytes by Protocol',
            },
            usage('top_ssids_by_session_hours', 'Session hours by SSID', 'SSID', 'total_hours'),
            usage('traffic_by_ssid_over_time', 'Traffic by SSID (bytes)', '_time'),
        ]),
        group('it', 'IT health', health('kpi_net_health kpi_dev_health kpi_issues kpi_syslog inv_total network_health device_health issue_trend issue_by_severity syslog_severity device_inventory')),
        group('fleet', 'Fleet health', [
            signal('meraki_switch_count', 'Meraki switches', 'switch_count'),
            signal('meraki_wired_client_count', 'Wired clients', 'wired_client_count'),
            record('secure_networking_fleet_device_health_summary', 'Device health across the fleet'),
            record('secure_networking_site_connectivity_summary', 'Site connectivity'),
            record('secure_networking_sdwan_site_health_breakdown', 'Device and tunnel health by site'),
            record('secure_networking_site_inventory_rollup', 'Site inventory'),
        ]),
        group('sites', 'Sites', health('wow_health site_health site_health_distribution top_sites_issues issue_category_split top_network_issues top_client_issues ap_by_location switch_by_location topology_by_role topology_device_table link_graph')),
        group('compliance', 'Compliance', health('compliance config_changes compliance_donut config_trend config_detail ise_device_logins compliance_detail compliance_report')),
        group('events', 'Device health', health('kpi_unreachable kpi_cpu_mem kpi_reboots kpi_dhcp health_dist issue_trend_cat net_health_trend unreachable cpu_mem top_issue_devices issue_by_site dhcp_events issue_by_priority intf_util reboots')),
        group('stability', 'Power & routing', health('power_summary_count power_timeline power_detection link_flap_storm routing_reconvergence stp_reconvergence')),
    ]));
    centers.agentic.tabs.push(single('digital_experience', 'Digital Experience',
        'Compare ThousandEyes performance, alerts and endpoint traces for the selected time range.',
        health('te_network_latency te_network_loss te_network_jitter te_alerts_summary te_alerts_timeline te_alerts_table te_endpoint_traces')));

    centers.security = { id: 'security', title: 'Security Operations', tabs: [
        single('resilience', 'Overview', 'Review threats, identity failures and enforcement across security products.',
            security('kpi_ise_fail kpi_rogue kpi_unauth cloud_fw_blocked psirt_count ise_auth ise_trend identity_trend security_events rogue_device_detail')),
        single('threats', 'Threats & enforcement', 'Compare email, web, network and firewall activity.',
            security('kpi_fw_blocked kpi_fw_allowed kpi_ids kpi_email kpi_web kpi_sdwan fw_top_blocked fw_trend')),
        single('access', 'Identity', 'Review privileged logons, account lockouts and authentication failures.',
            [...identity, ...security('ise_failure_reasons ise_by_nas')]),
        tab('investigations', 'Investigations', '', [
            group('coverage', 'Signal coverage', [
                signal('sse_total_security_events', 'Cloud security events', 'total_events'),
                signal('dc_anomaly_count', 'Data center anomalies', 'anomaly_count'),
                signal('sgt_unique_count', 'Unique security groups', 'unique_sgts'),
                signal('zta_ise_auth_events_count', 'ISE authentications', 'auth_events'),
                signal('zta_ise_failed_auth_count', 'ISE failures', 'failed_auth'),
                signal('zta_ztna_session_count', 'ZTNA session events', 'ztna_sessions'),
                record('secure_networking_source_health_by_pillar', 'Source freshness by pillar'),
                record('secure_networking_zta_user_activity_cross_source', 'User activity across sources'),
            ]),
            group('enforcement', 'Firewall & malware', [
                signal('fmc_total_events_count', 'Firewall events', 'total_events'),
                signal('fmc_blocked_count', 'Blocked connections', 'blocked_events'),
                signal('sse_amp_malware_detections', 'Malware detections', 'threat_events'),
                record('secure_networking_fmc_top_applications', 'Firewall applications',
                    ['secure_networking_fmc_top_rules_hit']),
                { ...record('secure_networking_fmc_top_url_categories_blocked', 'Blocked URL categories over time'),
                    kind: 'line', x: '_time', y: ['category_blocks_trend'] },
                record('secure_networking_sse_amp_threat_detail_table', 'File threats by identity'),
            ]),
        ]),
    ] };
    centers.workplace = { id: 'workplace', title: 'Workplace Intelligence', tabs: [
        single('overview', 'Overview', 'Compare workplace demand with network quality, power and active risks.',
            panels('overview', 't1_occupancy_kpi t2_nqi_kpi t3_network_power_kpi t4_security_kpi t5_nrs_kpi main_trend persite issues correlation')),
        tab('building', 'Building', '', [
            group('presence', 'Presence', [...panels('building', 'kpi_devices kpi_users building_occupancy kpi_ssids kpi_webex_count location_breakdown device_by_building user_presence_trend device_presence_trend ssid_clients ssid_trend'),
                events('building', 'annotation_occupancy_spike', 'Rooms above 50% occupancy')]),
            group('collaboration', 'Collaboration', panels('building', 'webex_devices webex_people_trend room_detail rooms webex_by_building')),
        ]),
        single('environment', 'Environment', 'Compare Webex sensor readings with Cisco Spaces occupancy.',
            [...spaces('env_kpi_temp env_kpi_humidity env_summary temp_trend humidity_trend env_occupancy_overlay env_scatter'),
                events('spaces', 'env_annotation', 'Heat and humidity events')]),
        single('capacity', 'Capacity', 'Review peak occupancy, floor capacity and forecasts.',
            spaces('kpi_peak_today kpi_avg_week capacity_gauge_first capacity_gauge_second user_count_city capacity_predict capacity_trend week_compare')),
        single('rooms', 'Rooms', 'Identify underused and heavily used rooms.',
            spaces('room_kpi_total room_kpi_ghost room_kpi_hot room_tier_pie room_top_bar room_util room_punchcard')),
        single('visitors', 'Visitors', 'Review guest and employee device presence and movement across campuses.',
            spaces('kpi_unique_visitors kpi_repeat_pct inter_campus ssid_composition visitor_daily ssid_daily dwell_distribution sankey_flow visitor_map')),
        tab('operations', 'Operations', '', [
            group('operations', 'IT operations', spaces('operations_kpi_peak operations_kpi_capacity operations_kpi_temp operations_kpi_ssid operations_surge operations_env operations_wifi operations_compare_kpi operations_compare_chart')),
            group('network', 'Network impact', [...spaces('net_kpi_health net_kpi_client_health net_kpi_issues net_kpi_compliance convergence_occupancy convergence_health occupancy_vs_health wifi_with_occupancy client_health_by_site onboarding_vs_occupancy issues_with_occupancy ap_health_dist band_distribution issues_by_site ap_health_table'),
                events('spaces', 'convergence_annotations', 'Recent Catalyst issues')]),
        ]),
    ] };
    centers.workplace.tabs.push(single('m365', 'Microsoft 365',
        'Audit activity requires o365:management:activity events in your default search indexes.', [
            activity('workloads', 'Activity by workload', 'timechart count by Workload', 'line'),
            activity('operations', 'Most frequent operations', 'stats count as Events by Operation | sort 20 - Events'),
            activity('users', 'Most active accounts', 'stats count as Events dc(Operation) as Operations by UserId | sort 20 - Events'),
            activity('addresses', 'Client addresses', 'stats count as Events dc(UserId) as Accounts by ClientIP | sort 20 - Events'),
            activity('signins', 'Sign-in activity', 'search Operation IN ("UserLoggedIn","UserLoginFailed") | timechart count by Operation', 'column'),
            activity('clients', 'Client activity', 'stats count as Events dc(UserId) as Accounts by UserAgent | sort 20 - Events'),
        ]));
    centers.readiness = { id: 'readiness', title: 'NetOps Readiness', tabs: [
        single('score', 'Readiness score', 'Select a site in the breakdown to inspect its score and contributing factors.',
            readiness('score_nrs_spark score_a score_r score_q score_drisk score_per_site_nrs_only score_per_site score_nrs_trend a_nrs_forecast')),
        single('before', 'Before · Capacity planning', 'Check capacity and access point health before demand increases.',
            readiness('b_capacity_gauge q1_people_per_ap q2_capacity_headroom q3_aps_poor_health')),
        single('during', 'During · Live operations', 'Compare onboarding, utilization and open issues during the event.',
            readiness('q5_at_risk_count correlation_strip q4_onboarding_per_site q4_concurrent_users q5_ap_saturation q6_issues_severity q6_occupancy_overlay q7_ssid_concurrency c_issues_forecast')),
        single('after', 'After · Recovery', 'Compare site demand, client impact and recovery after the event.',
            readiness('q8_surge_per_building q9_worst_clients q10_recovery_health q10_recovery_onboarding q10_recovery_issues d_wow_users')),
    ] };
    centers.readiness.tabs.push(single('service_health', 'Service health',
        'Compare ThousandEyes test results with site connectivity and recent alerts.', [
            signal('thousandeyes_test_success_vs_failed', 'Degraded tests', 'degraded_tests'),
            signal('thousandeyes_avg_latency', 'Average latency', 'avg_latency_ms', ' ms'),
            signal('thousandeyes_avg_loss_pct', 'Average loss', 'avg_loss_pct', '%'),
            signal('thousandeyes_avg_jitter', 'Average jitter', 'avg_jitter_ms', ' ms'),
            record('secure_networking_sdwan_site_health_breakdown', 'Site and tunnel health'),
            ...health('te_alerts_table'),
        ]));
    centers.inventory = { id: 'inventory', title: 'Asset Inventory', tabs: [
        single('inventory', 'Inventory', 'Review devices by type, source and location. Counts reflect the inventory lookup.',
            panels('inventory', 'total_devices total_with_ip total_with_serial last_refresh filtered_count_by_type filtered_count_by_source count_by_family count_by_location inventory_table')),
        single('coverage', 'Data coverage', 'Compare inventory with reporting devices. Missing telemetry does not establish device health.',
            panels('inventory', 'gap_kpi_total gap_kpi_sending gap_kpi_nodata gap_kpi_pct gap_summary gap_no_data')),
        single('firewalls', 'Firewall coverage', 'Check firewall reporting and high availability pairs.',
            panels('inventory', 'fw_kpi_sending fw_kpi_expected fw_kpi_gap fw_kpi_pairs firewall_gap')),
    ] };
    return Object.values(docs).flatMap(doc => Object.values(doc.inputs || {}))
        .filter(input => ['filter_type', 'filter_source', 'client_type_tok'].includes(input.options.token))
        .map(({ options }) => [options.token, options.items]);
}

module.exports = { addOperations, sources };
