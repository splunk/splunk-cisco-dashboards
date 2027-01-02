"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "../src/main/resources/splunk");
const conf = fs.readFileSync(path.join(root, "default/searchbase.conf"), "utf8");
const blocks = new Map(
  [...conf.matchAll(/^\[([^\]\n]+)\]\n([\s\S]*?)(?=^\[[^\]\n]+\]$|(?![\s\S]))/gm)]
    .map((match) => [match[1], match[2]]),
);
const search = (id) => {
  const block = blocks.get(id);
  assert.ok(block, id);
  const spl = block.match(/^search = ([\s\S]*?)(?=^\w+ = |(?![\s\S]))/m)?.[1];
  assert.ok(spl, `${id} SPL`);
  return spl.trim().replace(/\\\n/g, "\n");
};
const candidates = [
  ["network_dc_hyperfabric_port_inventory", "index_dc", "cisco:dc:hyperfabric:inventory"],
  ["network_dc_hyperfabric_port_rates", "index_dc", "cisco:dc:hyperfabric:performance"],
  ["network_dc_mds_switch_health", "index_dc", "cisco:dc:mds:inventory"],
  ["network_dc_mds_congestion", "index_dc", "cisco:dc:mds:congestion"],
  ["network_dc_nd_interface_congestion", "index_dc", "cisco:dc:nd:congestion"],
  ["network_dc_nd_protocol_peers", "index_dc", "cisco:dc:nd:protocols"],
  ["network_dc_nd_compliance_summary", "index_dc", "cisco:dc:nd:operational"],
  ["network_dc_nd_tcam_utilization", "index_dc", "cisco:dc:nd:operational"],
  ["network_dc_nd_microburst_peaks", "index_dc", "cisco:dc:nd:operational"],
  ["network_dc_nexus_dme_sensors", "index_dc", "cisco:dc:nexus9k:dme"],
  ["network_dc_aci_bgp_domains", "index_dc", "cisco:dc:aci:custom"],
  ["network_dc_nexus_bgp_entity", "index_dc", "cisco:dc:nexus9k:custom"],
  ["network_catalyst_application_inventory", "index_catalyst", "cisco:dnac:application:inventory"],
  ["network_catalyst_swim_images", "index_catalyst", "cisco:dnac:swim"],
  ["network_sdwan_sse_tunnel_health", "index_sdwan", "cisco:sdwan:ssetunnelhealth"],
];

test("new networking searches retain index abstraction, bounded output and documentation", () => {
  const names = [...conf.matchAll(/^\[([^\]\n]+)\]/gm)].map((m) => m[1]);
  for (const [id, macro, sourcetype] of candidates) {
    assert.equal(names.filter((name) => name === id).length, 1, `${id} must be unique`);
    const spl = search(id);
    assert.ok(spl.startsWith(`\`${macro}\` sourcetype="${sourcetype}"`), id);
    assert.match(spl, /\| sort 1000 /, id);
    assert.doesNotMatch(spl, /earliest=|latest=|index=|fillnull|join /, id);
    for (const field of ["search_name", "description", "explanation", "solution", "related_info", "viz_options"]) {
      assert.match(blocks.get(id), new RegExp(`^${field} = .+`, "m"), `${id} ${field}`);
    }
    JSON.parse(blocks.get(id).match(/^viz_options = (.+)/m)[1]);
  }
});

test("state selection precedes ND open-state filtering across KPIs and drilldowns", () => {
  for (const id of [
    "network_dc_nd_active_anomalies_by_fabric",
    "network_dc_nd_top_active_anomaly_types",
    "network_dc_nd_open_advisories_table",
    "secure_networking_dc_anomaly_count",
    "secure_networking_dc_advisory_count",
    "secure_networking_dc_anomalies_by_severity",
    "secure_networking_dc_security_advisory_detail",
  ]) {
    const spl = search(id);
    assert.match(spl, /stats latest\(LatestSample\) as LatestSample .* as ClosedAt max\(_time\) as _time by controller signal_id/, id);
    assert.match(spl, /LatestSample=json_object\("cleared",.cleared.,"expired",.expired./, id);
    assert.ok(spl.indexOf("stats latest(LatestSample)") < spl.indexOf('| where lower(cleared)="false"'), id);
    assert.match(spl, /lower\(expired\)="false"/, id);
    assert.doesNotMatch(spl, /coalesce\(cleared,"false"\)/, id);
  }
  assert.match(search("secure_networking_dc_health_signals_trend"), /signal_id=controller\."\|"/);
});

test("ACI detail and rollup use the same latest non-cleared fault population", () => {
  const rollup = search("network_aci_top_fault_codes");
  const detail = search("network_aci_recent_faults_table");
  const population = (spl) => spl.split("\n| eval LatestSample=")[0];
  assert.equal(population(rollup), population(detail));
  assert.match(rollup, /sourcetype="cisco:dc:aci:class" AND component IN \("faultInst","faultDelegate"\)/);
  assert.match(rollup, /vendor_severity/);
  for (const query of [rollup, detail]) {
    assert.match(query, /stats latest\(LatestSample\).* by controller code dn\n\| eval .*?\n\| where severity IN/);
  }
  assert.match(rollup, /NOT lifecycle IN \("cleared","retaining","soaking-clearing"\)/);
});

test("Command Center examples are searchable, scoped and bounded", () => {
  const examples = [...blocks.keys()].filter((id) => id.startsWith("network_cc_"));
  assert.ok(examples.includes("network_cc_ise_endpoint_history"));
  assert.ok(examples.includes("network_cc_nd_device_security"));
  for (const id of examples) {
    const body = blocks.get(id);
    assert.match(body, /^dispatch_context = splunk-cisco-dashboards$/m, id);
    assert.match(body, /^dispatch_context_force = 1$/m, id);
    assert.match(body, /^search_hidden = 0$/m, id);
    assert.match(search(id), /^`index_\w+` /, id);
    assert.match(search(id), /\| sort 1000 /, id);
    assert.doesNotMatch(search(id), /earliest=|latest=|index=|\|\s*(?:outputlookup|collect|delete)\b/, id);
    for (const field of ["description", "tags", "explanation", "execution_plan", "solution", "related_info"]) {
      assert.match(body, new RegExp("^" + field + " = .+", "m"), id);
    }
  }
});

test("DC chart counts do not inherit a detail page limit", () => {
  for (const [id] of blocks) {
    if (!id.startsWith("dc_workspace_")) continue;
    assert.doesNotMatch(search(id), /\| sort 1000 [^\n]+\n[\s\S]*\| stats /, id);
  }
  assert.match(search("dc_workspace_aci_faults"), /\| sort 1000 /);
});

test("heterogeneous datasets and multivalue records remain correctly scoped", () => {
  assert.match(search("network_dc_nd_compliance_summary"), /dataset=configuration_compliance endpoint_id=compliance_summary/);
  assert.match(search("network_dc_nd_tcam_utilization"), /dataset=policy_cam endpoint_id=tcam_leaf_utilization/);
  assert.match(search("network_dc_nd_microburst_peaks"), /dataset=microbursts endpoint_id=microburst_bursts/);
  assert.match(search("network_dc_nd_microburst_peaks"), /by nd_host fabricName switch interface queue_name peak_timestamp/);
  assert.match(search("network_dc_nd_microburst_peaks"), /worst_peak_vendor_units/);
  const peers = search("network_dc_nd_protocol_peers");
  assert.match(peers, /stats latest\(_raw\) as _raw .* by nd_host fabricName switchName interfaceName\n\| spath .*\n\| mvexpand peer_record/);
  assert.match(peers, /spath input=peer_record path=peerIp output=peer_ip/);
  assert.match(search("network_dc_nd_tcam_utilization"), /if\(capacity>0,.*null\(\)\)/);
  assert.match(search("network_dc_hyperfabric_port_rates"), /isnotnull\(in_bps\) OR isnotnull\(out_bps\)/);
  assert.doesNotMatch(search("network_catalyst_application_inventory"), /sum\(|application:traffic/);
});

test("coverage drilldowns resolve and defaults stay deployment-neutral", () => {
  const coverage = search("network_cisco_dataset_coverage");
  assert.match(coverage, /count as polling_records/);
  assert.match(coverage, /schema_dataset schema_endpoint schema_resource/);
  const targets = blocks.get("network_cisco_dataset_coverage")
    .match(/^drilldown_stanza_ids = (.+)/m)[1].split(",");
  assert.deepEqual(targets, candidates.map(([id]) => id));
  const macros = fs.readFileSync(path.join(root, "default/macros.conf"), "utf8");
  assert.match(macros, /\[index_dc\]\ndefinition = index IN \(\*\)/);
  assert.match(macros, /cisco:dc:hyperfabric:\*/);
  assert.match(macros, /cisco:dc:mds:\*/);
});

test("Ask AI retrieves networking examples from the shipped catalogue", () => {
  const ts = require("typescript");
  const source = fs.readFileSync(path.resolve(__dirname, "../src/main/webapp/common/services/askSearchbase.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const ranking = {};
  new Function("exports", outputText)(ranking);
  const records = [...blocks].map(([id, body]) => {
    const field = (name) => body.match(new RegExp("^" + name + " = (.*)$", "m"))?.[1] || "";
    return {
      id, ownerApp: "splunk-cisco-dashboards", search: search(id), searchName: field("search_name"),
      category: field("category"), subCategory: field("sub_category"), tags: field("tags").split(","),
      description: field("description"), searchHidden: field("search_hidden") === "1",
      searchInternal: field("search_internal") === "1",
    };
  });
  const prompts = {
    sdwan_bgp_peers: "Which SD-WAN edges have BGP peers down?",
    catalyst_interface_state: "Which Catalyst Center interfaces are enabled but down?",
    ise_endpoint_history: "Find the last ISE success before an authentication failure",
    ios_mnemonics: "Show recurring IOS syslog messages",
    meraki_webhooks: "Find Meraki webhook delivery errors",
    nd_device_security: "Which Nexus Dashboard switches have advisories and Live Protect?",
    aci_routing_peers: "Show ACI BGP and OSPF neighbors",
    nexus_sensor_margin: "Which Nexus temperature sensors are near the major threshold?",
    mds_tx_wait: "Which MDS interfaces have transmit wait?",
    hf_port_enablement: "How many Hyperfabric ports are enabled per node?",
    aci_audit: "Show ACI authentication and configuration changes",
    mds_isl: "Show performance for MDS inter-switch links",
    nd_traffic: "Find Nexus Dashboard flow collection by fabric",
    hf_activity: "Show Hyperfabric audit notifications",
    catalyst_applications: "Show Catalyst Center application traffic",
    sdwan_advisory: "Find SD-WAN security advisories by target",
    meraki_api: "Find Meraki API rate limits",
    meraki_power: "Show Meraki switch power module status",
  };
  for (const [key, question] of Object.entries(prompts)) {
    const { examples } = ranking.rankAssistantSearchMatches(records, question);
    const ids = examples.map((example) => example.id);
    assert.ok(ids.includes("network_cc_" + key), question + " matched " + ids.join(", "));
  }
});

test("catalog metadata and investigation links resolve across all providers in this app", () => {
  const field = (block, key) => block.match(new RegExp("^" + key + " = (.+)$", "m"))?.[1].trim();
  const names = new Map([...blocks].map(([id, block]) => [field(block, "search_name"), id]));
  assert.equal(names.size, blocks.size, "search names must resolve uniquely");
  // These counters have no matching route or LSP detail. Churn and SPF are separate signals.
  const standalone = new Set(["network_iosxr_isis_route_count_rib", "network_iosxr_isis_lsp_refresh_status"]);
  for (const [id, block] of blocks) {
    for (const key of ["search_name", "search", "default_viz", "description", "explanation",
      "solution", "related_info", "category", "sub_category", "tags"]) {
      assert.ok(field(block, key), id + " missing " + key);
    }
    assert.equal(field(block, "dispatch_context"), "splunk-cisco-dashboards", id);
    assert.equal(field(block, "dispatch_context_force"), "1", id);
    const legacy = field(block, "drilldown_search_name");
    const ids = field(block, "drilldown_stanza_ids") || field(block, "drilldown_stanza_id");
    const targets = legacy ? [names.get(legacy)] : ids?.split(",").map(t => t.trim()) || [];
    if (field(block, "default_viz") !== "splunk.table" && !standalone.has(id)) {
      assert.ok(targets.length, id + " needs investigation detail");
    }
    assert.equal(new Set(targets).size, targets.length, id);
    assert.ok(targets.length <= 24, id);
    for (const target of targets) {
      assert.ok(target !== id && blocks.has(target), id + " invalid target " + target);
    }
  }
});

test("Meraki ranks before limiting and separates disconnects from failures", () => {
  assert.match(search("secure_networking_meraki_top_ssids_by_auth_failures"), /by ssid\s*\| sort 15 - failures - affected_clients ssid/);
  assert.match(search("secure_networking_meraki_wireless_connectivity_outcome_trend"), /result="failure", "failure".*meraki_event_type="disassociation", "disassociation"/);
});

test('Lateral movement accepts IPv4 and IPv6 sources but not MAC addresses', () => {
  const stanza = blocks.get('security_operations_lateral_movement_identity_network_pivots');
  const filters = [...stanza.matchAll(/source_ip=if\((.*?),source_ip,null\(\)\)/g)];
  assert.equal(filters.length, 2);
  for (const [, predicate] of filters) {
    const patterns = [...predicate.matchAll(/match\(source_ip,"([^"]+)"\)/g)].map(m => new RegExp(m[1].replace(/\\\\/g, '\\')));
    const accepts = value => patterns.some(pattern => pattern.test(value));
    for (const ip of ['10.1.2.3', 'fe80::1', '2001:db8:0:0:0:0:0:1']) assert.ok(accepts(ip), ip);
    for (const other of ['aa:bb:cc:dd:ee:ff', 'AA-BB-CC-DD-EE-FF', 'host1']) assert.ok(!accepts(other), other);
  }
});
