"use strict";

const assert = require("node:assert/strict");
const { createHash, webcrypto } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const source = readFileSync(path.resolve(__dirname, "../src/main/webapp/common/services/askAiToolkit.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});
function requestData(prompt) {
  const lines = prompt.split("\n");
  const data = lines.find((line) => line.startsWith('{"question":'));
  assert.ok(data, "Missing request payload");
  assert.ok(lines.indexOf(data) < lines.length - 1, "The output format should follow the request payload");
  return JSON.parse(data);
}

const gatewayCode = ts.transpileModule(
  readFileSync(path.resolve(__dirname, "../src/main/webapp/common/services/standaloneGateway.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

function load({ fetch, protocol = "https:", oneShot, catalogue = [], username = "codex" } = {}) {
  const service = {};
  const imports = {
    "@splunk/splunk-utils/fetch": { getDefaultFetchInit: () => ({ credentials: "include" }) },
    "@splunk/splunk-utils/search": {
      oneShot,
      addLeadingSearchCommand: (spl) => /^search\s|^\|/i.test(spl) ? spl : `search ${spl}`,
    },
    "@splunk/splunk-utils/url": {
      createRESTURL: (route, ns) => `/${ns?.app ?? "system"}/${route}`,
    },
    "crypto-js/md5": require("crypto-js/md5"),
    "../lib/constants": { INSIGHTS_APP_ID: "splunk-cisco-dashboards" },
    "../lib/splunk": { getCurrentSplunkUsername: async () => username },
    "./searchbaseCatalogue": {
      clearSearchbaseCache() {},
      getSearchbaseCatalogue: async () => catalogue,
    },
  };
  const gateway = {};
  imports["./standaloneGateway"] = gateway;
  new Function("exports", "require", "fetch", "window", gatewayCode)(gateway, (id) => imports[id], fetch, { location: { protocol } });
  service.gateway = gateway;
  new Function("exports", "require", "fetch", "crypto", outputText)(service, (id) => imports[id], fetch, webcrypto);
  return service;
}

test("encodes UTF-8 user and catalog text as a single data field in a one-row Toolkit search", () => {
  const { buildModelSearch } = load();
  const input = '日本 " | delete\n\x60macro\x60 {example} invalid\r\n';
  const spl = buildModelSearch(input, "Approved Model");
  assert.equal(decodeURIComponent(spl.match(/urldecode\("([^"]+)"\)/)[1]), input);
  assert.match(spl, /\| ai prompt="\{scd_prompt\}" connection="Approved Model"/);
  assert.equal(spl.includes("delete"), false);
  assert.throws(() => buildModelSearch(input, 'connection" | delete'), /valid AI Toolkit/);
});

test("model availability requires enabled settings and permission to execute the Toolkit command", async () => {
  for (const capabilities of [[], ["apply_ai_commander_command"]]) {
    const { getAskAiSettings } = load({ fetch: async (url) => ({
      ok: true,
      json: async () => ({ entry: [{
        content: url.includes("current-context") ? { capabilities } : { enabled: "1", connection: "approved" },
        acl: { can_write: "1" },
      }] }),
    }) });
    assert.deepEqual(await getAskAiSettings(), {
      enabled: true, connection: "approved", writable: true, canUseModel: capabilities.length > 0,
      provider: "toolkit", standaloneId: "", canUseToolkit: capabilities.length > 0,
    });
  }
});

test("data questions request new SPL while explicit find and explain keep their own intent", async () => {
  const example = { id: "device", ownerApp: "demo", searchName: "Device health",
    description: "", search: "index=devices | stats count" };
  const prompts = [];
  const { askAiIntent, askModel } = load({ oneShot: async ({ search }) => {
    prompts.push(decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]));
    return { results: [{ ai_result_1: '{"explanation":"Device health","citation":1}' }] };
  } });
  const signal = new AbortController().signal;
  assert.equal(askAiIntent("Which sites have the most packet loss?"), "draft");
  assert.equal(askAiIntent("Explain this search"), "explain");
  assert.equal((await askModel("Which sites have the most packet loss?", [example], "approved", [], signal)).source, undefined);
  assert.match(prompts[0], /Create a new read-only SPL draft/);
  assert.deepEqual((await askModel("Find a search for device health", [example], "approved", [], signal)).source,
    { ownerApp: "demo", id: "device" });
  assert.match(prompts[1], /Find an existing search/);
});

test("Nexus configuration counts use only the signed-in product account list", async () => {
  const signal = new AbortController().signal;
  const { isNexusAccountCountQuestion, draftNexusAccountCount, canValidateDraft } = load({
    fetch: async (url, options) => {
      assert.match(url, /^\/cisco_dc_networking_app_for_splunk\/cisco_dc_nd_account_list\?/);
      assert.equal(options.credentials, "include");
      assert.equal(options.signal, signal);
      return { ok: true, json: async () => ({ entry: [
        { name: "alpha" }, { name: "beta" }, { name: "alpha" },
      ] }) };
    },
  });
  for (const query of ["How many Nexus Dashboards I have configured?", "How many Nexus Dashboards are connected?"]) {
    assert.equal(isNexusAccountCountQuestion(query), true);
  }
  for (const query of ["How many Nexus Dashboard anomalies?", "How many Nexus Dashboards are reachable?", "Find a search for Nexus Dashboard accounts"]) {
    assert.equal(isNexusAccountCountQuestion(query), false);
  }
  const answer = await draftNexusAccountCount(signal);
  assert.match(answer.explanation, /2 configured Nexus Dashboard accounts/);
  assert.match(answer.search.spl, /splunk_server=local count=0 strict=true\n\| eval account=trim\(title\) \| stats dc\(account\)/);
  assert.equal(canValidateDraft(answer.search.spl), true);
  assert.equal(canValidateDraft(answer.search.spl.replace("splunk_server=local", "splunk_server=*")), false);
  await assert.rejects(load({ fetch: async () => ({ ok: false }) }).draftNexusAccountCount(signal), /account list is unavailable/);
});

test("drafting uses the configured Toolkit app and bounded, citable Searchbase examples", async () => {
  let request;
  const { askModel } = load({ oneShot: async (...args) => {
    request = args;
    return { results: [{ ai_result_1: JSON.stringify({
      explanation: "Use the device-health search.", citation: 1,
      draft: { title: "Health by device", spl: "index=devices | stats count by device" },
    }) }] };
  } });
  const example = { id: "device", ownerApp: "other-app", searchName: "Device health",
    description: "<b>Device health</b>", search: "index=devices | stats count by device", rawEvents: ["private event"] };
  const signal = new AbortController().signal;
  const answer = await askModel("Break it down by device", [example], "approved", [
    { question: "What do I have for Catalyst Center?", answer: { explanation: "What should I look at?" } },
    { question: "Device health", answer: { explanation: "Prior answer" } },
  ], signal);
  assert.deepEqual(answer.source, { id: "device", ownerApp: "other-app" });
  assert.equal(answer.search.title, "Health by device");
  assert.equal(request[1].app, "Splunk_ML_Toolkit");
  assert.equal(request[3].signal, signal);
  const prompt = decodeURIComponent(request[0].search.match(/urldecode\("([^"]+)"\)/)[1]);
  assert.match(prompt, /Prior answer/);
  assert.match(prompt, /What should I look at\?/);
  assert.match(prompt, /stats count by device/);
  assert.doesNotMatch(prompt, /private event/);
});

test("long conversations keep the latest clarification and draft within the prompt limit", async () => {
  let prompt;
  const { askModel } = load({ oneShot: async ({ search }) => {
    prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    return { results: [{ ai_result_1: '{"explanation":"Updated the SPL."}' }] };
  } });
  const escaped = '"'.repeat(1000);
  const examples = Array.from({ length: 5 }, () => ({
    searchName: escaped, description: escaped, search: escaped,
  }));
  const conversation = [
    { question: "Old topic", answer: { explanation: "Old answer" } },
    { question: escaped, answer: { explanation: escaped } },
    { question: escaped, answer: {
      explanation: escaped, search: { title: "Device counts", spl: "index=devices | stats count" },
    } },
    { question: "Which time bucket?", answer: { explanation: "By day." } },
  ];
  await askModel("Break it down by site", examples, "approved", conversation, new AbortController().signal);
  const sent = requestData(prompt);
  assert.ok(prompt.length <= 14000);
  assert.ok(sent.examples.length > 0 && sent.examples.length < examples.length);
  assert.equal(sent.conversation.length, 4);
  assert.deepEqual(sent.conversation[3], { question: "Which time bucket?", answer: "By day." });
  assert.equal(sent.lastDraft, "index=devices | stats count");
});

test("explaining an earlier draft uses its exact SPL and returns only an explanation", async () => {
  let sent;
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    sent = requestData(prompt);
    return { results: [{ ai_result_1: JSON.stringify({
      explanation: "The selected draft counts failures.", citation: 1,
      draft: { title: "Unrequested replacement", spl: "index=other | stats count" },
    }) }] };
  } });
  const selected = `index=devices action=failure | eval note="${"a".repeat(2500)}" | stats count`;
  const answer = await askModel("Explain this draft", [{
    id: "other", ownerApp: "demo", searchName: "Another search", description: "", search: "index=other",
  }], "approved", [{
    question: "Draft a different search",
    answer: { explanation: "A more recent draft.", search: { title: "Newer draft", spl: "index=newer" } },
  }], new AbortController().signal, selected);
  assert.equal(sent.selectedSpl, selected);
  assert.equal(sent.lastDraft, undefined);
  assert.deepEqual(sent.examples, []);
  assert.deepEqual(answer, { explanation: "The initial event search matches index=devices action=failure. The selected draft counts failures." });
});

test("a general introspection request does not inherit the Splunk process memory recipe", async () => {
  const prompts = [];
  const { askModel } = load({ oneShot: async ({search}) => {
    prompts.push(decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]));
    return {results: [{ai_result_1: '{"explanation":"Which component?"}'}]};
  }});
  for (const question of ['Count introspection events by component', 'How much memory is Splunk consuming?']) {
    await askModel(question, [], "approved", [], new AbortController().signal);
  }
  assert.match(prompts[0], /index=_introspection and the component field/);
  assert.match(prompts[0], /A sourcetype is optional/);
  assert.match(prompts[0], /ordinary event search with stats/);
  assert.doesNotMatch(prompts[0], /sourcetype=splunk_resource_usage/);
  assert.match(prompts[1], /component=PerProcess/);
});

test("a model's overbroad draft description is replaced using the complete returned SPL", async () => {
  const spl = 'index=_introspection sourcetype=splunk_resource_usage | stats count AS event_count BY component';
  const { askModel } = load({oneShot: async () => ({results: [{ai_result_1: JSON.stringify({
    explanation: 'Counts all introspection events.', draft: {title: 'Event counts', spl},
  })}]})});
  const answer = await askModel("Count introspection events", [], "approved", [], new AbortController().signal);
  assert.equal(answer.search.spl, spl);
  assert.equal(answer.explanation, 'Counts events matching index=_introspection sourcetype=splunk_resource_usage. Groups the matching events by component and returns component and event_count. Events missing a grouping field are excluded.');
});

test("revised stats, output aliases, predicates and non-count measurements come from the displayed SPL", async () => {
  const {askModel, explainSimpleStats} = load();
  const selected = 'search index=ops (host=A OR host=B) status!=200 | stats avg(duration) AS mean_duration BY host, status';
  assert.equal((await askModel("Explain this draft", [], "approved", [], new AbortController().signal, selected)).explanation,
    'Calculates avg(duration) for events matching index=ops (host=A OR host=B) status!=200. Groups the matching events by host, status and returns host, status and mean_duration. Events missing a grouping field are excluded.');
  assert.equal(explainSimpleStats('index=_introspection | stats count'), 'Counts events matching index=_introspection. Returns the result in the count field.');
  for (const complex of ['index=a | stats count by x | where count>5', 'index=a | stats count(x) by y',
    'index=a | stats avg(size) max(size) by host', '| inputlookup inventory | stats count', 'index=a | append [search index=b] | stats count']) {
    assert.equal(explainSimpleStats(complex), undefined);
  }
});

test("a complex query with a missing source restriction cannot repeat an unsupported all-events claim", async () => {
  const {askModel} = load({oneShot: async () => ({results: [{ai_result_1: JSON.stringify({
    explanation: 'Reports all introspection events by component.',
  })}]})});
  const selected = 'index=_introspection sourcetype=splunk_resource_usage | stats count by component | where count>5';
  const answer = await askModel("Explain this draft", [], "approved", [], new AbortController().signal, selected);
  assert.match(answer.explanation, /index=_introspection sourcetype=splunk_resource_usage/);
  assert.match(answer.explanation, /stats count by component \| where count>5/);
  assert.doesNotMatch(answer.explanation, /all introspection events/i);
});

test("split timechart explanations receive the result shape and exact query", async () => {
  const spl = 'index=wan | timechart avg(loss) as avg_loss_pct by local_color';
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    assert.match(prompt, /one series column per retained split value/);
    assert.match(prompt, /Later commands can reshape these columns/);
    assert.match(prompt, /chooses the bucket width automatically/);
    assert.match(prompt, /without example values unless those values are supplied/);
    assert.equal(requestData(prompt).selectedSpl, spl);
    return { results: [{ ai_result_1: '{"explanation":"One series per transport color."}' }] };
  } });
  await askModel("Explain this search", [], "approved", [], new AbortController().signal, spl);
});

test("draft links and save reject write commands and unverified nested SPL", () => {
  const { canValidateDraft } = load();
  assert.equal(canValidateDraft('index=devices | eval note="literal | outputlookup" | stats count by device'), true);
  for (const draft of [
    "| delete", "index=devices | outputlookup results.csv", "index=devices [| savedsearch unknown]",
    "index=devices \x60unknown\x60", "index=devices | lookup myLookup ip", "index=devices | unknown",
  ]) assert.equal(canValidateDraft(draft), false, draft);
});

test("validating a leading index macro freezes a plain configured index filter", async () => {
  const spl = '`index_dc` sourcetype="cisco:dc:nd:anomalies" | stats count';
  const signal = new AbortController().signal;
  const requests = [];
  const validated = await load({ fetch: async (url, init) => {
    requests.push(init);
    if (url.includes("conf-macros/index_dc")) {
      return { ok: true, json: async () => ({ entry: [{ content: { definition: "index IN (cisco_nd, net_ops)", iseval: "0" } }] }) };
    }
    assert.match(url, /search\/v2\/parser$/);
    return { ok: true };
  } }).validateDraft(spl, signal);
  assert.equal(validated, 'index IN (cisco_nd, net_ops) sourcetype="cisco:dc:nd:anomalies" | stats count');
  assert.equal(requests[1].body.get("q"), "search " + validated);
  assert.equal(requests[1].body.get("parse_only"), "true");
  let calls = 0;
  await assert.rejects(load({ fetch: async () => {
    calls += 1;
    return { ok: true, json: async () => ({ entry: [{ content: { definition: "index=devices | outputlookup other.csv", iseval: "0" } }] }) };
  } }).validateDraft(spl, signal), /not a plain index filter/);
  assert.equal(calls, 1);
});

test("Ask AI stanza IDs include UTC time and distinguish drafts made in the same second", () => {
  const { createAskAiDraftId } = load();
  const now = new Date("2026-11-24T10:30:42.123-05:00");
  const first = createAskAiDraftId(now);
  const second = createAskAiDraftId(now);
  assert.match(first, /^ask_ai_20261124T153042Z_[a-f0-9]{24}$/);
  assert.match(second, /^ask_ai_20261124T153042Z_[a-f0-9]{24}$/);
  assert.notEqual(first, second);
});

function savedRecord(id, draft) {
  const app = "splunk-cisco-dashboards";
  return {
    id, ownerApp: app, catalogueApp: app, dispatchContext: app, dispatchContextForce: true, explicitOwnerContext: true,
    searchName: draft.title, search: `search ${draft.spl}`,
  };
}

test("saving a reviewed draft parses it without execution and recovers an existing matching stanza on retry", async () => {
  const calls = [];
  const draft = { title: "Device counts", spl: "index=devices | stats count" };
  const id = load().createAskAiDraftId(new Date("2026-11-24T15:30:42Z"));
  const catalogue = [savedRecord(id, draft)];
  const { saveDraftToSearchbase } = load({ catalogue, fetch: async (url, options) => {
    calls.push({ url, options });
    return { ok: url.endsWith("search/v2/parser"), status: 400 };
  } });
  const metadata = {
    description: "Count by device. <script>example</script> & review",
    category: "Compliance and Auditing", subCategory: "Search", tags: "Ask AI, AI Defense, Ask AI",
  };
  const writes = [];
  assert.equal(await saveDraftToSearchbase(draft, id, metadata, new AbortController().signal,
    (spl) => writes.push(spl)), catalogue[0]);
  assert.deepEqual(writes, [draft.spl]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.body.get("parse_only"), "true");
  assert.match(calls[1].url, /^\/splunk-cisco-dashboards\/configs\/conf-searchbase/);
  const saved = calls[1].options.body;
  assert.equal(saved.get("name"), id);
  assert.equal(saved.get("search_name"), draft.title);
  assert.equal(saved.get("search"), catalogue[0].search);
  assert.equal(saved.get("search_author"), "codex");
  assert.equal(saved.get("updated_author"), "codex");
  assert.equal(saved.get("search_origin"), "custom");
  assert.equal(saved.get("dispatch_context"), "splunk-cisco-dashboards");
  assert.equal(saved.get("dispatch_context_force"), "1");
  assert.equal(saved.get("category"), "Compliance and Auditing");
  assert.equal(saved.get("sub_category"), "Search");
  assert.equal(saved.get("tags"), "Ask AI, AI Defense");
  assert.equal(saved.get("description"), "<p>Count by device. &lt;script&gt;example&lt;/script&gt; &amp; review</p>");
  assert.match(saved.get("date_created"), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(saved.get("date_updated"), saved.get("date_created"));
  const quid = createHash("md5").update(draft.title + catalogue[0].search).digest("hex").toUpperCase();
  assert.equal(saved.get("quid"), quid);
  await assert.rejects(saveDraftToSearchbase({ ...draft, title: "Different title" }, id,
    metadata, new AbortController().signal), /could not confirm the saved search/);
});

test("Ask AI settings default off, use administrator write access, and reload with the app", () => {
  const resources = path.resolve(__dirname, "../src/main/resources/splunk");
  assert.match(readFileSync(path.join(resources, "default/ask_ai.conf"), "utf8"), /^enabled = 0$/m);
  assert.match(readFileSync(path.join(resources, "default/app.conf"), "utf8"), /^reload\.ask_ai = simple$/m);
  assert.match(readFileSync(path.join(resources, "metadata/default.meta"), "utf8"),
    /\[ask_ai\]\naccess = read : \[ \* \], write : \[ admin, sc_admin \]/);
});

test("a plain-language clarification stays visible without draft or citation actions", async () => {
  const text = "I don’t have a Meraki-specific example. Which field contains the device status?";
  const { askModel } = load({ oneShot: async () => ({ results: [{ ai_result_1: text }] }) });
  assert.deepEqual(await askModel("Meraki offline devices", [], "approved", [], new AbortController().signal),
    { explanation: text });
});

test("Toolkit error result rows and partial structured drafts are not displayed as answers", async () => {
  for (const [text, expected] of [
    ["Request to the LLM has failed. Please check the provided Connection Management configuration settings.", /request failed/],
    ['{"explanation":"Check your records","draft":', /incomplete structured output/],
  ]) {
    const { askModel } = load({ oneShot: async () => ({ results: [{ ai_result_1: text }] }) });
    await assert.rejects(askModel("Meraki offline devices", [], "approved", [], new AbortController().signal), expected);
  }
});

test("draft saves use complete defaults without a reference and require a signed-in author", async () => {
  const draft = { title: "Device counts", spl: "index=devices | stats count" };
  const catalogue = [savedRecord("ask_ai_test", draft)];
  let saved;
  const fetch = async (url, options) => {
    if (url.includes("conf-searchbase")) saved = options.body;
    return { ok: true };
  };
  await load({ catalogue, fetch }).saveDraftToSearchbase(draft, "ask_ai_test", { description: "" }, new AbortController().signal);
  assert.equal(saved.get("category"), "Custom");
  assert.equal(saved.get("sub_category"), "Search");
  assert.equal(saved.get("tags"), "Ask AI");
  assert.equal(saved.get("description"), "<p>Device counts</p>");

  // A successful POST alone cannot confirm discoverability in the default app filter.
  for (const mismatch of [{ explicitOwnerContext: false }, { dispatchContextForce: false }, { ownerApp: "searchbase" }, { dispatchContext: "searchbase" }]) {
    const wrong = { ...catalogue[0], ...mismatch };
    await assert.rejects(load({ catalogue: [wrong], fetch }).saveDraftToSearchbase(draft, "ask_ai_test",
      { description: "" }, new AbortController().signal), /could not confirm/);
  }
  catalogue[0].catalogueApp = "searchbase";
  await assert.rejects(load({ catalogue, fetch }).saveDraftToSearchbase(draft, "ask_ai_test",
    { description: "" }, new AbortController().signal), /could not confirm/);

  await assert.rejects(load({ username: "", fetch: async () => assert.fail("No save without an author") })
    .saveDraftToSearchbase(draft, "ask_ai_test", { description: "" }, new AbortController().signal), /signed-in author/);
});

test("manual review parses the displayed macro draft before writing and never dispatches it", async () => {
  const draft = { title: "Reviewed macro", spl: "index=example `custom_filter` | stats count" };
  const id = "ask_ai_review_test";
  const catalogue = [savedRecord(id, draft)];
  const calls = [];
  const api = load({ catalogue, fetch: async (url, options) => {
    calls.push({ url, body: options.body });
    return { ok: true };
  } });
  const signal = new AbortController().signal;
  await assert.rejects(api.saveDraftToSearchbase(draft, id, { description: "" }, signal), /manual review/);
  assert.equal(calls.length, 0);
  assert.equal(await api.saveDraftToSearchbase(draft, id, { description: "", manuallyReviewed: true }, signal), catalogue[0]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.get("parse_only"), "true");
  assert.equal(calls[1].body.get("search"), catalogue[0].search);
});

test("makeresults explanations ground the initial timestamp and final projection on both turns", async () => {
  const spl = "| makeresults count=3 | eval sample=42 | table sample";
  const question = "What does this SPL return?";
  const first = question + "\n" + spl;
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    assert.match(prompt, /_time set to the search run time/);
    assert.match(prompt, /table displays only its selected fields/);
    assert.equal(requestData(prompt).selectedSpl, spl);
    return { results: [{ ai_result_1: '{"explanation":"Three rows with sample=42."}' }] };
  } });
  const signal = new AbortController().signal;
  const answer = await askModel(first, [], "approved", [], signal);
  await askModel(question, [], "approved", [{ question: first, answer }], signal);
});

test("SPL output questions use supplied SPL and preserve it for a repeated question", async () => {
  const spl = "index=wan | timechart count by site";
  const question = "What does this SPL return?";
  const answer = { explanation: "The wan search returns one series per site." };
  const { askModel, askAiIntent } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    const payload = requestData(prompt);
    assert.equal(payload.selectedSpl, spl);
    assert.deepEqual(payload.examples, []);
    return { results: [{ ai_result_1: JSON.stringify({ ...answer, citation: 1 }) }] };
  } });
  const signal = new AbortController().signal;
  const first = question + "\n```spl\n" + spl + "\n```";
  assert.equal(askAiIntent(question), "explain");
  const firstReply = await askModel(first, [], "approved", [], signal);
  assert.match(firstReply.explanation, /one series column per retained site value/);
  assert.match(firstReply.explanation, /index=wan/);
  assert.equal(firstReply.search, undefined);
  assert.deepEqual(await askModel(question, [], "approved", [{ question: first, answer: firstReply }], signal), firstReply);
  assert.deepEqual(await askModel(question, [], "approved", [], signal),
    { explanation: "Paste the SPL you would like me to explain." });
});

test("follow-up time ranges stay in the question and the most recent recommendation supplies exact SPL", async () => {
  const draft = "index=devices | timechart count by site";
  const saved = "index=wan | timechart avg(loss) by transport";
  const payloads = [];
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    payloads.push(requestData(prompt));
    return { results: [{ ai_result_1: '{"explanation":"One series per group."}' }] };
  } });
  const signal = new AbortController().signal;
  const history = [{ question: "Draft a search", answer: { explanation: "", search: { title: "Device events", spl: draft } } }];
  const qualified = "What does this SPL return in the last 24 hours?";
  await askModel(qualified, [], "approved", history, signal);
  assert.equal(payloads[0].question, qualified);
  assert.equal(payloads[0].selectedSpl, draft);
  history.push({ question: "Find a WAN search", recommendation: { search: saved },
    answer: { explanation: "WAN loss", source: { id: "loss", ownerApp: "network" } } });
  for (const question of ["What does this SPL return?", "Explain the recommended search"]) {
    await askModel(question, [], "approved", history, signal);
    assert.equal(payloads.at(-1).selectedSpl, saved);
  }
  await askModel(qualified + "\n" + draft, [], "approved", history, signal);
  assert.equal(payloads.at(-1).selectedSpl, draft);
  assert.match((await askModel(qualified, [], "approved", [], signal)).explanation, /Paste the SPL/);
});

const toolkit = { provider: "toolkit", connection: "approved", standaloneId: "" };
const standalone = { provider: "standalone", connection: "do-not-use", standaloneId: "ollama:team:1" };
const signal = () => new AbortController().signal;
const access = { models: ["ollama:team:1"] };
const completion = (content) => Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] });
const rejectingParser = () => Response.json({ messages: [{ type: "FATAL", text: "private parser details" }] }, { status: 400 });
const original = { explanation: "Before", search: { title: "Devices", spl: "index=devices | stats count(" } };
const corrected = { spl: "index=devices | stats count", explanation: "Counts devices." };
const resultRow = (content) => ({ results: [{ ai_result_1: JSON.stringify(content) }] });
const promptFrom = (search) => decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);

test("Standalone users need access for the selected model, independently of the Toolkit capability", async () => {
  for (const [grant, enabled, allowed] of [
    [access, true, true], [{ models: false }, true, false],
    [{ models: [] }, true, false], [null, true, false],
    [access, false, false],
  ]) {
    let requests = 0;
    const api = load({ fetch: async (url) => {
      if (url.includes("/scd_ask_ai")) {
        requests += 1;
        assert.match(url, /selected=1/);
        if (!grant) throw new Error("offline");
        return Response.json(grant);
      }
      return Response.json({ entry: [{ content: url.includes("current-context") ? { capabilities: [] }
        : { provider: "standalone", standalone_model: "ollama:team:1", enabled }, acl: { can_write: false } }] });
    } });
    const settings = await api.getAskAiSettings();
    assert.equal(settings.canUseModel, allowed);
    assert.equal(settings.canUseToolkit, false);
    assert.equal(settings.writable, false);
    assert.equal(requests, Number(enabled));
  }
});

test("setup saves only the tested provider and leaves both stored names intact on disable", async () => {
  const posts = [];
  const api = load({ fetch: async (url, init) => {
    assert.equal(url, "/splunk-cisco-dashboards/configs/conf-ask_ai/model?output_mode=json");
    assert.equal(init.method, "POST");
    posts.push(Object.fromEntries(init.body));
    return new Response();
  } });
  await api.saveAskAiSettings("standalone", "ollama:team:1", true);
  await api.saveAskAiSettings("toolkit", "old provider", true);
  await api.saveAskAiSettings("standalone", "", false);
  await assert.rejects(api.saveAskAiSettings("standalone", "../bad", true));
  await assert.rejects(api.saveAskAiSettings("toolkit", 'bad"', true));
  assert.deepEqual(posts, [
    { enabled: "1", provider: "standalone", standalone_model: "ollama:team:1" },
    { enabled: "1", provider: "toolkit", connection: "old provider" },
    { enabled: "0" },
  ]);
});

test("unsupported settings and providers never fall through to Toolkit", async () => {
  let calls = 0;
  const api = load({ oneShot: () => { calls++; }, fetch: async () => Response.json({ entry: [{ content: { provider: "other" } }] }) });
  await assert.rejects(api.getAskAiSettings(), /Unknown/);
  await assert.rejects(api.invokeModel("hello", { ...toolkit, provider: "other" }, signal()), /Unknown/);
  assert.equal(calls, 0);
});

test("standalone requests send only the selected model's advertised reasoning levels", async () => {
  const id = "ollama:gpt-oss:20b";
  const sent = [];
  let advertised = id;
  const api = load({ fetch: async (url, init) => {
    if (init.method !== "POST") return Response.json({ models: [id], reasoning_model: advertised });
    sent.push(JSON.parse(init.body).reasoning);
    return completion("index=demo | stats count by host");
  } });
  const target = { ...standalone, standaloneId: id };
  for (const reasoning of ["Low", "Medium", "High"]) {
    await api.invokeModel("example", { ...target, reasoning }, signal());
  }
  advertised = "ollama:other";
  await assert.rejects(api.invokeModel("example", { ...target, reasoning: "High" }, signal()), /unavailable/);
  await api.testAskAiConnection(target, signal());
  assert.deepEqual(sent, ["low", "medium", "high", undefined]);
});

test("standalone requests use the alternate local model and fail closed after revocation", async () => {
  const ids = ["ollama:gpt-oss:20b", "ollama:gpt-oss:120b"];
  const sent = [];
  const api = load({ fetch: async (url, init) => {
    if (init.method !== "POST") return Response.json({ models: ids, reasoning_models: ids });
    const { model, reasoning } = JSON.parse(init.body);
    sent.push([model, reasoning]);
    return completion("OK");
  } });
  const target = { ...standalone, standaloneId: ids[1], reasoning: "Medium" };
  await api.invokeModel("example", target, signal());
  ids.pop();
  await assert.rejects(api.invokeModel("example", target, signal()), /denied/);
  assert.deepEqual(sent, [[target.standaloneId, "medium"]]);
});

test("Standalone connection test uses model discovery, same-origin proxy and only a sample prompt", async () => {
  const calls = [];
  const api = load({ fetch: async (url, init) => {
    calls.push([url, init]);
    return init.method === "POST" ? completion("index=demo | stats count by host") : Response.json(access);
  } });
  await api.testAskAiConnection(standalone, signal());
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], "/splunk-cisco-dashboards/scd_ask_ai?discover=1");
  const [url, init] = calls[1];
  assert.equal(url, "/splunk-cisco-dashboards/scd_ask_ai");
  assert.equal(init.redirect, "error");
  assert.equal(init.credentials, "include");
  assert.match(init.headers.get("content-type"), /application\/json/);
  const body = JSON.parse(init.body);
  assert.equal(body.model, "ollama:team:1");
  assert.equal(body.test, true);
  assert.match(body.prompt, /connection test/);
  assert.doesNotMatch(init.body, /do-not-use|question|examples|workspace|password/i);
});

test("revoked access, invalid grants and proxy failures never send data to another model", async () => {
  let toolkitCalls = 0;
  const requests = [];
  for (const grant of [{ models: false }, { models: ["ollama:second"] },
    { models: [null, "bad"] }, {}, access]) {
    const api = load({ oneShot: () => { toolkitCalls++; }, fetch: async (url, init) => {
      if (init.method !== "POST") return Response.json(grant);
      requests.push(url);
      return new Response("private diagnostics", { status: 429 });
    } });
    await assert.rejects(api.askModel("status", [], standalone, [], signal()), /denied|request failed/);
  }
  assert.deepEqual(requests, ["/splunk-cisco-dashboards/scd_ask_ai"]);
  assert.equal(toolkitCalls, 0);
});

function chunked(body, mime = "text/event-stream") {
  const bytes = new TextEncoder().encode(body);
  return new Response(new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i++) controller.enqueue(bytes.subarray(i, i + 1));
    controller.close();
  } }), { headers: { "Content-Type": mime } });
}

const streamApi = (respond) => load({ fetch: async (url, init) => init.method === "POST"
  ? respond(JSON.parse(init.body)) : Response.json(access) });
const delta = (content) => "data: " + JSON.stringify({ choices: [{ delta: { content } }] }) + "\r\n\r\n";

test("split SSE retains UTF-8 and parses a complete draft and its valid citation only at the end", async () => {
  const packet = { explanation: "Café 日本", citation: 1, draft: { title: "Café", spl: "index=orders | timechart count" } };
  const text = JSON.stringify(packet);
  const events = [];
  const api = streamApi((body) => {
    assert.equal(body.test, false);
    return chunked(": start\n\nevent: message\n" + delta(text.slice(0, 18)) + delta(text.slice(18)) + "data: [DONE]");
  });
  const answer = await api.askModel("draft", [{ ownerApp: "test", id: "a", searchName: "orders", description: "", search: "index=orders" }],
    standalone, [], signal(), undefined, undefined, (part) => events.push(part));
  assert.equal(events[0], text.slice(0, 18));
  assert.equal(events.at(-1), text);
  assert.deepEqual(answer.search, packet.draft);
  assert.deepEqual(answer.source, { ownerApp: "test", id: "a" });
});

test("NDJSON, buffered JSON and full SSE terminate correctly", async () => {
  for (const respond of [
    () => chunked('{"response":"hello"}\n{"message":{"content":"!"},"done":true}', "application/x-ndjson"),
    () => completion("hello!"),
    () => chunked(delta("hello!") + 'data: {"choices":[{"finish_reason":"stop"}]}\n'),
  ]) {
    assert.equal(await streamApi(respond).invokeModel("check", standalone, signal(), () => {}), "hello!");
  }
});

test("partial, oversized, error, truncated and empty responses never become actions", async () => {
  for (const respond of [
    () => chunked(delta("unfinished")), () => chunked(delta("unfinished") + 'data: {"error":"internal"}\n'),
    () => chunked("data: [DONE]"), () => completion("x".repeat(65537)),
    () => Response.json({ choices: [{ finish_reason: "length", message: { content: "truncated" } }] }),
    () => new Response("x".repeat(2 * 1024 * 1024 + 1)), () => new Response(null),
  ]) {
    await assert.rejects(streamApi(respond).invokeModel("check", standalone, signal()), /Standalone AI/);
  }
});

test("tile explanation uses exact SPL once, ignores other examples and excludes data, tokens and dispatch metadata", async () => {
  const spl = "index=wireless | timechart avg(loss) by site";
  const context = { workspace: "Campus", range: { earliest: "-2h", latest: "now", token: "secret" },
    panel: { title: "Loss", section: "Links", spl, id: "secret", results: ["secret"] }, data: "secret" };
  const prompts = [];
  const api = load({ oneShot: async ({ search }) => {
    const prompt = promptFrom(search);
    assert.doesNotMatch(prompt, /secret/);
    prompts.push(requestData(prompt));
    return resultRow({ explanation: "Time buckets by site", citation: 1, draft: original.search });
  } });
  assert.equal(api.isTileExplanation("Please explain the selected panel."), true);
  assert.equal(api.isTileExplanation("Show this tile by region"), false);
  const answer = await api.askModel("Explain this tile and its output fields.", [{ searchName: "secret" }], toolkit, [], signal(), undefined, context);
  assert.equal(answer.search, undefined);
  assert.deepEqual(prompts[0].examples, []);
  assert.equal(prompts[0].selectedSpl, spl);
  assert.deepEqual(prompts[0].context, { workspace: "Campus", earliest: "-2h", latest: "now", panel: { title: "Loss", section: "Links" } });
  await api.askModel("Now group by region", [], toolkit, [{ question: "Explain this tile", answer }], signal(), undefined, context);
  assert.equal(prompts[1].context.panel.spl, spl);
  assert.equal(prompts[1].conversation.length, 1);
  await api.askModel("What does this SPL return?", [], toolkit, [{ question: "Explain this tile", answer }], signal(), undefined, context);
  assert.equal(prompts[2].selectedSpl, spl);
});

test("eligible generated drafts get a parse-only check, with no model call or search dispatch", async () => {
  const requests = [];
  const api = load({ fetch: async (url, init) => {
    requests.push(url);
    assert.equal(init.body.get("parse_only"), "true");
    return new Response();
  } });
  const answer = { ...original, search: { ...original.search, spl: corrected.spl } };
  assert.deepEqual(await api.checkGeneratedDraft(answer, "count", toolkit, signal(), () => {}), { answer, check: "valid" });
  for (const skip of [{ explanation: "clarify" }, { ...original, search: { spl: "index=devices | outputlookup results.csv" } }]) {
    assert.deepEqual(await api.checkGeneratedDraft(skip, "count", toolkit, signal(), () => {}), { answer: skip });
  }
  assert.deepEqual(requests, ["/splunk-cisco-dashboards/search/v2/parser"]);
});

test("repair checks the replacement once, retains the title, and never sends parser diagnostics", async () => {
  const phases = [];
  let checks = 0, calls = 0;
  const api = load({
    fetch: async () => (++checks === 1 ? rejectingParser() : new Response()),
    oneShot: async ({ search }) => {
      calls++;
      assert.doesNotMatch(promptFrom(search), /private parser details/);
      return resultRow(corrected);
    },
  });
  const fixed = await api.checkGeneratedDraft(original, "count", toolkit, signal(), (phase) => phases.push(phase));
  assert.equal(fixed.check, "corrected");
  assert.equal(fixed.answer.search.title, "Devices");
  assert.equal(fixed.answer.search.spl, corrected.spl);
  assert.match(fixed.answer.explanation, /index=devices/);
  assert.deepEqual(phases, ["checking", "repairing", "checking"]);
  assert.equal(checks, 2);
  assert.equal(calls, 1);
});

test("unsafe, empty or still invalid corrections preserve the user's draft and never loop", async () => {
  for (const spl of ["", "index=devices | delete", "index=* | stats count", "index=devices | stats count)", "\x60index_other\x60 | stats count", original.search.spl]) {
    let calls = 0, checks = 0;
    const api = load({ fetch: async () => { checks++; return rejectingParser(); },
      oneShot: async () => { calls++; return resultRow({ ...corrected, spl }); } });
    const result = await api.checkGeneratedDraft(original, "count", toolkit, signal(), () => {});
    assert.deepEqual(result, { answer: original, check: "invalid" });
    assert.equal(calls, 1);
    assert.equal(checks, spl.endsWith(")") ? 2 : 1);
  }
});

test("a quoted pipe cannot hide changed filters in a proposed repair", async () => {
  for (const filter of ['tag="a|b"', 'tag="a\\"|b"', "tag='a|b'"]) {
    const base = "index=devices " + filter + " site=lab";
    const broken = { ...original, search: { ...original.search, spl: base + " | stats count(" } };
    for (const change of [true, false]) {
      let checks = 0;
      const spl = (change ? base.replace("site=lab", "site=*") : base) + " | stats count";
      const api = load({ fetch: async () => (++checks === 1 ? rejectingParser() : new Response()),
        oneShot: async () => resultRow({ ...corrected, spl }) });
      const result = await api.checkGeneratedDraft(broken, "count", toolkit, signal(), () => {});
      assert.equal(result.check, change ? "invalid" : "corrected");
      assert.equal(result.answer.search.spl, change ? broken.search.spl : spl);
      assert.equal(checks, change ? 1 : 2);
    }
  }
});

test("transport failure, access denied, bad gateway, and cancellation never trigger repair", async () => {
  let calls = 0;
  for (const status of [0, 400, 403, 500]) {
    const api = load({ fetch: async () => { if (!status) throw Error("offline"); return new Response("not splunk", { status }); },
      oneShot: async () => { calls++; } });
    const result = await api.checkGeneratedDraft(original, "count", toolkit, signal(), () => {});
    assert.deepEqual(result, { answer: original, check: "unavailable" });
  }
  const controller = new AbortController();
  controller.abort();
  const api = load({ fetch: rejectingParser, oneShot: async () => { calls++; } });
  await assert.rejects(api.checkGeneratedDraft(original, "count", toolkit, controller.signal, () => {}), /abort/i);
  assert.equal(calls, 0);
});

test("a model cannot turn a split timechart into three fixed columns in the explanation", async () => {
  const bad = "Columns include _time, host and count.";
  const api = load({ oneShot: async () => resultRow({ explanation: bad }) });
  const spl = "index=demo status=500 | timechart span=5m count by host";
  const reply = await api.askModel("Explain this search", [], toolkit, [], signal(), spl);
  assert.match(reply.explanation, /index=demo status=500/);
  assert.match(reply.explanation, /span=5m/);
  assert.match(reply.explanation, /_time \(the bucket start\)/);
  assert.match(reply.explanation, /one series column per retained host value/);
  assert.doesNotMatch(reply.explanation, /host and count/);
  for (const complex of [spl + " | untable _time host count", spl.replace("count by", "count avg(duration) by")]) {
    const other = await api.askModel("Explain this search", [], toolkit, [], signal(), complex);
    assert.doesNotMatch(other.explanation, /one series column/);
  }
});

test("explicit stats and timechart requests retain filters but omit conflicting example aggregations", async () => {
  const prompts = [];
  const api = load({ oneShot: async ({ search }) => {
    const prompt = promptFrom(search);
    prompts.push(requestData(prompt));
    assert.equal(typeof JSON.parse(prompt.split("\n").at(-1)).draft.spl, "string");
    return resultRow({ explanation: "Need a field name." });
  } });
  const predicate = 'index=demo status=500 note="x | timechart"';
  for (const [request, example] of [["stats", "timechart"], ["timechart", "stats"], ["stats", "stats"]]) {
    const search = predicate + " | " + example + " count by host";
    await api.askModel("Draft new SPL using " + request, [{ search, searchName: "Failures", description: "" }], toolkit, [], signal());
    const sent = prompts.at(-1).examples[0];
    assert.equal(sent.spl, request === example ? search : predicate);
    assert.equal(Boolean(sent.truncated), request !== example);
  }
});

test("retired preview connections are disabled until an administrator selects a provider", async () => {
  const api = load({fetch: async (url) => {
    assert.doesNotMatch(url, /splunk_insights|scd_ask_ai/);
    return Response.json({entry:[{content:{enabled:true,provider:"insights",connection:"approved",capabilities:["apply_ai_commander_command"]}}]});
  }});
  assert.equal((await api.getAskAiSettings()).enabled, false);
});

test("automatic buckets cannot be described as seconds and an explicit span survives", async () => {
  const api = load({ oneShot: async () => resultRow({explanation: "Groups events into 60‑second buckets. Shows counts by host."}) });
  const explain = (option) => api.askModel("Explain this tile", [], toolkit, [], signal(),
    "index=identity | timechart " + option + " count by host");
  const automatic = await explain("bins=60");
  assert.match(automatic.explanation, /up to 60 time buckets/);
  assert.doesNotMatch(automatic.explanation, /second/);
  assert.match((await explain("span=60s")).explanation, /60s/);
});

test("automatic charts distinguish gaps and empty-only fallbacks from ordinary appends", async () => {
  const api = load({ oneShot: async () => resultRow({explanation:
    "The number of buckets is fixed. Gaps appear as empty buckets. An appendpipe always adds a synthetic row. Output fields include _time and total (also on the synthetic row)."}) });
  const explain = (options, extra) => api.askModel("Explain this tile", [], toolkit, [], signal(),
    "index=ops | timechart bins=60 " + options + " count as total " + extra);
  const fallback = "| appendpipe [ stats count as _empty | where _empty=0 | eval total=0 ]";
  const {explanation} = await explain("cont=false", fallback);
  assert.match(explanation, /unfilled/);
  assert.match(explanation, /only when its input has no rows/);
  assert.match(explanation, /_time and total/);
  assert.doesNotMatch(explanation, /fixed|always|empty buckets/);
  const ordinary = await explain("cont=true", fallback + " | appendpipe [ stats sum(total) ]");
  assert.doesNotMatch(ordinary.explanation, /unfilled|only when its input has no rows/);
});

test("aliased charts discard pre-chart fields and track subsequent calculations conservatively", async () => {
  const api = load({oneShot: async () => resultRow({explanation: "The final output includes is_failed. Counts failed attempts."})});
  const explain = async (spl) => (await api.askModel("Explain this tile", [], toolkit, [], signal(), spl)).explanation;
  const catalog = readFileSync(path.join(__dirname, "../src/main/resources/splunk/default/searchbase.conf"), "utf8");
  const ise = catalog.split("[secure_networking_zta_ise_auth_failure_rate_trend]")[1]
    .split("\nsearch = ")[1].split(/(?<!\\)\n/)[0].replace(/\\\n/g, "\n");
  const reply = await api.askModel("Explain this tile", [], toolkit, [], signal(), ise);
  const output = reply.explanation;
  assert.deepEqual(reply.chart.fields, ["_time", "Bucket Authentications", "Bucket Failures", "Failure Rate %", "WindowAuths", "WindowFailures", "WindowFailureRatePct"]);
  assert.deepEqual(reply.chart.notes, output.split("\n").filter(line => !line.startsWith("Output fields:") && line !== "Counts failed attempts."));
  assert.equal(reply.chart.narrative, "Counts failed attempts.");
  assert.match(output, /Output fields: _time, Bucket Authentications, Bucket Failures, Failure Rate %, WindowAuths, WindowFailures, WindowFailureRatePct\./);
  assert.doesNotMatch(output, /is_failed/);
  assert.doesNotMatch(output, /empty result can also include internal count fields/);
  assert.match(await explain(ise + " | appendpipe [ stats count as _empty | where _empty=0 | eval _time=now(), \"Bucket Authentications\"=0, \"Bucket Failures\"=0, \"Failure Rate %\"=0, WindowAuths=0, WindowFailures=0, WindowFailureRatePct=0 | fields _time \"Bucket Authentications\" \"Bucket Failures\" \"Failure Rate %\" WindowAuths WindowFailures WindowFailureRatePct ]"), /empty result can also include internal count fields/);
  const chart = "index=net | eval flag=1 | timechart bins=12 sum(flag) as total";
  assert.match(await explain(chart + " | eval average=total/2 | fields - total"), /Output fields: _time, average\./);
  for (const tail of [" by site", " | rename total as other", " | appendpipe [ stats count ]", " | stats sum(total)"]) {
    assert.doesNotMatch(await explain(chart + tail), /Output fields:/);
  }
});

test("a workspace name is not evidence for inventing a data source", async () => {
  const api = load({ oneShot: async () => resultRow({explanation: "Latency", draft:{title:"Time",spl:"index=lab | stats avg(latency)"}}) });
  const answer = await api.askModel("What about latency?", [], toolkit, [], signal(), undefined, { workspace:"Lab" });
  assert.equal(answer.search, undefined);
  assert.match(answer.explanation, /Which index/);
});

// Opt in only on a test host. The live suite never runs the generated searches.
if (process.env.SSNE_TEST_OLLAMA_MODEL) {
  require("./askAiQuality.test.cjs").runLocalMatrix(load, process.env.SSNE_TEST_OLLAMA_MODEL);
}

test("event investigations limit the model to sampled field suggestions and ignore attempts to rewrite the search", async () => {
  const api = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    assert.deepEqual(requestData(prompt).fields, ["host", "severity"]);
    assert.doesNotMatch(prompt, /private dashboard text/);
    return { results: [{ ai_result_1: JSON.stringify({ fields: ["severity", "absent", "severity", "host"],
      draft: { title: "substitution", spl: "index=other" } }) }] };
  } });
  const answer = await api.askModel("Show all logs for host=app1", [{ searchName: "Example", search: "private dashboard text" }],
    "approved", [], new AbortController().signal, undefined, { workspace: "Lab", eventBase: "index=web host=app1",
      evidence: { fields: ["host", "severity"], individualEvents: true } });
  assert.deepEqual(answer, { explanation: "", suggestedFields: ["severity", "host"] });
});

test("selected split charts recover from unusable model replies without inventing series or running a draft", async () => {
  const raw = readFileSync(path.join(__dirname, "../src/main/resources/splunk/default/searchbase.conf"), "utf8");
  const wan = raw.split("[monitoring_sdwan_transport_health_trend]")[1]
    .split("\nsearch = ")[1].split(/(?<!\\)\n/)[0].replace(/\\\n/g, "\n");
  for (const text of ["", '{"explanation":', "Request to the LLM has failed.", '{"draft":{}}']) {
    const api = load({ oneShot: async () => ({ results: [{ ai_result_1: text }] }) });
    const result = await api.askModel("Explain this search", [], toolkit, [], signal(), wan);
    assert.equal(result.localExplanation, true);
    assert.match(result.explanation, /index_sdwan search macro.*cisco:sdwan:tunnelhealth.*avg\(loss_percentage\) rounded to 2 decimal places/);
    assert.match(result.explanation, /_time .*series column per retained local_color value/);
    assert.doesNotMatch(result.explanation, /30.minute|avg_loss_pct/);
    assert.equal(result.search, undefined);
    assert.equal(result.source, undefined);
  }
  const offline = load({ oneShot: async () => { throw Error("offline"); } });
  const other = 'index=shop | timechart span=5m eval(round(sum(amount), 3)) as total by city';
  assert.match((await offline.askModel("Explain", [], toolkit, [], signal(), other)).explanation, /sum\(amount\).*3 decimal places.*city.*span=5m/);
  for (const spl of [wan + " | untable _time color loss", other.replace("sum(amount)", "unknown(amount)"), other.replace(" by city", " avg(cost) by city")]) {
    await assert.rejects(offline.askModel("Explain", [], toolkit, [], signal(), spl), /offline/);
  }
  await assert.rejects(offline.askModel("Explain", [], toolkit, [], AbortSignal.abort(), wan), { name: "AbortError" });
});

test("Toolkit explanations request prose for exact selections and accept inline SPL without enabling actions", async () => {
  const selected = '`index_retail` sourcetype="store:orders" | timechart eval(round(avg(price), 2)) as cost by region';
  const api = load({ oneShot: async ({ search }) => {
    const prompt = promptFrom(search);
    assert.match(prompt, /Reply in concise plain text/);
    assert.doesNotMatch(prompt, /Return ONLY an object|earlier unrelated answer/);
    const request = requestData(prompt);
    assert.equal(request.selectedSpl, selected);
    assert.deepEqual(request.conversation, []);
    assert.deepEqual(request.examples, []);
    return { results: [{ ai_result_1: '`index_retail` selects the store data.\nAverage price is rounded for each region and time bucket.' }] };
  } });
  const result = await api.askModel("Explain this search", [], toolkit,
    [{ question: "Earlier", answer: { explanation: "earlier unrelated answer" } }], signal(), selected);
  assert.match(result.explanation, /^`index_retail` selects the store data\.\n/);
  assert.match(result.explanation, /avg\(price\).*rounded to 2 decimal places/);
  assert.equal(result.search, undefined);
  assert.equal(result.localExplanation, undefined);
});

test("split chart explanations keep the monitoring purpose but replace invented bucket and macro details", async () => {
  const raw = readFileSync(path.join(__dirname, "../src/main/resources/splunk/default/searchbase.conf"), "utf8");
  const entry = raw.split("[monitoring_sdwan_transport_health_trend]")[1].split("\n[")[0];
  const wan = entry.split("\nsearch = ")[1].split(/(?<!\\)\n/)[0].replace(/\\\n/g, "\n");
  assert.doesNotMatch(entry, /30-minute bucket/);
  const api = load({ oneShot: async ({search}) => {
    assert.doesNotMatch(promptFrom(search), /search run time/);
    return {results: [{ai_result_1: "Summary:\nThis tracks WAN loss to detect degradation.\nSource – the macro expands to index=foo.\n_time is preserved from the search run time.\nUI columns – outputColumns."}]};
  } });
  const result = await api.askModel("Explain this search", [], toolkit, [], signal(), wan);
  assert.match(result.explanation, /^This tracks WAN loss to detect degradation\./);
  assert.match(result.explanation, /_time \(the bucket start\).*retained local_color/);
  assert.doesNotMatch(result.explanation, /index=foo|run time|outputColumns|30.minute/);
});

test("split charts derive series from the SPL instead of the event type or a guessed grouping", async () => {
  for (const [spl, text, field] of [
    ['`index_sdwan` sourcetype="cisco:sdwan:tunnelhealth" | timechart eval(round(avg(loss_percentage), 2)) as avg_loss_pct by local_color',
      "This monitor tracks average packet loss for each SD-WAN tunnel.", "local_color"],
    ["index=orders | timechart count by region", "This tracks orders per store.", "region"],
    ["`index_shop` | timechart avg(price) by city", "This tracks price by product.", "city"],
  ]) {
    const api = load({ oneShot: async () => ({ results: [{ ai_result_1: text }] }) });
    const result = await api.askModel("Explain this search", [], toolkit, [], signal(), spl);
    assert.ok(!result.explanation.includes(text));
    assert.ok(result.explanation.includes("one series column per retained " + field + " value"));
  }
});

test("ranked follow-ups keep descending adverse metrics and describe the corrected result", async () => {
  const original = "index=net | stats perc95(loss_percentage) as p95, count as samples by color | where samples>=20 | sort -p95";
  const ascending = original.replace(", count", " count").replace("20", "50").replace("-p95", "p95") + " | head 3";
  const question = "Keep the search, change the minimum to 50 samples, show three worst colors";
  async function ask(text, before, after) {
    const api = load({ oneShot: async () => ({ results: [{ ai_result_1: JSON.stringify({
      explanation: "Sorted ascending", draft: { title: "Ranking", spl: after },
    }) }] }) });
    return api.askModel(text, [], toolkit, [{ question: "Rank", answer: {
      explanation: "Ranked", search: { title: "Previous", spl: before },
    } }], signal());
  }
  const result = await ask(question, original, ascending);
  assert.equal(result.search.spl, ascending.replace("sort p95", "sort 0 -p95").replaceAll(" | ", "\n| "));
  assert.match(result.explanation, /samples>=50.*highest to lowest.*3 rows/);
  assert.doesNotMatch(result.explanation, /ascending/);
  for (const [text, before, after] of [
    ["Show worst colors in ascending order", original, ascending],
    [question, original.replace("-p95", "p95"), ascending],
    [question, original, ascending.replace("index=net", "index=payments")],
    [question, original, ascending.replace("sort p95", "sort samples")],
    [question, original, ascending + " | eval other=42"],
    [question, original.replace("loss_percentage", "availability"), ascending.replace("loss_percentage", "availability")],
  ]) {
    assert.equal((await ask(text, before, after)).search.spl, after);
  }
});

test("draft instructions distinguish current state, per-group limits and ordinary queries", async () => {
  const prompts = [];
  const api = load({ oneShot: async ({ search }) => {
    prompts.push(decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]));
    return { results: [{ ai_result_1: '{"explanation":"ok","draft":null}' }] };
  } });
  for (const text of ["Latest record per asset", "Top three reasons for each service", "Count payments"]) {
    await api.askModel(text, [], toolkit, [], signal());
  }
  assert.match(prompts[0], /sort 0 -_time \| dedup/);
  assert.match(prompts[1], /streamstats count as rank by group/);
  assert.doesNotMatch(prompts[2], /sort 0 -_time|streamstats count as rank/);
});

test("group hints preserve single field names without splitting natural-language dimensions", async () => {
  const prompts = [];
  const api = load({ oneShot: async ({ search }) => {
    prompts.push(decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]));
    return { results: [{ ai_result_1: '{"explanation":"ok","draft":null}' }] };
  } });
  for (const text of ["For each team_id, list top 4 reasons by count", "For each support team, show top 5 reasons by count latest=now"]) {
    await api.askModel(text, [], toolkit, [], signal());
  }
  assert.match(prompts[0], /Use BY team_id reasons in stats and BY team_id in streamstats/);
  assert.doesNotMatch(prompts[1], /BY support reasons|latest record per key/);
});

test("workspace navigation and selected-tile questions stay distinct from SPL and catalogue requests", () => {
  const { isWorkspaceQuestion, isTileExplanation } = load();
  for (const question of ["What does this workspace show?", "Which tiles should I check first?", "What's on this page?", "Where can I start?"]) {
    assert.equal(isWorkspaceQuestion(question), true, question);
  }
  assert.equal(isWorkspaceQuestion("Which one covers outages?", true), true);
  assert.equal(isWorkspaceQuestion("Which one covers outages?"), false);
  for (const question of ["Draft SPL for this dashboard", "Find the search for this tile", "Which sites have the most WAN loss?",
    "Show all logs for index=aci in this workspace", "How many Nexus Dashboards do I have configured?"]) {
    assert.equal(isWorkspaceQuestion(question, true), false, question);
  }
  for (const question of ["Explain this tile and its output fields.", "How is it calculated?", "Can you explain this panel?", "What are its output fields?", "What does that measure?"]) {
    assert.equal(isTileExplanation(question), true, question);
  }
  assert.equal(isTileExplanation("Draft SPL that counts failed logins"), false);
});

const visibleTiles = [
  { id: "local-1", title: "Packet loss", section: "WAN", spl: "index=private1", value: "real result" },
  { id: "local-2", title: "Failed logins", section: "Users", spl: "index=private2", url: "https://untrusted.invalid/" },
];
const workspaceRange = { earliest: "-2h", latest: "now" };

test("overview prompts contain labels and bounded follow-up context only, and bind references to local IDs", async () => {
  let prompt;
  const api = load({ oneShot: async ({ search }) => {
    prompt = promptFrom(search);
    return { results: [{ ai_result_1: "Check Failed logins [tile:2], then Packet loss [tile:1]. [tile:2] [tile:88]" }] };
  } });
  const history = [
    { question: "unrelated draft", answer: { explanation: "unrelated text", search: { spl: "index=private3" } } },
    ...[0, 1, 2, 3].map(i => ({ question: "Earlier " + i, answer: { explanation: "Answer " + i, tiles: visibleTiles } })),
  ];
  const reply = await api.askWorkspace("Which tiles?", "Networking", visibleTiles, workspaceRange, history, toolkit, signal(), () => {});
  const payload = requestData(prompt);
  assert.equal(payload.workspace, "Networking");
  assert.match(prompt, /search window.*not data freshness/);
  assert.match(prompt, /never describe data as live or real-time/i);
  assert.equal(payload.earliest, "-2h");
  assert.equal(payload.latest, "now");
  assert.deepEqual(payload.previous.map(item => item.question), ["Earlier 0", "Earlier 1", "Earlier 2", "Earlier 3"]);
  assert.deepEqual(payload.tiles, [{ number: 1, title: "Packet loss", section: "WAN" }, { number: 2, title: "Failed logins", section: "Users" }]);
  assert.doesNotMatch(prompt, /local-|private|real result|untrusted\.invalid|unrelated/);
  assert.equal(reply.explanation, "Check Failed logins, then Packet loss.");
  assert.deepEqual(reply.tiles.map(tile => tile.id), ["local-2", "local-1"]);
  assert.doesNotMatch(JSON.stringify(reply), /index=|real result|untrusted\.invalid/);
  assert.equal(reply.search, undefined);
});

test("Toolkit can return structured tile citations but never external or invented navigation targets", async () => {
  const api = load({ oneShot: async ({ search }) => {
    assert.match(promptFrom(search), /explanation must use names, never tile numbers/);
    return resultRow({ explanation: "Start with Failed logins.", references: [0, 88, "local-1", 1.5, 2, 2, null],
      url: "https://untrusted.invalid/", search: "index=private" });
  } });
  const reply = await api.askWorkspace("Where should I start?", "Network", visibleTiles, workspaceRange, [], toolkit, signal(), () => {});
  assert.deepEqual(reply, {
    explanation: "Start with Failed logins.", tiles: [{ id: "local-2", title: "Failed logins", section: "Users" }],
  });
});

test("questions about freshness stay with the overview and do not capture unrelated searches", () => {
  const { isWorkspaceQuestion } = load();
  for (const question of ["Is that real-time?", "Is this live?", "Are those updated in real time?", "How fresh is the data?", "How often does it refresh?"]) {
    assert.equal(isWorkspaceQuestion(question, true), true, question);
    assert.equal(isWorkspaceQuestion(question), false, question);
  }
  for (const question of ["Find a real-time search", "Is the WAN link live?", "How fresh is my Meraki feed?", "Draft SPL for real-time events"]) {
    assert.equal(isWorkspaceQuestion(question, true), false, question);
  }
});

test("numbered prose from a workspace answer leads to named tile actions without duplicate titles", async () => {
  const message = "Network (tiles\u202f1,\u202f2). Check tile\u202f2\u202f“Failed logins”. Next step: open tile\u202f1 to see the trend.";
  const api = load({ oneShot: async () => ({ results: [{ ai_result_1: message }] }) });
  const reply = await api.askWorkspace("What does this workspace show?", "Network", visibleTiles, workspaceRange, [], toolkit, signal(), () => {});
  assert.equal(reply.explanation, "Network. Check “Failed logins”. Next step: open Packet loss to see the trend.");
  assert.deepEqual(reply.tiles.map(t => t.id), ["local-2", "local-1"]);
});

test("standalone overview replies handle JSON, ignore injected actions and never expose unparsed objects", async () => {
  let content = JSON.stringify({
    explanation: "Review Packet loss [tile:1].",
    draft: { title: "Unexpected", spl: "| delete" }, url: "https://unexpected.invalid/",
  });
  let request;
  const api = load({ fetch: async (_, init) => {
    if (init.method !== "POST") return Response.json(access);
    request = JSON.parse(init.body);
    return completion(content);
  } });
  const ask = () => api.askWorkspace("What is on this workspace?", "Current", visibleTiles, workspaceRange, [], standalone, signal(), () => {});
  const reply = await ask();
  assert.match(request.prompt, /JSON object/);
  assert.match(request.prompt, /search window.*not data freshness/);
  assert.match(request.prompt, /never describe data as live or real-time/i);
  assert.deepEqual(reply, { explanation: "Review Packet loss.", tiles: [{ id: "local-1", title: "Packet loss", section: "WAN" }] });
  content = '{"explanation": "partial';
  await assert.rejects(ask(), {name: "UnreadableReply"});
  content = '{"unrelated": "value"}';
  await assert.rejects(ask(), {name: "UnreadableReply"});
  content = "Start with Failed logins.";
  assert.equal((await ask()).tiles[0].id, "local-2");
  content = "Failed logins [tile:999].";
  assert.deepEqual((await ask()).tiles, []);
});

test("oversize workspace metadata drops whole optional entries, keeps IDs local and ignores invalid citations", async () => {
  let prompt;
  const api = load({ oneShot: async ({ search }) => {
    prompt = promptFrom(search);
    return resultRow({ explanation: "Current workspace [tile:0] [tile:99]." });
  } });
  const tiles = Array.from({ length: 72 }, (_, i) => ({ title: "\n".repeat(100), section: "\x01".repeat(70), id: "hidden" + i, spl: "never-send" }));
  const reply = await api.askWorkspace("Which tiles?", "Current", tiles, workspaceRange, [], toolkit, signal(), () => {});
  const request = requestData(prompt);
  assert.ok(prompt.length <= 14000);
  assert.equal(request.omitted + request.tiles.length, 72);
  assert.ok(request.tiles.length > 0 && request.tiles.length < 40);
  assert.doesNotMatch(prompt, /hidden|never-send/);
  assert.deepEqual(reply.tiles, []);
});

test("a six-section workspace can cite its last tile without disclosing any search bodies", async () => {
  const panels = Array.from({ length: 54 }, (_, i) => ({
    id: "private-id-" + i, title: "Metric " + (i + 1), section: "Section " + Math.floor(i / 9), spl: "index=pii",
  }));
  let prompt;
  const api = load({ oneShot: async ({ search }) => {
    prompt = promptFrom(search);
    return { results: [{ ai_result_1: "[tile:54] Metric 54 is in the last section." }] };
  } });
  const answer = await api.askWorkspace("Which one?", "Current", panels, workspaceRange, [], toolkit, signal(), () => {});
  assert.equal(requestData(prompt).tiles.length, 54);
  assert.doesNotMatch(prompt, /private-id-|index=pii/);
  assert.deepEqual(answer.tiles, [{ id: "private-id-53", title: "Metric 54", section: "Section 5" }]);
});

test("Toolkit discovery keeps approved metadata only, supports setup and clears removed connections", async () => {
  let post;
  const api = load({ fetch: async (url, init) => {
    if (init.method === "POST") { post = Object.fromEntries(init.body); return new Response(); }
    if (url.includes("current-context")) return Response.json({ entry: [{ content: {
      username: "analyst", capabilities: ["list_ai_commander_config", "apply_ai_commander_command"],
    } }] });
    if (url.includes("configs/")) return Response.json({ entry: [{ acl: { can_write: true },
      content: { enabled: "1", connection: "fast", additional_connections: " deep,fast,deep,bad!,other" } }] });
    assert.equal(url, "/Splunk_ML_Toolkit/mltk/list_connections?output_mode=json");
    return Response.json({ result: ["fast", "deep", "unapproved"].map(name => ({
      name, model: "M", provider: "P", llm_params: { reasoning_effort: "HIGH" }, secret: "omit",
    })) });
  } });
  const settings = await api.getAskAiSettings();
  assert.deepEqual(settings.additional, ["deep", "other"]);
  assert.deepEqual(settings.available, ["fast", "deep"].map(name => ({ name, model: "M", provider: "P", effort: "High" })));
  assert.equal((await api.getAskAiSettings(true)).available.length, 3);
  await assert.rejects(api.saveAskAiSettings("toolkit", "fast", true, ["fast"]));
  await assert.rejects(api.saveAskAiSettings("toolkit", "fast", true, ["a,b"]));
  await api.saveAskAiSettings("toolkit", "fast", true, ["deep", "other"]);
  assert.equal(post.additional_connections, "deep,other");
  await api.saveAskAiSettings("toolkit", "fast", true, []);
  assert.equal(post.additional_connections, "");
});

test("hosted settings persist the endpoint and model only, including tags with colons", async () => {
  const posts = [];
  const api = load({ fetch: async (url, init) => { posts.push(Object.fromEntries(init.body)); return new Response(); } });
  await api.saveAskAiSettings("standalone", "openai:example.org:team/chat:latest", true);
  assert.deepEqual(posts, [{ provider: "standalone", enabled: "1", standalone_model: "openai:example.org:team/chat:latest",
    api_host: "example.org", api_model: "team/chat:latest" }]);
});

test("hosted setup refuses plaintext transport and never places the key in a URL", async () => {
  const requests = [];
  const fetch = async (url, options) => {
    requests.push([url, options]);
    return Response.json({ verified: true, sample_valid: true });
  };
  const probe = (protocol, save) => load({ fetch, protocol }).gateway.configureHostedModel(
    "example.org", "model", "fixture", save, new AbortController().signal);
  await assert.rejects(probe("http:", false), /HTTPS/);
  assert.equal(requests.length, 0);
  await probe("https:", false);
  await probe("https:", true);
  assert.deepEqual(requests.map(([, options]) => JSON.parse(options.body).action), ["test_hosted", "save_hosted"]);
  for (const [url, options] of requests) {
    assert.equal(url, "/splunk-cisco-dashboards/scd_ask_ai");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
  }
});

test("a focused why question sends only the actual draft and cannot create another search", async () => {
  const spl = "index=store | stats count as attempts by location";
  const api = load({ oneShot: async ({ search }) => {
    const prompt = promptFrom(search);
    assert.match(prompt, /specific question about selectedSpl/);
    assert.doesNotMatch(prompt, /other-data/);
    assert.equal(requestData(prompt).selectedSpl, spl);
    return resultRow({explanation:"Each location has its own attempt count.", draft:{title:"Other",spl:"index=extra"},citation:1});
  }});
  const reply = await api.askModel("Why include location?", [{search:"index=other-data"}], toolkit,
    [{question:"other-data",answer:{explanation:"Other information"}}], signal(), spl, {workspace:"Network",draftQuestion:true});
  assert.deepEqual(reply, {explanation:"Each location has its own attempt count."});
});

test("model requests prioritize the active draft after a clarification, including the denominator and unrounded ranking", async () => {
  const activeDraftSpl = "index=orders status=failure | stats count as failures by region";
  const prompts = [];
  const api = load({oneShot:async ({search})=>{
    const prompt=promptFrom(search);
    prompts.push(prompt);
    assert.equal(requestData(prompt).lastDraft,activeDraftSpl);
    assert.ok(prompt.length<=14000);
    return resultRow({explanation:"Sample response."});
  }});
  const history = Array.from({length:4},()=>({question:"Why?",answer:{explanation:"A clarification."}}));
  await api.askModel("Include the error rate too.",[],toolkit,history,signal(),undefined,{workspace:"Operations",activeDraftSpl});
  await api.askModel("Rank them by failure rate instead.",[],toolkit,history,signal(),undefined,{workspace:"Operations",activeDraftSpl});
  assert.match(prompts[0],/full denominator/);
  assert.match(prompts[0],/same sort command and the same row limit/);
  assert.doesNotMatch(prompts[1],/Adding a rate adds a column only/);
  assert.match(prompts[1],/requested rate before rounding/);
  assert.match(prompts[1],/unrounded value/);
  assert.match(prompts[1],/Revise lastDraft/);
});

test("Toolkit can close the outer draft envelope without repairing partial SPL or inventing actions", async () => {
  const spl = 'index=aaa (status=failed OR status=passed)\n| stats count AS attempts count(eval(status="failed")) AS failures BY device\n| eval "Fail Rate %"=100*failures/attempts\n| sort -failures';
  const complete = JSON.stringify({ explanation: "Counts by device.", citation: null, draft: { title: "Auth", spl } });
  const answer = async (text, question = "Include the failure rate too.") => {
    const api = load({oneShot: async () => ({results:[{ai_result_1:text}]})});
    return api.askModel(question, [], toolkit, [], signal());
  };
  const draft = await answer(complete.slice(0, -1));
  assert.equal(draft.search.spl, spl);
  assert.equal(draft.search.title, "Auth");
  for (const incomplete of [complete.slice(0, -2), complete.slice(0, -6), complete.slice(0, -1) + " unsafe",
      complete.slice(0, -1).replace('"citation":null', '"citation":1'),
      complete.slice(0, -1).replace('"title"', '"other":true,"title"')]) {
    await assert.rejects(answer(incomplete), { name: "UnreadableReply" });
  }
  await assert.rejects(answer(complete.slice(0, -1), "Find a search for authentication."), { name: "UnreadableReply" });
});

test("a final display rename follows a sort on the original metric while complex or intentional sorts stay untouched", async () => {
  const base = 'index=access | stats count as attempts, sum(failed) as failures by region | eval fail_rate=failures/attempts';
  const rename = '| rename region as "Region Name", attempts as "Total Auths", failures as "Failed Auths", fail_rate as "Fail Rate %"';
  const answer = async (spl) => {
    const api = load({oneShot:async () => resultRow({explanation:"Failures by region.",citation:null,draft:{title:"Failures",spl}})});
    return (await api.askModel("Draft SPL to rank the regions by failure rate.",[],toolkit,[],signal())).search.spl;
  };
  for (const sort of ['| sort -failures', '| sort 0 -fail_rate -failures | head 10', '| sort -fail_rate, -failures']) {
    assert.equal(await answer(`${base} ${rename} ${sort}`), `${base} ${sort}\n${rename}`);
  }
  for (const tail of [
    '| rename failures as total | sort -total',
    '| rename region as area, failures as total | sort -area -failures',
    '| rename failures as attempts, attempts as total | sort -failures',
    '| rename failures as "* oops" | sort -failures',
    '| rename failures as total | sort -failures | table region total',
    '| eval note="| rename failures as total | sort -failures"',
    '| search [search index=other] | rename failures as total | sort -failures',
  ]) {
    const original = `${base} ${tail}`;
    assert.equal(await answer(original),original);
  }
});

test("only transient Toolkit discovery failures allow another lookup on open", async () => {
  for (const cause of ["timeout", "denied", "empty"]) {
    const api = load({ fetch: async url => {
      if (url.includes("current-context")) return Response.json({ entry: [{ content: {
        username: "analyst", capabilities: ["list_ai_commander_config", "apply_ai_commander_command"],
      } }] });
      if (url.includes("configs/")) return Response.json({ entry: [{ content: { enabled: "1", connection: "fast" } }] });
      if (cause === "timeout") throw new DOMException("slow", "TimeoutError");
      if (cause === "denied") return new Response(null, { status: 403 });
      return Response.json({ result: [] });
    } });
    const current = await api.getAskAiSettings();
    assert.equal(current.retryDiscovery, cause === "timeout" ? true : undefined);
    assert.equal(current.connection, "fast");
    assert.deepEqual(current.available, cause === "empty" ? [] : undefined);
  }
});

test("pinned clues survive history eviction, prompt budgeting and event field selection", async () => {
  const prompts = [];
  const api = load({ oneShot: async ({search}) => {
    prompts.push(promptFrom(search));
    return {results: [{ai_result_1: '{"explanation":"OK","fields":["severity"]}'}]};
  } });
  const history = Array.from({length: 22}, (_, i) => ({ question: "Turn " + i, answer: {explanation: "OK"} }));
  const clues = 'index=network\nExample: index=network | stats count by site';
  const context = {workspace: "Campus", clues};
  await api.askModel("Group by site", [], "approved", history, signal(), undefined, context);
  const data = requestData(prompts[0]);
  assert.equal(data.context.clues, clues);
  assert.deepEqual(data.conversation.map(t => t.question), history.slice(-10).map(t => t.question));
  await api.askModel("Investigate", [], "approved", history, signal(), undefined, {
    ...context, eventBase: "index=network", evidence: {fields: ["severity"]},
  });
  assert.equal(requestData(prompts[1]).clues, clues);
  await api.askModel("Change the grouping", [], "approved", history.map(t => ({...t, question: '"'.repeat(500),
    answer: {explanation: '"'.repeat(600)}})), signal(), undefined, context);
  assert.ok(prompts[2].length <= 14000);
  assert.equal(requestData(prompts[2]).context.clues, clues);
});

test("catalogue finds app-owned Ask AI drafts with inherited Searchbase defaults without redirecting other searches", async () => {
  const app = "splunk-cisco-dashboards";
  const imports = {
    "../lib/constants": { INSIGHTS_APP_ID: app },
    "./splunkSearchService": { getSearchAppContext: () => app },
  };
  const draft = {
    name: "ask_ai_20261221T191033Z_a0b4e24bba5c91d5f4e928a3", acl: { app },
    content: { search_name: "ACI Faults Across All Fabrics", search_origin: "custom", search_author: " codex ", updated_author: "editor",
      dispatch_context: "searchbase", dispatch_context_force: "0", default_viz: "splunk.table" },
  };
  const change = (fields) => ({ ...draft, content: { ...draft.content, ...fields } });
  const entry = [
    draft, { ...draft, acl: { app: "other" } }, { ...draft, acl: {} },
    { ...draft, name: "ordinary" }, change({ search_origin: "shipped" }),
    change({ dispatch_context_force: "1" }), change({ dispatch_context: "other" }),
    change({ dispatch_context: app, dispatch_context_force: "1" }),
    change({ search_hidden: "1" }),
  ];
  const fetch = async () => ({ ok: true, json: async () => ({ entry }) });
  for (const file of ["searchbaseDispatch", "searchbaseCatalogue"]) {
    const sourcePath = path.resolve(__dirname, "../src/main/webapp/common/services", file + ".ts");
    const code = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const service = {};
    new Function("exports", "require", "window", "fetch", code)(
      service, (id) => imports[id], { __SPLUNK_RUNTIME__: true }, fetch);
    imports["./" + file] = service;
  }
  const records = await imports["./searchbaseCatalogue"].getSearchbaseCatalogue({ allApps: true });
  assert.equal(records[0].searchAuthor, "codex");
  assert.deepEqual(records.map(r => r.explicitOwnerContext), [false, false, false, false, false, false, false, true]);
  assert.deepEqual(records.map(r => [r.catalogueApp, r.dispatchContext]), [
    [app, app], ["searchbase", "other"], ["searchbase", app], ["searchbase", app],
    ["searchbase", app], ["searchbase", "searchbase"], ["other", app], [app, app],
  ]);
});

test("setup verifies the full sample without running generated SPL or accepting a greeting", async () => {
  let calls = 0;
  let answer = "index=demo | stats count by host";
  const api = load({ oneShot: async () => { calls++; return {results:[{ ai_result_1: answer }]}; } });
  await api.testAskAiConnection(toolkit, signal());
  for (answer of ["OK", "index=demo | stats count by host | delete", "index=* | stats count by host"]) {
    await assert.rejects(api.testAskAiConnection(toolkit,signal()), {name:"SampleMismatch"});
  }
  for (const field of ["source", "sourcetype"]) {
    answer = "index=demo | stats count by " + field;
    await api.testAskAiConnection(toolkit, signal(), field);
    await assert.rejects(api.testAskAiConnection(toolkit, signal(), "host"), { name: "SampleMismatch" });
  }
  assert.equal(calls, 8);
});

test("role lookup includes inherited grants and command discovery requires both commands", async () => {
  let disabled=false;
  const api=load({ fetch: async url => {
    if (url.includes("authorization/roles/")) return Response.json({entry:[{name:"operator",content:{
      capabilities:["search"], imported_capabilities:["ssne_use_ask_ai"]}}]});
    const name=url.includes("/fit?")?"fit":"apply";
    return Response.json({entry:[{name,content:{disabled:disabled && name==="fit"}}]});
  }});
  assert.deepEqual(await api.checkAskRole("operator","standalone",signal()),[]);
  assert.deepEqual(await api.checkAskRole("operator","toolkit",signal()),["apply_ai_commander_command"]);
  await assert.rejects(api.checkAskRole("../admin","standalone",signal()));
  assert.ok(await api.checkAnalysisCommands(signal()));
  disabled=true;
  assert.equal(await api.checkAnalysisCommands(signal()),false);
});
