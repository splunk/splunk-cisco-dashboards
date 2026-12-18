"use strict";
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { act, createElement: h } = React;
const { Window } = require("happy-dom");

// Exercise the actual React state, forms and buttons. Ports for the drawer and
// select menu rely on browser layout and are represented by inline DOM here.
const win = new Window({ url: "http://localhost/en-US/app/test/workspace" });
after(() => win.happyDOM.close());
async function render(t, file, overrides, props = {}) {
  const globals = { window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ["HTMLElement", "HTMLTextAreaElement", "HTMLInputElement", "SVGElement", "Node", "Element",
    "ResizeObserver", "MutationObserver", "IntersectionObserver", "ShadowRoot", "Document", "CSS", "navigator"]) globals[name] = win[name];
  for (const name of ["requestAnimationFrame", "cancelAnimationFrame", "getComputedStyle", "matchMedia"]) globals[name] = win[name].bind(win);
  const restore = [];
  for (const [name, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    restore.push(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  const container = win.document.createElement("div");
  win.document.body.appendChild(container);
  const anchor = win.document.createElement("div");
  container.appendChild(anchor);
  const root = require("react-dom/client").createRoot(anchor);
  const dock = overrides.withDock ? win.document.createElement("div") : undefined;
  if (dock) {
    container.appendChild(dock);
    Object.defineProperty(container, "clientWidth", { get: () => win.innerWidth });
  }
  t.after(async () => {
    await act(async () => root.unmount());
    restore.forEach((restoreGlobal) => restoreGlobal());
    container.remove();
  });
  const Select = ({ children, value, disabled, onChange, elementRef }) => h("select", {
    ref: elementRef, value, disabled, onChange: (e) => onChange(e, { value: e.target.value }),
  }, children);
  Select.Option = ({ value, label }) => h("option", { value }, label);
  const Drawer = ({ open, children, width }) => open ? h("div", { role: "dialog", style: { width } }, children) : null;
  Drawer.Header = ({ children }) => h("header", null, children);
  Drawer.Footer = () => null;
  Drawer.Body = ({ children }) => h("main", null, children);
  const settings = { enabled: true, writable: true, canUseToolkit: true, canUseModel: true, provider: "toolkit", connection: "approved", standaloneId: "" };
  const service = {
    getAskAiSettings: async () => settings, aiToolkitUrl: () => "/connections", askAiSetupUrl: () => "/setup?setup=1&tool=ask-ai#ask-ai",
    isValidAiConnection: (name) => Boolean(name), isNexusAccountCountQuestion: () => false,
    askAiIntent: () => "draft", isTileExplanation: (text) => text.startsWith("Explain this tile"),
    isWorkspaceQuestion: (text) => /this workspace|which tiles/i.test(text),
    canValidateDraft: () => true, checkGeneratedDraft: async (answer) => ({ answer, check: "valid" }),
    ...overrides,
  };
  const dependencies = {
    "@splunk/react-ui/Select": Select, "@splunk/react-ui/Drawer": dock ? require("@splunk/react-ui/Drawer") : Drawer,
    "@splunk/splunk-utils/search": { addLeadingSearchCommand: (spl) => "search " + spl },
    "@/common/icons/SuiIcon": { Sparkles: () => null, ArrowUp: () => null, Maximize2: () => null, Minimize2: () => null, Plus: () => null },
    "@/common/components/workspace/workspaceAddHelp": {},
    "@/common/lib/utils": { cn: (...values) => values.join(" ") },
    "@/common/config/insightsWorkspaces": {
      getCurrentSplunkUsername: () => overrides.username ?? "",
      userScopedStorageKey: (key) => key + ":" + overrides.username,
    },
    "@/common/lib/searchbase": { isSearchBaseInstalled: async () => true },
    "@/common/lib/splunkSearchUrl": { splunkSearchAppUrl: (q, range) => "/search?" + new URLSearchParams({ q, ...range }),
      splunkSearchbaseUrl: (id) => "/searchbase/" + id },
    "@/common/services/searchbaseCatalogue": { getSearchbaseCatalogue: overrides.getSearchbaseCatalogue ?? (async () => overrides.catalogue || []) },
    "@/common/services/askSearchbase": { ASK_SEARCHBASE_QUESTION_LIMIT: 500, rankSearchbaseMatches: (rows) => rows,
      rankAssistantSearchMatches: (rows) => ({ matches: rows, examples: rows }) },
    "@/common/services/askInvestigation": overrides.investigation ?? { investigationScope: () => undefined },
    "@/common/services/askAiToolkit": service, "../services/askAiToolkit": service,
    "../services/standaloneGateway": { standaloneAccess: overrides.standaloneAccess, configureHostedModel: overrides.configureHostedModel },
  };
  function component(name) {
    const source = fs.readFileSync(path.join(__dirname, "../src/main/webapp/common/components", name + ".tsx"), "utf8");
    const output = ts.transpileModule(source, { compilerOptions: {
      jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
    } }).outputText;
    const exports = {};
    new Function("require", "exports", output)((id) => dependencies[id] ?? require(id), exports);
    return exports;
  }
  dependencies["@/common/components/SplSyntax"] = component("SplSyntax");
  dependencies["@/common/components/AskAiIcon"] = component("AskAiIcon");
  dependencies["@/common/components/AskAiExplanation"] = component("AskAiExplanation");
  dependencies["@/common/components/workspace/SearchbaseDrilldownGuidance"] = component("workspace/SearchbaseDrilldownGuidance");
  const exports = component(file);
  const { SplunkThemeProvider } = require("@splunk/themes");
  const mount = (extra) => act(async () => root.render(h(SplunkThemeProvider, { family: "prisma", density: "comfortable", colorScheme: "dark" },
    h(exports.default, { dock, ...props, ...extra }))));
  await mount();
  const get = (q) => container.querySelector(q);
  const button = (label) => Array.from(container.querySelectorAll("button")).find((el) =>
    el.textContent.trim() === label || el.getAttribute("aria-label") === label);
  const disabled = (el) => el.disabled || el.getAttribute("aria-disabled") === "true";
  const click = async (label) => {
    const control = button(label);
    assert.ok(control && !disabled(control), label + " must be available. " + container.textContent.slice(0, 300));
    await act(async () => control.click());
  };
  const choose = async (index, value) => act(async () => {
    const select = container.querySelectorAll("select")[index];
    select.value = value;
    select.dispatchEvent(new win.Event("change", { bubbles: true }));
  });
  const approve = () => act(async () => get('input[type="checkbox"]').click());
  return { get, click, button, choose, mount, dock, disabled, approve, text: () => container.textContent };
}

test("setup tests the explicitly selected connection, saves once on success and keeps the Toolkit name", async (t) => {
  const saves = [];
  const tests = [];
  const ui = await render(t, "AskAiSetup", {
    standaloneAccess: async () => ({ ids: ["alpha", "beta"] }),
    testAskAiConnection: async (target) => {
      tests.push(target);
      if (target.standaloneId === "alpha") throw Error("offline");
    },
    saveAskAiSettings: async (...args) => saves.push(args),
  });
  await ui.click("Manage connections");
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /2 models are available/);
  assert.equal(ui.disabled(ui.button("Test and enable")), true);
  await ui.choose(1, "alpha");
  await ui.approve();
  await ui.click("Test and enable");
  assert.match(ui.text(), /test failed/);
  assert.deepEqual(saves, []);
  await ui.choose(1, "beta");
  assert.doesNotMatch(ui.text(), /test failed/);
  await ui.approve();
  await ui.click("Test and enable");
  assert.equal(tests[1].provider, "standalone");
  assert.equal(tests[1].standaloneId, "beta");
  assert.deepEqual(saves, [["standalone", "beta", true]]);
  await ui.click("Setup");
  assert.match(ui.text(), /enabled with Standalone AI using beta/);
  await ui.click("Manage connections");
  await ui.choose(0, "toolkit");
  assert.equal(ui.get("input").value, "approved");
  await ui.click("Disable Ask AI");
  assert.equal(saves[1][2], false);
  assert.match(ui.text(), /Find searches remains available/);
});

test("no standalone models leaves the working Toolkit configuration untouched", async (t) => {
  const ui = await render(t, "AskAiSetup", { standaloneAccess: async () => ({ ids: [] }) });
  await ui.click("Manage connections");
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /No models are available/);
  assert.equal(ui.disabled(ui.button("Test and enable")), true);
  await ui.click("Setup");
  assert.match(ui.text(), /enabled with AI Toolkit using approved/);
});

const workspace = { context: "Network", showLabel: true, range: { earliest: "-2h", latest: "now" },
  panels: [{ title: "Loss", id: "packet", section: "Links", spl: "index=edges | stats count" }] };

test("the real west handle resizes with arrows and drag, clamps and saves only the chosen width", async (t) => {
  const original = win.innerWidth;
  const key = "scd:ask-ai:width:one";
  t.after(() => { win.innerWidth = original; win.localStorage.removeItem(key); });
  win.innerWidth = 1200;
  win.localStorage.setItem(key, "invalid");
  const ui = await render(t, "AskAi", {username: "one"}, workspace);
  await ui.click("Ask AI");
  const width = () => ui.get('[role="dialog"]').style.width;
  const viewport = async (size) => act(async () => {
    win.innerWidth = size;
    win.dispatchEvent(new win.Event("resize"));
  });
  assert.equal(width(), "560px");
  const resize = ui.get('[data-test="resize"]');
  Object.defineProperty(resize, "offsetWidth", { get: () => parseInt(width(), 10) });
  const handle = ui.button("Resize west");
  const arrow = async (key) => act(async () => handle.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true })));
  await arrow("ArrowLeft");
  assert.equal(width(), "592px");
  await arrow("ArrowRight");
  await arrow("ArrowRight");
  assert.equal(width(), "560px");
  await act(async () => handle.dispatchEvent(new win.MouseEvent("mousedown", { clientX: 640, bubbles: true })));
  await act(async () => win.document.dispatchEvent(new win.MouseEvent("mousemove", { clientX: 30, bubbles: true })));
  await act(async () => win.document.dispatchEvent(new win.MouseEvent("mouseup", { bubbles: true })));
  assert.equal(width(), "960px");
  assert.equal(win.localStorage.getItem(key), "960");
  await viewport(900);
  assert.equal(width(), "720px");
  await viewport(375);
  assert.equal(width(), "375px");
  assert.ok(!ui.button("Resize west") && !ui.button("Widen"));
  await viewport(1200);
  assert.equal(width(), "960px");
  await ui.click("Reset width");
  assert.equal(width(), "560px");
  assert.equal(win.localStorage.getItem(key), null);
  await ui.click("Widen");
  assert.equal(width(), "800px");
  assert.equal(win.localStorage.getItem(key), "800");
});

test("Find searches restores the current user's choice without changing other users' widths", async (t) => {
  const key = "scd:ask-ai:width:";
  win.localStorage.setItem(key + "one", "612");
  win.localStorage.setItem(key + "two", "680");
  t.after(() => { for (const name of ["one", "two"]) win.localStorage.removeItem(key + name); });
  const ui = await render(t, "AskAi", { username: "two", getAskAiSettings: async () => ({enabled: false}) }, workspace);
  await ui.click("Find searches");
  assert.equal(ui.get('[role="dialog"]').style.width, "680px");
  await ui.click("Reset width");
  assert.equal(win.localStorage.getItem(key + "one"), "612");
  assert.equal(win.localStorage.getItem(key + "two"), null);
});

test("workspace tile, Stop, late answer and context switch are isolated from the next chat", async (t) => {
  const pending = Promise.withResolvers();
  let invocation;
  const ui = await render(t, "AskAi", {
    askModel: async (...args) => { invocation = args; return pending.promise; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(2, "packet");
  await ui.click("Explain this tile");
  assert.equal(invocation[6].panel.spl, workspace.panels[0].spl);
  assert.match(ui.text(), /Explaining the selected SPL/);
  await ui.click("Stop");
  assert.equal(invocation[4].aborted, true);
  assert.match(ui.get('textarea:not([aria-hidden="true"])').value, /Explain this tile/);
  assert.doesNotMatch(ui.text(), /Searchbase matches/);
  await act(async () => pending.resolve({ explanation: "stale reply" }));
  assert.doesNotMatch(ui.text(), /stale reply/);
  await ui.mount({ context: "Different workspace" });
  assert.equal(ui.get('textarea:not([aria-hidden="true"])').value, "");
  assert.equal(ui.get('option[value="packet"]').parentElement.value, "");
});

test("Explain this tile and its retry only use the selected SPL, with no unrelated catalog results", async (t) => {
  let catalogReads = 0;
  const uses = [];
  const ui = await render(t, "AskAi", {
    getSearchbaseCatalogue: async () => { catalogReads++; return []; },
    askModel: async (...args) => {
      uses.push([args[5], args[6].panel?.title]);
      if (uses.length === 1) throw Error("offline");
      return { explanation: "Counts edge events." };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(2, "packet");
  await ui.click("Explain this tile");
  assert.match(ui.text(), /couldn’t explain this SPL/);
  await ui.click("Try Ask AI again");
  assert.equal(catalogReads, 0);
  assert.deepEqual(uses, Array(2).fill([workspace.panels[0].spl, "Loss"]));
  assert.match(ui.text(), /Counts edge events/);
  assert.doesNotMatch(ui.text(), /Searchbase matches/);
});

test("Clear tile keeps prior replies but drops the tile definition from follow-up context", async (t) => {
  const inputs = [];
  const ui = await render(t, "AskAi", {
    askModel: async (...args) => {
      inputs.push({ previous: args[3], spl: args[5], panel: args[6].panel });
      return { explanation: "Counts edge events." };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(2, "packet");
  await ui.click("Explain this tile");
  await ui.click("Clear tile");
  await act(async () => {
    const box = ui.get('textarea:not([aria-hidden="true"])');
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(box, "What does this SPL return?");
    box.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await ui.click("Send");
  assert.equal(inputs[1].panel, undefined);
  assert.equal(inputs[1].spl, undefined);
  assert.equal(inputs[1].previous[0].answer.explanation, "Counts edge events.");
  assert.doesNotMatch(JSON.stringify(inputs[1].previous), /index=edges/);
});

test("assistant draft keeps Search and Searchbase actions, range and status, and New chat clears it", async (t) => {
  const ui = await render(t, "AskAi", {
    askModel: async () => ({ explanation: "drafted", search: { title: "Failures", spl: "index=auth | stats count" } }),
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  assert.match(ui.text(), /Splunk accepted the syntax/);
  assert.ok(ui.button("Add to Searchbase"));
  const url = new URL(ui.get('a[href*="/search?"]').href);
  assert.equal(url.searchParams.get("q"), "search index=auth | stats count");
  assert.equal(url.searchParams.get("earliest"), "-2h");
  await ui.click("New chat");
  await ui.click("Cancel");
  assert.ok(ui.button("New chat"));
  await ui.click("New chat");
  await ui.click("Clear conversation");
  assert.doesNotMatch(ui.text(), /drafted/);
});

for (const cited of [false, true]) {
  test(`draft classification uses ${cited ? "the cited source" : "neutral defaults"} even with an unrelated first match`, async t => {
    const other = { ownerApp: "test", id: "unrelated", category: "Wireless", subCategory: "Clients",
      searchName: "Wireless clients", search: "index=wireless", tags: ["Catalyst Center"], description: "" };
    const match = { ownerApp: "test", id: "events", category: "Data Center", subCategory: "Events",
      searchName: "Fabric events", search: "index=aci", tags: ["ACI"], description: "" };
    const ui = await render(t, "AskAi", {
      catalogue: [other, match],
      askModel: async () => ({ explanation: "Fabric faults", search: { title: "Faults", spl: "index=aci type=fault" },
        source: cited ? { id: match.id, ownerApp: match.ownerApp } : undefined }),
    }, workspace);
    await ui.click("Ask AI");
    await ui.click("Draft SPL for failed logins by hour");
    await ui.click("Add to Searchbase");
    await ui.click("Classification");
    const panel = ui.get("article:has(input)");
    const [category, subcategory] = panel.querySelectorAll("select");
    assert.equal(category.value, cited ? "Data Center" : "Custom");
    assert.equal(subcategory.value, cited ? "Events" : "Search");
    assert.equal(Array.from(panel.querySelectorAll("input")).at(-1).value, cited ? "Ask AI, ACI" : "Ask AI");
    assert.ok(Array.from(category.options).some(option => option.value === "Wireless"));
    await ui.click("Cancel");
    assert.ok(ui.button("Add to Searchbase"));
  });
}

test("switching workspaces during a pending answer drops the old request and its context", async (t) => {
  const pending = Promise.withResolvers();
  let signal;
  const ui = await render(t, "AskAi", {
    askModel: async (...args) => { signal = args[4]; return pending.promise; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  await ui.mount({ context: "Next workspace" });
  assert.equal(signal.aborted, true);
  await act(async () => pending.resolve({ explanation: "previous workspace" }));
  assert.doesNotMatch(ui.text(), /previous workspace|Stop/);
});

test("failed model request retains the question, displays catalog matches and allows a retry", async (t) => {
  const ui = await render(t, "AskAi", {
    catalogue: [{ id: "loss", ownerApp: "test", searchName: "Loss by transport", search: "index=wan | stats count", tags: [], category: "WAN", subCategory: "Loss", description: "" }],
    askModel: async () => { throw Error("private diagnostics"); },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Find a search for WAN packet loss");
  assert.ok(ui.button("Try Ask AI again"));
  assert.match(ui.get('textarea:not([aria-hidden="true"])').value, /WAN packet loss/);
  assert.match(ui.text(), /Use the Searchbase matches/);
  assert.match(ui.text(), /Loss by transport/);
  assert.doesNotMatch(ui.text(), /private diagnostics/);
});

test("a user without either provider can still find catalog searches", async (t) => {
  const ui = await render(t, "AskAi", {
    getAskAiSettings: async () => ({ enabled: true, provider: "standalone", canUseModel: false, canUseToolkit: true }),
  }, workspace);
  await ui.click("Find searches");
  assert.match(ui.text(), /What are you looking for/);
  assert.doesNotMatch(ui.text(), /Ask AI|Send|Explain this tile/);
});

test("missing endpoint after installation does not blame the model or change providers", async (t) => {
  const ui = await render(t, "AskAiSetup", {
    standaloneAccess: async () => { throw new DOMException("not found", "MissingEndpoint"); },
  });
  await ui.click("Manage connections");
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /could not find the Standalone AI endpoint/);
  await ui.click("Setup");
  assert.match(ui.text(), /enabled with AI Toolkit/);
  assert.doesNotMatch(ui.text(), /Could not reach/);
});

test("standalone access denial explains role requirements without suggesting endpoint changes", async (t) => {
  const ui = await render(t, "AskAiSetup", {
    standaloneAccess: async () => { throw new DOMException("denied", "AccessDenied"); },
  });
  await ui.click("Manage connections");
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /Access denied.*ssne_use_ask_ai/);
  assert.doesNotMatch(ui.text(), /Could not reach/);
  assert.equal(ui.disabled(ui.button("Test and enable")), true);
});

test("a dated investigation opens with its own range and retains draft actions", async (t) => {
  const day = "2026-12-05";
  const range = { earliest: "1796446800", latest: "1796533200" };
  const ui = await render(t, "AskAi", {
    investigation: {
      investigationScope: () => ({ day }), eventSearch: () => undefined,
      discover: async scope => ({ range, scope, fields: ["dn"], sources: [], indexes: [], types: [], notes: [], sourceHints: ["app:log"] }),
      applyScope: answer => answer,
    },
    askModel: async (_q, _ex, _settings, _chat, _signal, _spl, context) => {
      assert.deepEqual(context.range, range);
      assert.deepEqual(context.evidence.fields, ["dn"]);
      return { explanation: "Individual events", search: { title: "Investigation", spl: "index=example" } };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  const url = new URL(ui.get('a[href*="/search?"]').href);
  assert.equal(url.searchParams.get("earliest"), range.earliest);
  assert.equal(url.searchParams.get("latest"), range.latest);
  assert.match(ui.text(), /2026-12-05 .*Splunk time/);
  assert.match(ui.text(), /Sources and checks · MCP sourcetypes used/);
  assert.ok(ui.button("Add to Searchbase"));
});

test("a model failure preserves the scoped event search and tells the user how it was created", async t => {
  const answer = { explanation: "Unconfirmed scope", search: { title: "Event investigation", spl: "index=lab" } };
  const ui = await render(t, "AskAi", {
    investigation: {
      investigationScope: () => ({ events: true }), eventSearch: () => answer,
      discover: async scope => ({ scope, fields: [], sources: [], indexes: [], types: [], notes: [] }),
      applyScope: () => answer,
    },
    askModel: async () => { throw new Error("truncated"); },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  assert.match(ui.text(), /model didn’t return field suggestions/);
  assert.match(ui.text(), /Unconfirmed scope/);
  assert.ok(ui.button("Add to Searchbase"));
});

test("chart replies separate fields, steps and expandable notes without repeating the saved plain text", async t => {
  const chart = {
    fields: ["_time", "Failure Rate %", "Region, Site", "LongField".repeat(30)],
    notes: ["Splunk chooses the bucket width.", "With cont=false, timechart leaves gaps unfilled."],
    narrative: [
      "Counts authentication attempts.", "1.", "Use `eval` for the failure flag.", "2. Compute the percentage.",
      "`_time`: the timestamp of each bucket.", "**Failure Rate %**: per-bucket percentage.",
      "Region, Site — site name.", "Limits: some buckets may be empty.",
    ].join("\n"),
  };
  const ui = await render(t, "AskAi", {
    askModel: async () => ({ explanation: "Plain-text copy", chart }),
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(2, "packet");
  await ui.click("Explain this tile");
  assert.match(ui.text(), /Counts authentication attempts.*Output fields \(4\).*How it works/s);
  assert.doesNotMatch(ui.text(), /Plain-text copy/);
  assert.deepEqual([...ui.get('ul[aria-label="Output fields"]').children].map(li => li.textContent), chart.fields);
  assert.equal(ui.get("ol").children.length, 2);
  assert.equal(ui.get("ol [data-spl-token=command]").textContent, "eval");
  await ui.click("What the fields mean");
  assert.deepEqual([...ui.get("dl").querySelectorAll("dt")].map(dt => dt.textContent), chart.fields.slice(0, 3));
  assert.equal(ui.get("dd").textContent, "the timestamp of each bucket.");
  await ui.click("Time buckets and empty results");
  assert.match(ui.text(), /timechart leaves gaps unfilled/);
  assert.match(ui.text(), /Limits: some buckets may be empty/);
});

test("plain replies format lists, emphasis, and copyable SPL without interpreting HTML or external media", async t => {
  const code = 'index=orders\n| stats count by region';
  const explanation = ['### Result', '**Example** using `stats`', '- One', '- Two', '3. Three', '4. Four',
    '```spl', code, '```', '<img src="external" onerror="bad()">', '[click](javascript:bad())'].join('\n');
  const ui = await render(t, "AskAi", { askModel: async () => ({ explanation }) }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  assert.equal(ui.get("article h3").textContent, "Result");
  assert.equal(ui.get("article p strong").textContent, "Example");
  assert.equal(ui.get("article ol").start, 3);
  assert.equal(ui.get("article ul").children.length, 2);
  assert.equal(ui.get("article pre").textContent, code);
  assert.equal(ui.get("article img,article script,article a"), null);
  assert.match(ui.text(), /<img src=/);
});

test("WAN search details separate guidance, numbered steps, safe links and metadata, and preserve the selected search", async t => {
  const id = "monitoring_sdwan_transport_health_trend";
  const raw = fs.readFileSync(path.join(__dirname, "../src/main/resources/splunk/default/searchbase.conf"), "utf8")
    .split("[" + id + "]")[1].split("\n[")[0];
  const field = key => raw.split("\n" + key + " = ")[1].split(/(?<!\\)\n/)[0].replace(/\\\n/g, "\n");
  const record = { id, searchName: field("search_name"), ownerApp: "test", search: field("search"),
    tags: field("tags").split(","), defaultViz: field("default_viz"), category: field("category"),
    subCategory: field("sub_category"), description: field("description"), solution: field("solution"),
    explanation: field("explanation"), relatedInfo: field("related_info"), executionPlan: field("execution_plan") };
  const ui = await render(t, "AskAi", { catalogue: [record], askModel: async (...args) => {
    if (!args[5]) return { explanation: "Loss by transport", source: { ownerApp: "test", id } };
    return { localExplanation: true, explanation: args[5] === record.search ? "Exact selection" : "Wrong selection" };
  } }, workspace);
  await ui.click("Ask AI");
  await ui.click("Find a search for WAN packet loss");
  await ui.click("Searchbase matches (1)");
  await ui.click("Search details");
  assert.match(ui.text(), /Description.*Explanation.*Suggested actions/s);
  assert.doesNotMatch(ui.text(), /Suggested Actions/);
  // DOMPurify with happy-dom strips the outer list wrapper. Check the individual items here.
  assert.equal(ui.get("section li").parentElement.children.length, 2);
  assert.equal(ui.get("section code").textContent, "cisco:sdwan:tunnelhealth");
  await ui.click("Execution plan");
  assert.equal(ui.get("h4").closest("article").querySelectorAll("li").length, 4);
  await ui.click("Related information");
  assert.equal(ui.get('a[href^="https://www.cisco.com"]').getAttribute("rel"), "noopener noreferrer");
  await ui.click("Search metadata");
  assert.equal(ui.get("dl ul").children.length, 4);
  assert.equal(ui.get("dd code").textContent, id);
  await ui.click("Explain this search");
  assert.match(ui.text(), /comes from the selected SPL.*Exact selection/s);
  assert.match(ui.text(), /Loss by transport/);
});

test("explanation failures distinguish a timeout from unreadable output and retain retry context", async t => {
  let attempts = 0;
  const ui = await render(t, "AskAi", { askModel: async () => {
    attempts++;
    throw Object.assign(new Error("private diagnostics"), { name: attempts === 1 ? "TimeoutError" : "UnreadableReply" });
  } }, workspace);
  await ui.click("Ask AI");
  await ui.choose(2, "packet");
  await ui.click("Explain this tile");
  assert.match(ui.text(), /explanation timed out/);
  await ui.click("Try Ask AI again");
  assert.match(ui.text(), /empty or unreadable/);
  assert.doesNotMatch(ui.text(), /private diagnostics|Check the AI Toolkit model connection/);
});

test("a workspace dock is nonmodal and keeps a separate width across drag, keyboard, close and resize", async (t) => {
  const original = win.innerWidth;
  const key = "scd:ask-ai:dock-width:dock-tester";
  const oldKey = "scd:ask-ai:width:dock-tester";
  t.after(() => {
    win.innerWidth = original;
    win.localStorage.removeItem(key);
    win.localStorage.removeItem(oldKey);
  });
  win.innerWidth = 1600;
  win.localStorage.setItem(oldKey, "810");
  const ui = await render(t, "AskAi", { withDock: true, username: "dock-tester" }, workspace);
  const launcher = ui.button("Ask AI");
  assert.equal(launcher.getAttribute("aria-expanded"), "false");
  await ui.click("Ask AI");
  const width = () => ui.dock.querySelector("aside").style.width;
  assert.equal(width(), "380px");
  assert.equal(ui.get('[role="dialog"]'), null);
  assert.equal(launcher.getAttribute("aria-expanded"), "true");
  assert.equal(launcher.getAttribute("aria-controls"), ui.get("aside").id);
  const input = ui.get('textarea:not([aria-hidden="true"])');
  assert.ok(input === win.document.activeElement);
  const resize = ui.get('[data-test="resize"]');
  Object.defineProperty(resize, "offsetWidth", { get: () => parseInt(width(), 10) });
  const handle = ui.button("Resize west");
  await act(async () => handle.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
  assert.equal(width(), "404px");
  await act(async () => handle.dispatchEvent(new win.MouseEvent("mousedown", { clientX: 1110, bubbles: true })));
  await act(async () => win.document.dispatchEvent(new win.MouseEvent("mousemove", { clientX: 150, bubbles: true })));
  await act(async () => win.document.dispatchEvent(new win.MouseEvent("mouseup", { bubbles: true })));
  assert.equal(width(), "720px");
  assert.equal(win.localStorage.getItem(key), "720");
  const viewport = (size) => act(async () => {
    win.innerWidth = size;
    win.dispatchEvent(new win.Event("resize"));
  });
  await viewport(1200);
  assert.equal(width(), "480px");
  await viewport(330);
  assert.equal(width(), "330px");
  assert.ok(!ui.button("Resize west"));
  assert.equal(win.localStorage.getItem(key), "720");
  await viewport(1600);
  assert.equal(width(), "720px");
  await act(async () => input.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.ok(win.document.activeElement === launcher);
  assert.ok(!ui.get("aside"));
  await ui.click("Ask AI");
  assert.equal(width(), "720px");
  await ui.click("Reset width");
  assert.equal(width(), "380px");
  assert.equal(win.localStorage.getItem(key), null);
  assert.equal(win.localStorage.getItem(oldKey), "810");
  await ui.click("Widen");
  assert.equal(width(), "720px");
  await ui.click("Close");
  assert.equal(launcher.getAttribute("aria-expanded"), "false");
});

test("workspace details summarize the scope and leave the full tile list in the picker", async (t) => {
  const panels = Array.from({ length: 18 }, (_, i) => ({
    id: String(i), title: "Device health " + i, section: "Group " + (i % 5), spl: "index=devices",
  }));
  const ui = await render(t, "AskAi", { withDock: true }, { ...workspace, panels });
  await ui.click("Ask AI");
  await ui.click("Reading workspace · Last 24 hours");
  const details = () => Array.from(ui.get("dl").querySelectorAll("dd"), el => el.textContent);
  assert.deepEqual(details(), ["Network", "18 tiles across 5 sections", "approved"]);
  assert.equal(ui.get("select").options.length, 19);
  await ui.choose(0, "17");
  assert.deepEqual(details(), ["Network", "Group 2", "Device health 17", "approved"]);
  await ui.choose(0, "");
  await ui.mount({ panels: workspace.panels });
  assert.equal(details()[1], "1 tile in 1 section");
  await ui.mount({ panels: [] });
  assert.equal(details()[1], "No visible tiles");
});

test("workspace questions bypass search discovery, cite the chosen tile and keep its exact SPL for the next explanation", async (t) => {
  const original = win.innerWidth;
  win.innerWidth = 1440;
  t.after(() => { win.innerWidth = original; });
  const revealed = [];
  const response = Promise.withResolvers();
  const calls = [];
  let overview;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askWorkspace: async (...args) => { overview = args; return response.promise; },
    askModel: async (...args) => { calls.push(args); return { explanation: "Counts events from edges." }; },
    getSearchbaseCatalogue: async () => { throw new Error("Overview must not ask for other searches."); },
  }, { ...workspace, onReveal: (id) => { revealed.push(id); return true; } });
  await ui.click("Ask AI");
  await ui.click("What does this workspace show?");
  assert.equal(overview[1], "Network");
  assert.equal(overview[3].earliest, "-2h");
  assert.match(ui.text(), /Thinking about this workspace/);
  await act(async () => overview[7]("A partial answer"));
  assert.match(ui.text(), /A partial answer/);
  await act(async () => response.resolve({ explanation: "Check Loss.", tiles: [{ id: "packet", title: "Loss", section: "Links" }] }));
  assert.doesNotMatch(ui.text(), /partial answer/);
  await ui.click("Show Loss in Links");
  assert.deepEqual(revealed, ["packet"]);
  assert.equal(ui.get("select").value, "packet");
  await ui.click("Explain this tile");
  assert.equal(calls[0][5], workspace.panels[0].spl);
  assert.match(ui.text(), /Counts events from edges/);
  assert.match(ui.text(), /Earlier messages/);
  await ui.mount({ panels: [] });
  assert.ok(!ui.button("Show Loss in Links"));
  assert.match(ui.text(), /No longer visible/);
  assert.ok(!ui.button("Clear tile"));
  await ui.click("New chat");
  await ui.click("Clear conversation");
  assert.doesNotMatch(ui.text(), /Counts events from edges/);
});

test("launching from a tile focuses the prompt and Escape returns to the menu trigger", async (t) => {
  const trigger = win.document.createElement("button");
  win.document.body.appendChild(trigger);
  t.after(() => trigger.remove());
  const requested = { id: "packet", trigger };
  const ui = await render(t, "AskAi", { withDock: true }, workspace);
  await ui.mount({ tileRequest: requested });
  assert.equal(ui.get("select").value, "packet");
  const input = ui.get('textarea:not([aria-hidden="true"])');
  assert.ok(input === win.document.activeElement);
  assert.match(input.placeholder, /Loss/);
  await act(async () => input.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.ok(win.document.activeElement === trigger);
  await ui.mount({ tileRequest: requested, panels: [...workspace.panels] });
  assert.ok(!ui.get("aside"));
  await ui.mount({ tileRequest: { ...requested } });
  assert.ok(ui.get("aside"));
  await ui.mount({ contextId: "other", panels: [] });
  assert.ok(!ui.button("Explain this tile"));
});

test("stopping a workspace question drops partial content and ignores a late reply", async (t) => {
  let request;
  const response = Promise.withResolvers();
  const ui = await render(t, "AskAi", {
    withDock: true, askWorkspace: async (...args) => { request = args; return response.promise; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Which tiles should I check first?");
  await act(async () => request[7]("Partial text"));
  await ui.click("Stop");
  assert.equal(request[6].aborted, true);
  await act(async () => response.resolve({ explanation: "Stale answer", tiles: [] }));
  assert.doesNotMatch(ui.text(), /Stale answer|Partial text/);
  assert.equal(ui.get('textarea:not([aria-hidden="true"])').value, "Which tiles should I check first?");
});

test("the workspace's catalogue-only mode works in the same dock with no AI controls", async (t) => {
  const ui = await render(t, "AskAi", { withDock: true, getAskAiSettings: async () => ({ enabled: false }) }, workspace);
  await ui.click("Find searches");
  assert.equal(ui.get('aside').getAttribute('aria-label'), 'Find searches');
  assert.ok(!ui.get("textarea") && !ui.button("Send"));
  assert.ok(ui.get("input") === win.document.activeElement);
  await ui.click("Close");
  assert.ok(!ui.get("aside"));
});

test("a floating dock yields to a covered dashboard control without moving the user's focus", async (t) => {
  const original = win.innerWidth;
  win.innerWidth = 850;
  t.after(() => { win.innerWidth = original; });
  const ui = await render(t, "AskAi", { withDock: true }, workspace);
  const control = win.document.createElement("button");
  ui.dock.parentElement.appendChild(control);
  ui.dock.getBoundingClientRect = () => ({ left: 470 });
  let right = 420;
  control.getBoundingClientRect = () => ({ right });
  await ui.click("Ask AI");
  await act(async () => control.focus());
  assert.ok(ui.get("aside"));
  await act(async () => ui.get('textarea:not([aria-hidden="true"])').focus());
  right = 830;
  await act(async () => control.focus());
  assert.ok(!ui.get("aside"));
  assert.ok(win.document.activeElement === control);
});

test("a disabled composer falls back to the dock heading on reopen, tile selection and clear", async (t) => {
  const validation = Promise.withResolvers();
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async () => ({ explanation: "Drafted", search: { title: "Failures", spl: "index=auth | stats count" } }),
    checkGeneratedDraft: async (answer) => ({ answer, check: "unavailable" }),
    validateDraft: () => validation.promise,
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Draft SPL for failed logins by hour");
  await ui.click("Validate SPL");
  await ui.click("Close");
  await ui.click("Ask AI");
  const assertHeadingFocused = () => assert.ok(ui.get("aside h2") === win.document.activeElement);
  assertHeadingFocused();
  ui.button("Ask AI").focus();
  await ui.mount({ tileRequest: { id: "packet", trigger: ui.button("Ask AI") } });
  assertHeadingFocused();
  await act(async () => ui.button("Clear tile").focus());
  await ui.click("Clear tile");
  assertHeadingFocused();
  await act(async () => validation.resolve("index=auth | stats count"));
  assert.match(ui.text(), /SPL syntax validated/);
});

test("a now hidden tile opener falls back to the header on close", async (t) => {
  const trigger = win.document.createElement("button");
  win.document.body.appendChild(trigger);
  t.after(() => trigger.remove());
  const ui = await render(t, "AskAi", { withDock: true }, workspace);
  await ui.mount({ tileRequest: { id: "packet", trigger } });
  trigger.setAttribute("aria-hidden", "true");
  await ui.mount({ panels: [] });
  await ui.click("Close");
  assert.ok(win.document.activeElement === ui.button("Ask AI"));
});

test("receiving provider settings while the user works on the dashboard never steals focus", async (t) => {
  const config = Promise.withResolvers();
  const ui = await render(t, "AskAi", { withDock: true, getAskAiSettings: () => config.promise }, workspace);
  await ui.click("Find searches");
  const control = win.document.createElement("button");
  ui.dock.parentElement.appendChild(control);
  await act(async () => control.focus());
  await act(async () => config.resolve({ enabled: true, canUseModel: true, provider: "toolkit", connection: "approved" }));
  assert.ok(ui.get("textarea"));
  assert.ok(win.document.activeElement === control);
});

test("overview retry recovers and a later workspace change aborts the pending request", async (t) => {
  const later = Promise.withResolvers();
  const calls = [];
  const ui = await render(t, "AskAi", { withDock: true, askWorkspace: async (...args) => {
    calls.push(args);
    if (calls.length === 1) throw new Error("not connected");
    if (calls.length === 2) return { explanation: "Recovered", tiles: [] };
    return later.promise;
  } }, workspace);
  await ui.click("Ask AI");
  await ui.click("What does this workspace show?");
  assert.match(ui.text(), /couldn’t summarize this workspace/);
  await ui.click("Try Ask AI again");
  assert.match(ui.text(), /Recovered/);
  assert.doesNotMatch(ui.text(), /Earlier messages/);
  await ui.click("New chat");
  await ui.click("Clear conversation");
  await ui.click("Which tiles should I check first?");
  await ui.mount({ contextId: "other", context: "Other workspace" });
  await act(async () => later.resolve({ explanation: "Previous workspace", tiles: [] }));
  assert.ok(calls[2][6].aborted);
  assert.doesNotMatch(ui.text(), /Previous workspace|Receiving the answer|Thinking about this workspace/);
});

test("a tile starter explains the nominated definition and prevents navigating to a replacement tile", async (t) => {
  let request;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async (...args) => { request = args; return { explanation: "A short explanation." }; },
  }, { ...workspace, onReveal: () => { throw new Error("Stale target"); } });
  await ui.click("Ask AI");
  await ui.click("Explain Loss");
  assert.equal(request[5], workspace.panels[0].spl);
  assert.equal(ui.get("select").value, "packet");
  await ui.mount({ panels: [{ ...workspace.panels[0], spl: "index=replacement" }] });
  assert.match(ui.text(), /No longer visible/);
  assert.equal(ui.get("select").value, "");
  assert.ok(!ui.button("Show Loss in Links"));
});

test("an entirely collapsed workspace explains why no tiles are available without dispatching the question", async t => {
  let calls = 0;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askWorkspace: async () => { calls++; },
    askModel: async () => { calls++; },
    getSearchbaseCatalogue: async () => { calls++; return []; },
  }, { ...workspace, panels: [] });
  await ui.click("Ask AI");
  const input = ui.get('textarea:not([aria-hidden="true"])');
  await act(async () => {
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(input, "What does this workspace show?");
    input.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await ui.click("Send");
  assert.equal(calls, 0);
  assert.match(ui.text(), /No eligible tiles are visible/);
  assert.equal(input.value, "What does this workspace show?");
});

const toolkitSettings = {
  enabled: true, writable: true, canUseToolkit: true, canUseModel: true, provider: "toolkit", connection: "fast", standaloneId: "",
  available: ["fast", "deep"].map((name, i) => ({ name, model: "Model A", effort: i ? "High" : "Low", provider: "Local" })),
};

test("setup verifies each selected connection before saving the default and extras together", async t => {
  const tests = [], saves = [];
  let fail = true;
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => toolkitSettings,
    testAskAiConnection: async ({ connection }) => {
      tests.push(connection);
      if (fail && connection === "deep") throw Error("offline");
    },
    saveAskAiSettings: async (...args) => saves.push(args),
  });
  await ui.click("Manage connections");
  await ui.click("Add connection");
  assert.ok(ui.disabled(ui.button("Test and enable")));
  await ui.choose(2, "deep");
  await ui.approve();
  await ui.click("Test and enable");
  assert.match(ui.text(), /failed for deep/);
  assert.deepEqual(tests, ["fast", "deep"]);
  assert.deepEqual(saves, []);
  fail = false;
  await ui.click("Make default");
  await ui.approve();
  await ui.click("Test and enable");
  assert.deepEqual(tests.slice(2), ["deep", "fast"]);
  assert.deepEqual(saves, [["toolkit", "deep", true, ["fast"]]]);
  await ui.click("Remove");
  await ui.approve();
  await ui.click("Test and enable");
  assert.deepEqual(saves[1], ["toolkit", "deep", true, []]);
});

test("switching reasoning presets requires confirmation and isolates the previous chat", async t => {
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true, getAskAiSettings: async () => ({ ...toolkitSettings, additional: ["deep"] }),
    askWorkspace: async (...args) => { calls.push(args); return { explanation: "Previous answer", tiles: [] }; },
  }, workspace);
  await ui.click("Ask AI");
  assert.match(ui.text(), /Model A/);
  assert.match(ui.text(), /Reasoning.*High/);
  await ui.click("What does this workspace show?");
  assert.equal(calls[0][5].connection, "fast");
  await ui.choose(2, "deep");
  await ui.click("Cancel");
  assert.match(ui.text(), /Previous answer/);
  await ui.choose(2, "deep");
  await ui.click("Switch and start new chat");
  assert.doesNotMatch(ui.text(), /Previous answer/);
  await ui.click("What does this workspace show?");
  assert.equal(calls[1][5].connection, "deep");
  assert.deepEqual(calls[1][4], []);
});

test("Find searches links administrators directly to Ask AI setup when disabled", async t => {
  const ui = await render(t, "AskAi", { withDock: true, getAskAiSettings: async () => ({ enabled: false, writable: true }) }, workspace);
  await ui.click("Find searches");
  assert.ok(ui.get('a[href*="tool=ask-ai"]'));
});

test("guided setup tests before enabling, never writes on cancel, and requires fresh approval after edits", async t => {
  const tests = [], saves = [];
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, enabled: false, connection: "" }),
    testAskAiConnection: async ({ connection }) => tests.push(connection),
    saveAskAiSettings: async (...args) => saves.push(args),
  });
  await ui.click("Get started");
  await ui.click("Continue");
  assert.match(ui.text(), /Splunk AI Toolkit/);
  await ui.click("Continue");
  assert.ok(ui.disabled(ui.button("Continue")));
  await ui.choose(0, "fast");
  await ui.click("Continue");
  assert.match(ui.text(), /apply_ai_commander_command/);
  await ui.click("Continue");
  assert.ok(ui.disabled(ui.button("Run first test")));
  await ui.approve();
  await ui.click("Run first test");
  assert.deepEqual(tests, ["fast"]);
  assert.deepEqual(saves, []);
  await ui.click("Back");
  await ui.click("Continue");
  assert.ok(ui.disabled(ui.button("Run first test")));
  await ui.click("Close wizard");
  assert.deepEqual(saves, []);
  await ui.click("Get started");
  await ui.click("Continue");
  await ui.click("Continue");
  await ui.choose(0, "deep");
  await ui.click("Continue");
  await ui.click("Continue");
  await ui.approve();
  await ui.click("Run first test");
  await ui.click("Finish setup");
  assert.deepEqual(saves, [["toolkit", "deep", true, []]]);
  assert.match(ui.text(), /Setup complete/);
  await ui.click("View connections");
  assert.equal(ui.get("select").value, "toolkit");
});

test("a single approved Toolkit model shows both controls and excludes unapproved connections", async t => {
  const ui = await render(t, "AskAi", { withDock: true, getAskAiSettings: async () => toolkitSettings }, workspace);
  await ui.click("Ask AI");
  assert.match(ui.text(), /Model A.*Reasoning.*Low/);
  assert.doesNotMatch(ui.text(), /High/);
  assert.ok(ui.get('a[href*="tool=ask-ai"]'));
});

test("different models only offer their own reasoning choices and route to the chosen connection", async t => {
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    getAskAiSettings: async () => ({ ...toolkitSettings, additional: ["deep", "second"],
      available: [...toolkitSettings.available, { name: "second", model: "Model B", provider: "Team", effort: "Medium" }] }),
    askWorkspace: async (...args) => { calls.push(args[5].connection); return { explanation: "Here", tiles: [] }; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(1, JSON.stringify(["Team","Model B"]));
  assert.match(ui.text(), /Reasoning.*Medium/);
  assert.doesNotMatch(ui.text(), /Reasoning.*High/);
  await ui.click("What does this workspace show?");
  assert.deepEqual(calls, ["second"]);
});

test("refreshing Toolkit lists new connections without changing the default or enabling anything", async t => {
  let refreshes = 0;
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, available: toolkitSettings.available.slice(0, ++refreshes) }),
  });
  await ui.click("Manage connections");
  assert.ok(ui.disabled(ui.button("Add connection")));
  assert.match(ui.text(), /create a connection in AI Toolkit/);
  await ui.click("Refresh list");
  await ui.click("Add connection");
  assert.match(ui.text(), /deep/);
  assert.equal(ui.get('option[value="fast"]').parentElement.value, "fast");
  await ui.click("Cancel");
  assert.match(ui.text(), /1 saved connection/);
});

test("the hosted provider wizard requires HTTPS, explicit approval, a test and a separate save", async t => {
  const initial = win.location.href;
  win.happyDOM.setURL("https://localhost/en-US/app/test/setup");
  t.after(() => win.happyDOM.setURL(initial));
  const actions = [];
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, enabled: false, connection: "" }),
    standaloneAccess: async () => ({ ids: ["openai:example.org:team/chat"] }),
    configureHostedModel: async (host, model, key, save) => actions.push([host, model, key, save]),
    saveAskAiSettings: async (...args) => actions.push(args),
  });
  const change = async value => act(async () => {
    const field = ui.get('input:not([type="radio"])');
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await ui.click("Get started");
  await ui.click("Continue");
  await act(async () => ui.get('input[value="hosted"]').click());
  await ui.click("Continue");
  await change("https://example.org");
  assert.ok(ui.disabled(ui.button("Continue")));
  await change("example.org");
  await ui.click("Continue");
  await change("team/chat");
  await ui.click("Continue");
  await change("invalid key");
  assert.ok(ui.disabled(ui.button("Continue")));
  await change("fixture");
  await ui.click("Continue");
  await ui.click("Continue");
  assert.ok(ui.disabled(ui.button("Run first test")));
  await ui.approve();
  await ui.click("Run first test");
  assert.deepEqual(actions, [["example.org", "team/chat", "fixture", false]]);
  await ui.click("Finish setup");
  assert.deepEqual(actions.slice(1), [["example.org", "team/chat", "fixture", true], ["standalone", "openai:example.org:team/chat", true]]);
  assert.doesNotMatch(ui.text(), /fixture/);
  assert.match(ui.text(), /Setup complete/);
});
