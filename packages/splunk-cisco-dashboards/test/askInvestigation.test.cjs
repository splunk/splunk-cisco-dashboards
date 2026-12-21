"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { DOMParser } = require("@xmldom/xmldom");

const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "../src/main/webapp/common/services/askInvestigation.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const signal = new AbortController().signal;
const prompt = "Generate SPL to investigate why node-115 went offline in Cisco ACI fabric sample-east on December 5, 2026. Search for all related faults and events.";
const wrong = { search: { title: "All devices", spl: "index=other earliest=-24h | stats count" }, explanation: "An outage occurred." };
const range = { earliest: "1796446800", latest: "1796533200" };
const source = { searchName: "Device faults", search: 'index=network sourcetype="vendor:aci:class" component=faultInst | stats count' };
function load({ fetch = async () => Response.json({ entry: [] }), query } = {}) {
  const api = {};
  const calls = [];
  const dependencies = {
    "@splunk/splunk-utils/fetch": { getDefaultFetchInit: () => ({ credentials: "include" }) },
    "@splunk/splunk-utils/search": { oneShot: async (params, ns, _, init) => {
      assert.equal(ns.app, "workspace");
      assert.equal(init.credentials, "include");
      calls.push(params);
      return { results: await query(params.search) };
    } },
    "@splunk/splunk-utils/url": { createRESTURL: (route, ns) => {
      assert.deepEqual(ns, route.startsWith("scd_ask_ai?") ? { owner: "nobody", app: "workspace" } : { owner: "-", app: "-" });
      return route;
    } },
    "../lib/constants": { INSIGHTS_APP_ID: "workspace" },
  };
  new Function("exports", "require", "fetch", "DOMParser", code)(api, name => dependencies[name], fetch, DOMParser);
  return { ...api, calls };
}
function query(spl) {
  if (spl.includes("strptime")) return [{ start: range.earliest, end: range.latest }];
  if (spl.startsWith("| tstats")) return [{ index: "network" }];
  return ["dn", "host", "apic_host", "severity", "token", "secret", "x | delete"].map(field => ({ field, values: "PRIVATE" }));
}

test("incident preserves a calendar day, avoids an inferred cause and keeps individual event records", async () => {
  const api = load({ query });
  const scope = api.investigationScope(prompt);
  const e = await api.discover(scope, [source], undefined, signal);
  assert.deepEqual(e.range, range);
  assert.match(api.calls[0].search, /2026-12-05.*2026-12-06/);
  assert.equal(api.calls.length, 3);
  assert.match(api.calls[2].search, /head 100 .*fieldsummary maxvals=1 .*table field/);
  for (const job of api.calls.slice(1)) {
    assert.equal(job.earliest_time, range.earliest);
    assert.equal(job.latest_time, range.latest);
    assert.doesNotMatch(job.search, /node-115|sample-east|component|delete/);
  }
  assert.deepEqual(e.fields, ["dn", "host", "apic_host", "severity"]);
  const result = api.applyScope(wrong, e);
  const spl = result.search.spl;
  assert.match(spl, /index="network".*vendor:aci:class.*earliest=1796446800 latest=1796533200.*"node-115".*"sample-east"/);
  assert.doesNotMatch(spl, /-24h|faultInst|\|\s*(stats|chart|head|dedup)|fabricName=/);
  assert.match(result.explanation, /cannot confirm attribution/);
  assert.doesNotMatch(result.explanation, /outage occurred/);
  const exact = new RegExp(spl.split('(?i)')[1].slice(0, -1), "i");
  assert.ok(exact.test("topology/pod-1/node-115/sys"));
  assert.ok(!exact.test("node-1150") && !exact.test("node-115-b"));
  const mapped = api.applyScope(wrong, { ...e, fields: ["fabricName"] });
  assert.match(mapped.search.spl, /fabricName="sample-east"/);
  assert.doesNotMatch(mapped.explanation, /text match/);
  assert.doesNotMatch(JSON.stringify(e), /PRIVATE|delete/);
});

test("scope changes on explicit follow-ups and does not carry into unrelated questions", () => {
  const api = load();
  const scope = api.investigationScope(prompt);
  const wide = api.investigationScope("Show across all fabrics", scope);
  assert.equal(wide.entity, "node-115");
  assert.equal(wide.day, scope.day);
  assert.equal(wide.filters.fabric, undefined);
  const changed = api.investigationScope("What about node-30 on 2027-01-02?", scope);
  assert.equal(changed.entity, "node-30");
  assert.equal(changed.filters.fabric, "sample-east");
  assert.equal(changed.day, "2027-01-02");
  assert.equal(api.investigationScope("Group by severity", scope).events, false);
  assert.equal(api.investigationScope("Which Meraki networks are down?", scope), undefined);
  assert.equal(api.investigationScope("Use the workspace time", scope).day, undefined);
});

test("shared Simple XML, Studio and saved definitions contribute only bounded source hints", async () => {
  const entry = (name, content, sharing = "app") => ({ name, content, acl: { sharing } });
  const xml = '<dashboard><search><query>index=x sourcetype="vendor:orders:logs" client=PRIVATE</query></search></dashboard>';
  const studio = '<dashboard><definition><![CDATA[{"dataSources":{"d":{"options":{"query":"sourcetype=vendor:orders:charge"}}}}]]></definition></dashboard>';
  const api = load({ query, fetch: async (url, options) => {
    assert.equal(options.credentials, "include");
    return Response.json({ entry: url.startsWith("data/ui/views") ? [
      entry("Classic", { "eai:data": xml }), entry("Studio", { "eai:data": studio }),
      entry("Secret", { "eai:data": xml }, "user"),
    ] : [entry("Shared", { search: "sourcetype=vendor:orders:retry | stats count" }, "global"),
      entry("Off", { search: "sourcetype=vendor:orders:off", disabled: "1" }),
      entry("Private", { search: "sourcetype=vendor:orders:noshare" }, "user")] });
  } });
  const scope = api.investigationScope("Show all events for orders in region west on 12/05/2026");
  const e = await api.discover(scope, [
    { ...source, search: "sourcetype=vendor:orders:hidden", searchHidden: true },
    { ...source, search: "sourcetype=vendor:orders:internal", searchInternal: true },
    { ...source, search: "| makeresults | search sourcetype=vendor:orders:demo" },
  ], undefined, signal);
  assert.deepEqual(e.types.sort(), ["vendor:orders:charge", "vendor:orders:logs", "vendor:orders:retry"]);
  assert.equal(e.sources.length, 3);
  assert.doesNotMatch(JSON.stringify(e), /PRIVATE|Secret|Private|demo/);
  assert.deepEqual(api.dashboardQueries('<!DOCTYPE unsafe><query>hidden</query>'), []);
  const result = api.applyScope(wrong, { ...e, fields: ["region"] });
  assert.match(result.search.spl, /region="west"/);
  assert.doesNotMatch(result.search.spl, /aci|node-115|stats/);
});

test("denied, cancelled and invalid time lookups cannot fall back to the last 24 hours", async () => {
  const api = load({ query: async () => { throw new Error("Forbidden"); } });
  for (const q of [prompt, "All events on 2026-02-30"]) {
    const e = await api.discover(api.investigationScope(q), [source], undefined, signal);
    assert.ok(e.problem);
    assert.equal(api.applyScope(wrong, e).search, undefined);
  }
  assert.equal(api.calls.length, 1);
  await assert.rejects(api.discover(api.investigationScope(prompt), [source], undefined, AbortSignal.abort()), /abort/i);
});

test("explicit non-network source stays scoped during discovery failure and unknown filters are not dropped", async () => {
  const api = load({ query: () => { throw new Error("Denied"); }, fetch: async () => new Response(null, { status: 403 }) });
  const scope = api.investigationScope("Show all logs index=payments status=denied");
  const e = await api.discover(scope, [], undefined, signal);
  assert.equal(e.notes.length, 3);
  const result = api.applyScope(wrong, e);
  assert.match(result.search.spl, /index="payments".*status="denied"/);
  assert.doesNotMatch(result.search.spl, /index=\*|stats/);
  assert.equal(api.applyScope(wrong, { ...e, scope: { ...scope, events: false } }).search, undefined);
});

test("a controller supplied by the user replaces the unconfirmed text filter and keeps day and device", async () => {
  const api = load({ query });
  const mapped = api.investigationScope("Use apic_host=ctrl-9", api.investigationScope(prompt));
  const e = await api.discover(mapped, [source], undefined, signal);
  const draft = api.applyScope(wrong, e);
  assert.match(draft.search.spl, /earliest=1796446800.*node-115.*apic_host="ctrl-9"/);
  assert.doesNotMatch(draft.search.spl, /sample-east/);
});

test("wildcard sources and ambiguous date ranges never trigger automatic field sampling", async () => {
  const api = load({ query });
  for (const q of ["Show all events index=*", "Show all logs from 2026-02-02 to 2026-02-03"]) {
    const result = await api.discover(api.investigationScope(q), [source], undefined, signal);
    assert.ok(result.problem);
  }
  assert.equal(api.calls.length, 0);
});

test("calendar boundaries are resolved independently over a short DST day, and conflicting repairs are rejected", async () => {
  const api = load({ query: spl => {
    assert.match(spl, /2026-03-08.*2026-03-09/);
    return [{ start: "1772946000", end: "1773028800" }];
  } });
  const e = await api.discover(api.investigationScope("Count checkouts on March 8, 2026"), [], undefined, signal);
  assert.equal(e.range.latest - e.range.earliest, 23 * 3600);
  assert.equal(api.applyScope(wrong, e).search, undefined);
  const result = api.applyScope({ ...wrong, search: { title: "Total", spl: "index=web | stats count" } }, e);
  assert.match(result.search.spl, /index=web earliest=1772946000 latest=1773028800 \| stats count/);
});

test("discovery accepts IN lists, rejects tokens, and does not confuse definitions with live fields", async () => {
  const api = load({ query: () => [] });
  const e = await api.discover(api.investigationScope("Show all logs for payroll site london"), [
    { searchName: "Pay", search: 'sourcetype IN ("app:payroll:run","app:payroll:audit")' },
    { searchName: "Tokens", search: 'sourcetype=app:payroll:bad value=$bad$' },
  ], undefined, signal);
  assert.deepEqual(e.types, ["app:payroll:run", "app:payroll:audit"]);
  assert.equal(e.fields.length, 0);
  assert.equal(api.calls.length, 1);
  assert.ok(e.notes.length);
});

test("switching from a device incident to a new source resets the prior entity, time and filters", async () => {
  const api = load({ query });
  const prior = api.investigationScope("Use apic_host=ctrl-9", api.investigationScope(prompt));
  const next = api.investigationScope("Show all logs for index=payments status=denied", prior);
  assert.deepEqual(next.filters, { index: "payments", status: "denied" });
  assert.equal(next.entity, undefined);
  assert.equal(next.day, undefined);
  const recent = api.investigationScope("Now show the last 2 hours", prior);
  const e = await api.discover(recent, [source], undefined, signal);
  assert.equal(e.range.earliest, "-2h");
  assert.match(api.applyScope(wrong, e).search.spl, /earliest=-2h latest=now.*node-115/);
});

test("only populated field names are sampled and incomplete discovery keeps the broad source", async () => {
  for (const [pairs, expected] of [
    [[{ index: "network" }, { index: "dc" }, { index: "dc" }], 'index IN ("network", "dc")'],
    [Array(30).fill({ index: "dc" }), "index=*"],
    [Array.from({ length: 13 }, (_, i) => ({ index: "idx" + i })), "index=*"],
    [[{ index: "ok" }, { index: "invalid index" }], "index=*"],
  ]) {
    const api = load({ query: spl => spl.startsWith("| tstats") ? pairs : query(spl) });
    const e = await api.discover(api.investigationScope(prompt), [source], undefined, signal);
    const sample = api.calls[2].search;
    assert.ok(sample.startsWith('search ' + expected + ' (sourcetype="vendor:aci:class")'));
    assert.match(sample, /fieldsummary maxvals=1 \| where count>0 \| table field \| head 120$/);
    const result = api.applyScope({ suggestedFields: ["fake", "severity", "dn"] }, e);
    assert.match(result.explanation, /Suggested fields to inspect include dn, apic_host, severity\./);
    assert.match(result.explanation, /Use apic_host=/);
    assert.doesNotMatch(result.search.spl, /fabric_name=|apic_host=/);
    assert.equal(Boolean(e.sampledAt), expected !== "index=*");
  }
});

test("one dated investigation can reuse metadata without reusing its filters or extending its lifetime", async () => {
  const api = load({ query });
  const scope = api.investigationScope(prompt);
  const lookup = (next, prev) => api.discover(next, [source], undefined, signal, prev);
  const e = await lookup(scope);
  const next = api.investigationScope("Show across all fabrics", scope);
  const fresh = await lookup(next, e);
  assert.equal(api.calls.length, 3);
  assert.equal(fresh.sampledAt, e.sampledAt);
  assert.doesNotMatch(api.eventSearch(fresh).search.spl, /sample-east/);
  assert.match(api.eventSearch(e).search.spl, /sample-east/);
  await assert.rejects(api.discover(next, [source], undefined, AbortSignal.abort(), e), /abort/i);
  await lookup(next, { ...e, sampledAt: Date.now() - 61000 });
  await lookup({ ...next, day: "2026-12-06" }, e);
  await lookup({ ...next, filters: { index: "other" } }, e);
  await lookup({ ...next, filters: { sourcetype: "another" } }, e);
  await lookup({ ...next, topic: "other aci" }, e);
  assert.equal(api.calls.length, 18);
  const moving = await lookup({ ...next, day: undefined, relative: "-1h" }, e);
  assert.equal(moving.sampledAt, undefined);
  assert.equal(api.calls.length, 20);
});

test("controller mapping hints use sampled names and preserve explicitly named fabric fields", () => {
  const api = load();
  const scope = api.investigationScope(prompt);
  const e = { scope, fields: ["controller_host", "object_path"], types: ["vendor:aci:fault"], indexes: ["dc"] };
  assert.match(api.eventSearch(e).explanation, /Use controller_host=/);
  assert.doesNotMatch(api.eventSearch({ ...e, fields: [] }).explanation, /apic_host/);
  const mapped = api.investigationScope("Use controller_host=edge-2", scope);
  assert.deepEqual(mapped.filters, { controller_host: "edge-2" });
  const explicit = api.investigationScope("Show all events for index=dc fabric=site-4");
  assert.deepEqual(api.investigationScope("Use apic_host=edge-2", explicit).filters,
    { index: "dc", fabric: "site-4", apic_host: "edge-2" });
});

test("MCP suggestions are scoped, optional and never restrict the event search", async () => {
  for (const available of [true, false]) {
    const urls = [];
    const api = load({ query, fetch: async url => {
      if (!url.startsWith("scd_ask_ai?")) return Response.json({ entry: [] });
      urls.push(url);
      if (!available) throw new Error("timeout");
      return Response.json({ hints: ["payment:log", "bad | delete"] });
    } });
    const e = await api.discover(api.investigationScope("Show all logs index=payments status=denied"), [], range, signal);
    assert.equal(urls.length, 1);
    assert.deepEqual(Object.fromEntries(new URLSearchParams(urls[0].split("?")[1])),
      { source_hints: "1", index: "payments", ...range });
    assert.deepEqual(e.sourceHints, available ? ["payment:log"] : undefined);
    assert.doesNotMatch(api.applyScope(wrong, e).search.spl, /sourcetype|payment:log/);
    await api.discover(api.investigationScope("Show all logs index=payments sourcetype=card"), [], range, signal);
    assert.equal(urls.length, 1);
  }
});

test("pinned source and controller narrow a dated event search without executing pasted SPL", async () => {
  const api = load({ query });
  const clues = 'index=network\nsourcetype="vendor:aci:class"\napic_host=ctrl-9\nindex=other | stats count\nearliest=-90d\nindex=*';
  let scope = api.investigationScope(prompt, undefined, clues);
  for (let i = 0; i < 12; i++) scope = api.investigationScope("Keep all events", scope, clues);
  const e = await api.discover(scope, [source], undefined, signal);
  const spl = api.applyScope(wrong, e).search.spl;
  assert.match(spl, /index="network".*vendor:aci:class.*earliest=1796446800 latest=1796533200.*node-115.*apic_host="ctrl-9"/);
  assert.doesNotMatch(spl, /other|stats count|sample-east|-90d/);
  assert.equal(api.investigationScope("Use index=explicit", scope, clues).filters.index, "explicit");
  const wide = api.investigationScope("Show across all fabrics", scope, clues);
  assert.deepEqual(api.investigationScope("Keep all events", wide, clues).filters,
    {index: "network", sourcetype: "vendor:aci:class"});
  const edited = api.investigationScope("Keep all events", scope, "index=next");
  assert.deepEqual(edited.filters, { fabric: "sample-east", index: "next" });
  assert.deepEqual(api.investigationScope("Show across all fabrics", edited, "").filters, {});
});
