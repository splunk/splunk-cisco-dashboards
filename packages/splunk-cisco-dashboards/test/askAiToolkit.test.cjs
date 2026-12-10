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
function load({ fetch, oneShot, catalogue = [], username = "codex" } = {}) {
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
  assert.match(answer.search.spl, /splunk_server=local count=0 strict=true\n\| stats count/);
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
  const sent = JSON.parse(prompt.slice(prompt.lastIndexOf('\n') + 1));
  assert.ok(prompt.length <= 14000);
  assert.ok(sent.examples.length > 0 && sent.examples.length < examples.length);
  assert.equal(sent.conversation.length, 3);
  assert.deepEqual(sent.conversation[2], { question: "Which time bucket?", answer: "By day." });
  assert.equal(sent.lastDraft, "index=devices | stats count");
});

test("explaining an earlier draft uses its exact SPL and returns only an explanation", async () => {
  let sent;
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    sent = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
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
    assert.equal(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)).selectedSpl, spl);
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

test("saving a reviewed draft parses it without execution and recovers an existing matching stanza on retry", async () => {
  const calls = [];
  const draft = { title: "Device counts", spl: "index=devices | stats count" };
  const id = load().createAskAiDraftId(new Date("2026-11-24T15:30:42Z"));
  const catalogue = [{
    id, ownerApp: "splunk-cisco-dashboards", searchName: draft.title, search: `search ${draft.spl}`,
  }];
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
  assert.match(calls[1].url, /configs\/conf-searchbase/);
  const saved = calls[1].options.body;
  assert.equal(saved.get("name"), id);
  assert.equal(saved.get("search_name"), draft.title);
  assert.equal(saved.get("search"), catalogue[0].search);
  assert.equal(saved.get("search_author"), "codex");
  assert.equal(saved.get("updated_author"), "codex");
  assert.equal(saved.get("search_origin"), "custom");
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
  const catalogue = [{ id: "ask_ai_test", ownerApp: "splunk-cisco-dashboards", searchName: draft.title, search: `search ${draft.spl}` }];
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

  await assert.rejects(load({ username: "", fetch: async () => assert.fail("No save without an author") })
    .saveDraftToSearchbase(draft, "ask_ai_test", { description: "" }, new AbortController().signal), /signed-in author/);
});

test("manual review parses the displayed macro draft before writing and never dispatches it", async () => {
  const draft = { title: "Reviewed macro", spl: "index=example `custom_filter` | stats count" };
  const id = "ask_ai_review_test";
  const catalogue = [{ id, ownerApp: "splunk-cisco-dashboards", searchName: draft.title, search: `search ${draft.spl}` }];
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
    assert.equal(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)).selectedSpl, spl);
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
    const payload = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    assert.equal(payload.selectedSpl, spl);
    assert.deepEqual(payload.examples, []);
    return { results: [{ ai_result_1: JSON.stringify({ ...answer, citation: 1 }) }] };
  } });
  const signal = new AbortController().signal;
  const first = question + "\n```spl\n" + spl + "\n```";
  assert.equal(askAiIntent(question), "explain");
  assert.deepEqual(await askModel(first, [], "approved", [], signal), answer);
  assert.deepEqual(await askModel(question, [], "approved", [{ question: first, answer }], signal), answer);
  assert.deepEqual(await askModel(question, [], "approved", [], signal),
    { explanation: "Paste the SPL you would like me to explain." });
});

test("follow-up time ranges stay in the question and the most recent recommendation supplies exact SPL", async () => {
  const draft = "index=devices | timechart count by site";
  const saved = "index=wan | timechart avg(loss) by transport";
  const payloads = [];
  const { askModel } = load({ oneShot: async ({ search }) => {
    const prompt = decodeURIComponent(search.match(/urldecode\("([^"]+)"\)/)[1]);
    payloads.push(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)));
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
