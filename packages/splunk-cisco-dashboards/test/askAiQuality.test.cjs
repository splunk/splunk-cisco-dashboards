"use strict";

const { execFileSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

// Keep Python access-control and provider transport checks in the normal test run.
test("standalone service rejects unauthorized models, redirects and incomplete replies", () => {
  execFileSync("python3", ["-B", path.join(__dirname, "askAiGateway.test.py")], {
    timeout: 15000, stdio: "pipe",
  });
});

// SSNE_TEST_OLLAMA_MODEL=gpt-oss:20b node --test test/askAiToolkit.test.cjs
// Uses synthetic examples and the bundled ISE search, never customer events.
exports.runLocalMatrix = (load, model) => {
  const assert = require("node:assert/strict");
  const { readFileSync } = require("node:fs");
  const target = { provider: "standalone", standaloneId: "ollama:" + model, connection: "" };
  const api = load({ fetch: async (url, init) => {
    assert.ok(url.startsWith("/splunk-cisco-dashboards/scd_ask_ai"));
    if (init.method !== "POST") return Response.json({ models: [target.standaloneId] });
    return Response.json(JSON.parse(execFileSync("python3", ["-B", path.join(__dirname, "askAiGateway.test.py"), "--live-local"],
      { input: init.body, timeout: 56000, encoding: "utf8" })));
  } });
  const cases = [];
  const domains = [
    ["meraki", "network", "serial", "offline"], ["ise", "device", "username", "failed"],
    ["nexus", "fabric", "anomaly", "active"], ["catalyst", "site", "device", "unhealthy"],
    ["sdwan", "transport", "tunnel", "down"], ["thousandeyes", "agent", "test", "failed"],
    ["firewall", "policy", "src_ip", "blocked"], ["auth", "realm", "user_id", "failed"],
    ["splunkops", "host", "sid", "slow"], ["orders", "region", "order_id", "cancelled"],
  ];
  for (const [idx, group, field, state] of domains) {
    const source = `index=${idx} status=${state}`;
    const question = `Using ${source}, count distinct ${field} values by ${group}.`;
    const answer = { search: { title: "Summary", spl: `${source} | stats dc(${field}) as total by ${group}` },
      explanation: `Distinct ${field} counts by ${group}` };
    const prior = [{ question, answer }];
    const count = new RegExp(`(?:dc|distinct_count)\\(${field}\\)`, "i");
    cases.push([question, [], null, [idx, state, count, group]]);
    cases.push([`Instead show the number of events per ${group} every 15 minutes.`, prior, null,
      [idx, state, /span=15m\b/i, /\bcount\b/i, group]]);
    cases.push(["Keep the same filters and distinct count but group by zone instead.", prior, null,
      [idx, state, count, /\bby\s+zone\b/i]]);
    cases.push(["Explain this tile and its output fields.", [], source + " | timechart bins=60 count by " + group,
      ["up to 60", group, "_time", "one series column per retained"]]);
  }
  for (const q of ["How many devices are down?", "Which accounts are affected?", "What is the success rate?",
    "What about latency?", "Which instances are connected?"]) cases.push([q, [], null, []]);
  const catalog = readFileSync(path.join(__dirname, "../src/main/resources/splunk/default/searchbase.conf"), "utf8");
  const ise = catalog.split("[secure_networking_zta_ise_auth_failure_rate_trend]")[1]
    .split("\nsearch = ")[1].split(/(?<!\\)\n/)[0].replace(/\\\n/g, "\n");
  const critical = [
    ["Explain this tile and its output fields.", [], ise, ["up to 60", "Output fields: _time, Bucket Authentications, Bucket Failures, Failure Rate %, WindowAuths, WindowFailures, WindowFailureRatePct.", "(_empty)", "unfilled", "only when its input has no rows"]],
    ["How much memory is Splunk consuming?", [], null, ["_introspection", "PerProcess", "data.pid", "mem_used", "sum("]],
    ["Use index=meraki old_status=online new_status=offline. Which networks had at least 3 distinct serial values go offline in the same 10-minute bucket? Show the bucket, network_id and count.",
      [], null, ["meraki", "online", "offline", "dc(serial)", "network_id", "10m", />=\s*3/]],
    ["Using index=sdwan over the last 7 days chart average loss_percentage by transport.",
      [], null, ["sdwan", "avg(loss_percentage)", "transport", "-7d"]],
    ["Using index=nexus status=active count distinct anomaly_id by fabric.", [], null,
      ["nexus", "active", "anomaly_id", "fabric", "dc("]],
  ];
  for (const [i, [q, prior, spl, expected]] of [...critical, ...cases, ...critical, ...critical].entries()) {
    test(`local model ${i + 1}: ${q}`, { timeout: 60000 }, async () => {
      const answer = await api.askModel(q, [], target, prior, AbortSignal.timeout(60000), spl ?? undefined,
        { workspace: "Lab", range: { earliest: "-24h@h", latest: "now" } });
      const text = spl ? answer.explanation : answer.search?.spl;
      if (!expected.length || spl) assert.equal(answer.search, undefined);
      else assert.ok(api.canValidateDraft(text));
      for (const item of expected) {
        if (typeof item === "string") assert.ok(text.toLowerCase().includes(item.toLowerCase()), item);
        else assert.match(text, item);
      }
    });
  }
};
