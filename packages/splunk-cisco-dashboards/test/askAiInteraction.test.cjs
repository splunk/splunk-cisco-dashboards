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
async function render(t, file, overrides, props = {}, dependenciesForTest = {}) {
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
  const Select = ({ children, value, disabled, onChange, elementRef, labelText }) => h("select", {
    "aria-label": labelText,
    ref: elementRef, value, disabled, onChange: (e) => onChange(e, { value: e.target.value }),
  }, children);
  Select.Option = ({ value, label }) => h("option", { value }, label);
  const Drawer = ({ open, children, width }) => open ? h("div", { role: "dialog", style: { width } }, children) : null;
  Drawer.Header = ({ children }) => h("header", null, children);
  Drawer.Footer = () => null;
  Drawer.Body = ({ children }) => h("main", null, children);
  const settings = { enabled: true, writable: true, canUseToolkit: true, canUseModel: true, provider: "toolkit", connection: "approved", standaloneId: "" };
  const service = {
    checkAnalysisCommands: async () => true, checkAskRole: async () => [],
    getAskAiSettings: async () => settings, aiToolkitUrl: () => "/connections", askAiSetupUrl: () => "/setup?setup=1&tool=ask-ai#ask-ai",
    isValidAiConnection: (name) => Boolean(name), isNexusAccountCountQuestion: () => false,
    askAiIntent: () => "draft", isTileExplanation: (text) => text.startsWith("Explain this tile"),
    isWorkspaceQuestion: (text) => /this workspace|which tiles/i.test(text),
    canValidateDraft: () => true, checkGeneratedDraft: async (answer) => ({ answer, check: "valid" }),
    ...overrides,
  };
  const Modal = ({ children, open, className }) => open ? h("div", { role: "dialog", className }, children) : null;
  Modal.Header = ({ title }) => h("h2", null, title);
  Modal.Body = ({ children }) => h("section", null, children);
  Modal.Footer = ({ children }) => h("footer", null, children);
  const dependencies = {
    "@splunk/react-ui/Modal": Modal,
    "@splunk/react-ui/Select": Select, "@splunk/react-ui/Drawer": dock ? require("@splunk/react-ui/Drawer") : Drawer,
    "@splunk/splunk-utils/search": { addLeadingSearchCommand: (spl) => "search " + spl },
    "@/common/icons/SuiIcon": { Moon: () => null, Sun: () => null, Sparkles: () => null, ArrowUp: () => null, Maximize2: () => null, Minimize2: () => null, Plus: () => null },
    "@/common/components/workspace/workspaceAddHelp": {},
    "@/common/lib/utils": { cn: (...values) => values.join(" ") },
    "@/common/config/insightsWorkspaces": {
      getCurrentSplunkUsername: () => overrides.username ?? "",
      userScopedStorageKey: (key) => key + ":" + overrides.username,
    },
    "@/common/lib/searchbase": { isSearchBaseInstalled: async () => true },
    "@/common/lib/splunkSearchUrl": { splunkSearchAppUrl: (q, range) => "/search?" + new URLSearchParams({ q, ...range }),
      splunkSearchbaseUrl: (id) => "/searchbase/" + id },
    "@/common/components/AiCanvasDialog": { useAiCanvasEligibility: () => false },
    "@/pages/dashboardbuilder/aiCanvasIntegration": {},
    "@/common/services/splunkSearchService": { runSearch: overrides.runSearch ?? assert.fail },
    "@/common/services/searchbaseCatalogue": { getSearchbaseCatalogue: overrides.getSearchbaseCatalogue ?? (async () => overrides.catalogue || []) },
    "@/common/services/askSearchbase": { ASK_SEARCHBASE_QUESTION_LIMIT: 500, rankSearchbaseMatches: (rows) => rows,
      rankAssistantSearchMatches: (rows) => ({ matches: rows, examples: rows }) },
    "@/common/services/askInvestigation": overrides.investigation ?? { investigationScope: () => undefined },
    "@/common/services/askAiToolkit": service, "../services/askAiToolkit": service,
    "../services/standaloneGateway": { standaloneAccess: overrides.standaloneAccess ?? (async () => ({ ids: [] })), configureHostedModel: overrides.configureHostedModel },
    ...dependenciesForTest,
  };
  const components = new Map();
  function component(name) {
    if (components.has(name)) return components.get(name);
    const base = path.join(__dirname, "../src/main/webapp/common/components", name);
    const source = fs.readFileSync(base + (fs.existsSync(base + ".tsx") ? ".tsx" : ".ts"), "utf8");
    const output = ts.transpileModule(source, { compilerOptions: {
      jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
    } }).outputText;
    const exports = {};
    components.set(name, exports);
    new Function("require", "exports", output)((id) => dependencies[id] ??
      (id.startsWith(".") ? component(path.join(path.dirname(name), id)) : require(id)), exports);
    return exports;
  }
  dependencies["@/common/components/SplSyntax"] = component("SplSyntax");
  dependencies["@/common/components/RadioList"] = component("RadioList");
  dependencies["@/common/components/SplViewer"] = component("SplViewer");
  dependencies["@/common/components/AskAiIcon"] = component("AskAiIcon");
  dependencies["@/common/components/AskAiExplanation"] = component("AskAiExplanation");
  dependencies["@/common/components/workspace/SearchbaseDrilldownGuidance"] = component("workspace/SearchbaseDrilldownGuidance");
  dependencies["@/common/components/AskAiSetup"] = component("AskAiSetup");
  const exports = component(file);
  const { SplunkThemeProvider } = require("@splunk/themes");
  const mount = (extra) => act(async () => root.render(h(SplunkThemeProvider, { family: "prisma", density: "comfortable", colorScheme: "dark" },
    overrides.managerToolbar
      ? h(exports.default, null, h(exports.AssistantActions, { ...props, ...extra }))
      : h(exports.default, { dock, ...props, ...extra }))));
  await mount();
  const get = (q) => container.querySelector(q);
  const button = (label) => Array.from(container.querySelectorAll("button")).find((el) =>
    el.textContent.trim() === label || el.getAttribute("aria-label") === label ||
    (label === "Model and reasoning" && el.getAttribute("aria-label")?.startsWith(label + ", ")));
  const disabled = (el) => el.disabled || el.getAttribute("aria-disabled") === "true";
  const click = async (label) => {
    const control = button(label);
    assert.ok(control && !disabled(control), label + " must be available. " + container.textContent.slice(0, 300));
    await act(async () => control.click());
  };
  const choose = async (index, value) => act(async () => {
    const select = typeof index === "number" ? container.querySelectorAll("select")[index] : index;
    select.value = value;
    select.dispatchEvent(new win.Event("change", { bubbles: true }));
  });
  const approve = () => act(async () => get('input[type="checkbox"]').click());
  const send = async (message) => {
    await act(async () => {
      const box = get('textarea:not([aria-hidden="true"])');
      Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(box, message);
      box.dispatchEvent(new win.Event("input", { bubbles: true }));
    });
    await click("Send");
  };
  const radio = async label => {
    const group = Array.from(container.querySelectorAll('[role="radio"], label, button')).find(
      item => item.textContent.trim().startsWith(label) && !item.textContent.includes("What AI can see"));
    assert.ok(group, label + " must be available. " + container.textContent.slice(-250));
    await act(async () => group.click());
  };
  return { get, click, button, choose, send, radio, mount, dock, disabled, approve, text: () => container.textContent };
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
  await ui.click("Collapse");
  assert.equal(width(), "560px");
  assert.equal(win.localStorage.getItem(key), null);
  await ui.click("Expand");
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
  await ui.choose(0, "packet");
  await ui.click("Explain Loss");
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
  await ui.choose(0, "packet");
  await ui.click("Explain Loss");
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
  await ui.choose(0, "packet");
  await ui.click("Explain Loss");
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
    const panel = ui.get('[role="dialog"] [role="dialog"]');
    const [category, subcategory] = panel.querySelectorAll("select");
    assert.equal(category.value, cited ? "Data Center" : "Custom");
    assert.equal(subcategory.value, cited ? "Events" : "Search");
    assert.equal(Array.from(panel.querySelectorAll("input")).filter(input => input.type === "text").at(-1).value, cited ? "Ask AI, ACI" : "Ask AI");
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
  await ui.choose(0, "packet");
  await ui.click("Explain Loss");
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
  assert.equal(ui.get("article h3:not(:first-child), article > div h3").textContent, "Result");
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
  await ui.choose(0, "packet");
  await ui.click("Explain Loss");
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
  assert.equal(width(), "468px");
  assert.equal(ui.get('[role="dialog"]'), null);
  assert.equal(launcher.getAttribute("aria-expanded"), "true");
  assert.equal(launcher.getAttribute("aria-controls"), ui.get("aside").id);
  const input = ui.get('textarea:not([aria-hidden="true"])');
  assert.ok(input === win.document.activeElement);
  const resize = ui.get('[data-test="resize"]');
  Object.defineProperty(resize, "offsetWidth", { get: () => parseInt(width(), 10) });
  const handle = ui.button("Resize west");
  await act(async () => handle.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
  assert.equal(width(), "492px");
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
  assert.equal(width(), "600px");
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
  await ui.click("Collapse");
  assert.equal(width(), "468px");
  assert.equal(win.localStorage.getItem(key), null);
  assert.equal(win.localStorage.getItem(oldKey), "810");
  await viewport(1112);
  assert.equal(width(), "392px");
  await ui.click("Expand");
  assert.equal(width(), "512px");
  await ui.click("Collapse");
  assert.equal(width(), "392px");
  await viewport(1244);
  assert.equal(width(), "468px");
  await ui.click("Expand");
  assert.equal(width(), "644px");
  await ui.click("Collapse");
  await viewport(360);
  await ui.click("Expand");
  assert.equal(width(), "360px");
  await viewport(1600);
  assert.equal(width(), "644px");
  await ui.click("Close");
  assert.equal(launcher.getAttribute("aria-expanded"), "false");
});

test("workspace details summarize the scope and leave the full tile list in the picker", async (t) => {
  const panels = Array.from({ length: 18 }, (_, i) => ({
    id: String(i), title: "Device health " + i, section: "Group " + (i % 5), spl: "index=devices",
  }));
  const ui = await render(t, "AskAi", { withDock: true }, { ...workspace, panels });
  await ui.click("Ask AI");
  await ui.click("What AI can see");
  const details = () => Array.from(ui.get("dl").querySelectorAll("dd"), el => el.textContent);
  assert.deepEqual(details(), ["Network", "18 tiles across 5 sections", "Last 24 hours", "approved"]);
  assert.equal(ui.get("select").options.length, 19);
  await ui.click("Done");
  await ui.choose(0, "17");
  await ui.click("What AI can see");
  assert.deepEqual(details(), ["Network", "Group 2", "Device health 17", "Last 24 hours", "approved"]);
  await ui.click("Done");
  await ui.choose(0, "");
  await ui.mount({ panels: workspace.panels });
  await ui.click("What AI can see");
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
  assert.ok(ui.get('article[aria-label="Earlier Ask AI reply"]'));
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
  await ui.send("Which tiles should I check first?");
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
  assert.equal(ui.get('article[aria-label="Earlier Ask AI reply"]'), null);
  await ui.click("New chat");
  await ui.click("Clear conversation");
  await ui.send("Which tiles should I check first?");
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
  await ui.choose(0, "packet");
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
  assert.match(ui.text(), /Model A · Low/);
  await ui.click("What does this workspace show?");
  assert.equal(calls[0][5].connection, "fast");
  await ui.click("Model and reasoning");
  await ui.radio("High");
  await ui.click("Done");
  await ui.click("Cancel");
  assert.match(ui.text(), /Previous answer/);
  await ui.click("Model and reasoning");
  await ui.radio("High");
  await ui.click("Done");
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

test("step 4 shows the saved model and keeps changes optional without a nested wizard", async t => {
  const tests = [], saves = [];
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, available: toolkitSettings.available.slice(0, 1) }),
    testAskAiConnection: async ({ connection }) => tests.push(connection),
    saveAskAiSettings: async (...args) => saves.push(args),
  }, { guidedSetup: true });
  assert.match(ui.text(), /Ask AI is enabled.*fast.*Model A.*Low.*Your session has access/);
  await ui.click("Change connection");
  assert.doesNotMatch(ui.text(), /Welcome to Ask AI|Add connection|Close wizard/);
  assert.match(ui.text(), /Splunk AI Toolkit.*Default AI Toolkit connection/);
  await ui.click("Review and test");
  assert.ok(ui.disabled(ui.button("Run first test")));
  await ui.approve();
  await ui.click("Run first test");
  assert.deepEqual(tests, ["fast"]);
  await ui.click("Back");
  await ui.click("Review and test");
  assert.ok(ui.disabled(ui.button("Run first test")));
  await ui.click("Return to overview");
  assert.deepEqual(saves, []);
});

test("step 4 connects a new model only after approval, test and explicit save", async t => {
  const saves = [];
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, enabled: false, connection: "" }),
    testAskAiConnection: async () => {},
    saveAskAiSettings: async (...args) => saves.push(args),
  }, { guidedSetup: true });
  await ui.click("Connect Ask AI");
  assert.ok(ui.disabled(ui.button("Review and test")));
  await ui.choose(0, "deep");
  await ui.click("Review and test");
  await ui.approve();
  await ui.click("Run first test");
  assert.deepEqual(saves, []);
  await ui.click("Finish setup");
  assert.deepEqual(saves, [["toolkit", "deep", true, []]]);
  await ui.click("Return to overview");
  assert.match(ui.text(), /Ask AI is enabled.*deep.*High/);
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

test("a single approved Toolkit model shows static details and excludes unapproved connections", async t => {
  const ui = await render(t, "AskAi", { withDock: true, getAskAiSettings: async () => toolkitSettings }, workspace);
  await ui.click("Ask AI");
  await ui.click("Model and reasoning");
  assert.match(ui.text(), /Model A.*Reasoning.*Low/);
  assert.equal(ui.get('select[aria-label="Reasoning"]'), null);
  assert.equal(ui.get('[role="dialog"] [role="radio"]'), null);
  assert.doesNotMatch(ui.text(), /High/);
  assert.ok(ui.button("Manage connections"));
});

test("local GPT-OSS reasoning changes the next request without clearing the current chat", async t => {
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    getAskAiSettings: async () => ({ ...toolkitSettings, provider: "standalone", standaloneId: "ollama:gpt-oss:20b", reasoning: "Low" }),
    askModel: async (_, examples, target, history) => {
      calls.push([target.reasoning, history.length]);
      return { explanation: "Kept the earlier question." };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.send("Draft SPL for failed logins by hour");
  for (const level of ["High", "Medium"]) {
    const picker = ui.get('select[aria-label="Reasoning"]');
    assert.ok(picker);
    await ui.choose(picker, level);
    assert.equal(ui.get('[role="dialog"]'), null);
    assert.match(ui.button("Model and reasoning").getAttribute("aria-label"), new RegExp(level));
    await ui.send("Draft SPL for failed logins by user " + level);
  }
  assert.deepEqual(calls, [["Low", 0], ["High", 1], ["Medium", 2]]);
});

test("switching approved local models preserves history and independently selects reasoning", async t => {
  const calls = [];
  const localModels = ["ollama:gpt-oss:20b", "ollama:gpt-oss:120b"];
  const ui = await render(t, "AskAi", {
    withDock: true,
    getAskAiSettings: async () => ({ ...toolkitSettings, provider: "standalone", standaloneId: localModels[0], localModels, reasoning: "Low" }),
    askModel: async (_, examples, target, history) => {
      calls.push([target.standaloneId, target.reasoning, history.length]);
      return { explanation: "Kept the earlier question." };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.send("Draft SPL for failed logins by hour");
  await ui.choose(ui.get('select[aria-label="Model"]'), localModels[1]);
  await ui.choose(ui.get('select[aria-label="Reasoning"]'), "High");
  await ui.send("Draft SPL for failed logins by user");
  await ui.choose(ui.get('select[aria-label="Model"]'), localModels[0]);
  await ui.send("Draft SPL for failed logins by host");
  assert.deepEqual(calls, [[localModels[0], "Low", 0], [localModels[1], "High", 1], [localModels[0], "High", 2]]);
});

test("a standalone endpoint without reasoning support offers no override", async t => {
  const ui = await render(t, "AskAi", { withDock: true,
    getAskAiSettings: async () => ({ ...toolkitSettings, provider: "standalone", standaloneId: "ollama:other" }),
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Model and reasoning");
  assert.match(ui.text(), /Reasoning follows the configured endpoint/);
  assert.equal(ui.get('[role="dialog"] [role="radio"]'), null);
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
  await ui.click("Model and reasoning");
  await ui.radio("Model B");
  assert.match(ui.text(), /Reasoning.*Medium/);
  assert.doesNotMatch(ui.text(), /Reasoning.*High/);
  await ui.click("Done");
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

const pinned = { ...workspace, panels: [{ title: "ISE auth failure rate", id: "ise", section: "Zero Trust Access",
  spl: 'index=aaa sourcetype="cisco:ise:syslog" log_type IN ("Passed_Authentications","Failed_Attempts") | stats count' }] };
const base = 'index=aaa sourcetype="cisco:ise:syslog" log_type IN ("Passed_Authentications","Failed_Attempts")\n' +
  '| stats count AS attempts count(eval(log_type="Failed_Attempts")) AS failures BY NetworkDeviceName';
const ranking = base + "\n| where attempts>=100\n| eval rate=100*failures/attempts\n| sort 10 - rate - failures\n| eval rate=round(rate,2)";
test("five questions keep four numbered drafts, the exact pinned SPL, history, comparison and sources", async t => {
  const calls = [];
  const catalogue = [{ id: "auth", searchName: "Auth details", ownerApp: "test", category: "Identity",
    subCategory: "Zero Trust Access", description: "ISE login events", tags: ["ISE"], search: "index=aaa" }];
  const answers = [base + "\n| sort 10 - failures", ranking.replace("\n| where attempts>=100", "").replace("- rate ", ""),
    null, ranking.replace("- rate ", ""), ranking];
  const ui = await render(t, "AskAi", {
    withDock: true, catalogue,
    askModel: async (...args) => {
      const spl = answers[calls.length];
      calls.push(args);
      return spl ? { search: { spl, title: "Devices" }, source: { ownerApp: "test", id: "auth" }, explanation: "A new draft." }
        : { explanation: "The denominator includes both passed and failed attempts." };
    },
  }, { ...pinned, tileRequest: { id: "ise", trigger: null }, onReveal: () => true });
  assert.equal(ui.get("select").value, "ise");
  await ui.click("Which ISE devices had the most failed logins?");
  assert.equal(ui.get("pre").textContent, answers[0]);
  await ui.click("Include the failure rate too.");
  await ui.click("Why include total attempts?");
  assert.equal(calls[2][5], answers[1]);
  assert.equal(calls[2][6].draftQuestion, true);
  assert.ok(ui.button("View SPL for draft 2, Devices"));
  await ui.click("Only include devices with at least 100 attempts.");
  assert.equal(calls[3][6].activeDraftSpl, answers[1]);
  await ui.click("Rank them by failure rate instead.");
  assert.equal(calls[4][6].activeDraftSpl, answers[3]);
  assert.equal(calls[4][6].panel.spl, pinned.panels[0].spl);
  assert.equal(new URL(ui.get('a[href*="/search?"]').href).searchParams.get("q"), "search " + ranking);
  await ui.click("3 earlier exchanges");
  assert.match(ui.text(), /Conversation history.*5 questions/);
  assert.equal(win.document.activeElement, ui.button("Back to chat"));
  assert.match(ui.text(), /The denominator includes/);
  await ui.click("Back to chat");
  assert.ok(win.document.activeElement.hasAttribute("data-history-open"));
  await ui.click("Compare drafts");
  assert.deepEqual([...ui.get('[role="dialog"]').querySelectorAll("pre")].map(el => el.textContent),
    ["| sort 10 - failures", "| sort 10 - rate - failures"]);
  await ui.click("Done");
  await ui.click("View SPL for draft 4, Devices");
  assert.equal(win.document.activeElement.getAttribute("aria-selected"), "true");
  assert.equal(ui.get("pre").textContent, ranking);
  assert.equal(ui.get("[data-numbered='3']").textContent.trim(), "| where attempts>=100");
  assert.match(ui.text(), /FieldsNetworkDeviceNameattemptsfailuresrate/);
  await ui.click("Explanation");
  assert.match(ui.text(), /Apply the minimum.*100 attempts.*Break ties by failures descending.*Round rate to 2 decimal places/s);
  const tabs = Array.from(ui.get('[role="tablist"]').querySelectorAll('[role="tab"]'));
  const sources = tabs.find(tab => tab.textContent.includes("Sources"));
  assert.match(sources.textContent, /2/);
  await act(async () => sources.click());
  assert.ok(ui.button("Show ISE auth failure rate in Zero Trust Access"));
  assert.ok(ui.get('a[href="/searchbase/auth"]'));
  await ui.click("Collapse");
  assert.ok(ui.button("View SPL for draft 4, Devices"));
  assert.equal(calls.length, 5);
});

test("review, cancel, retry and confirm a custom draft without creating a second stanza or changing the search target", async t => {
  let allocated = 0;
  let refreshes = 0;
  const attempts = [];
  const ui = await render(t, "AskAi", {
    withDock: true, createAskAiDraftId: () => "draft-" + ++allocated,
    askModel: async () => ({ explanation: "Test description.", search: { title: "Test", spl: base } }),
    saveDraftToSearchbase: async (draft, id, details, signal, attempted) => {
      attempts.push({ draft, id, details });
      attempted(draft.spl);
      if (attempts.length === 1) throw new Error("Confirmation pending.");
      return { ownerApp: "test", searchName: draft.title, search: draft.spl, id, tags: [], ...details };
    },
  }, { ...workspace, onSearchSaved: () => refreshes++ });
  await ui.click("Ask AI");
  await ui.send("Show ISE attempts");
  await ui.click("Add to Searchbase");
  await ui.click("Cancel");
  assert.equal(allocated, 0);
  await ui.click("Add to Searchbase");
  await ui.click("Edit draft");
  assert.ok(ui.get('[role="dialog"] textarea[aria-label="Search SPL"]'));
  const name = ui.get('[role="dialog"] input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(name, "New name");
    name.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await ui.click("Save to Searchbase");
  assert.equal(refreshes, 0);
  assert.equal(attempts[0].draft.title, "New name");
  assert.equal(attempts[0].details.description, "Test description.");
  assert.equal(attempts[0].details.manuallyReviewed, true);
  assert.match(ui.get('[role="dialog"]').textContent, /Save unconfirmed.*Confirmation pending/);
  assert.ok(ui.disabled(name));
  assert.equal(ui.get('[role="dialog"]').querySelector('textarea[aria-label="Search SPL"]'), null);
  await ui.click("Save to Searchbase");
  assert.equal(refreshes, 1);
  assert.equal(allocated, 1);
  assert.deepEqual(attempts[1], attempts[0]);
  const confirmation = ui.get('[role="dialog"]');
  assert.match(confirmation.textContent, /Saved to Searchbase.*New name.*Open in Searchbase/);
  assert.equal(confirmation.querySelector("a").getAttribute("href"), "/searchbase/draft-1");
  assert.ok(confirmation.contains(win.document.activeElement));
  await ui.click("Done");
  assert.ok(!ui.button("Add to Searchbase"));
  assert.ok(ui.get('a[href="/searchbase/draft-1"]'));
  assert.equal(new URL(ui.get('a[href*="/search?"]').href).searchParams.get("q"), "search " + base);
});

test("model selection and embedded setup work with a narrow floating panel and leave settings untouched on skip", async t => {
  let saves = 0;
  const original = win.innerWidth;
  win.innerWidth = 720;
  t.after(() => {win.innerWidth = original;});
  const ui = await render(t, "AskAi", {
    withDock: true, getAskAiSettings: async () => toolkitSettings,
    saveAskAiSettings: async () => { saves++; },
  }, workspace);
  await ui.click("Ask AI");
  ui.button("Model and reasoning").focus();
  await ui.click("Model and reasoning");
  const modal = ui.get('[role="dialog"]');
  const portal = win.document.createElement("div");
  portal.setAttribute("role", "dialog");
  portal.tabIndex = -1;
  ui.dock.parentElement.appendChild(portal);
  portal.getBoundingClientRect = () => ({ right: 710 });
  await act(async () => portal.focus());
  assert.ok(modal.isConnected);
  await ui.click("Done");
  assert.equal(win.document.activeElement, ui.button("Model and reasoning"));
  await ui.click("Set up Ask AI");
  assert.match(ui.text(), /Choose a provider/);
  await ui.click("Continue");
  assert.match(ui.text(), /Choose connections/);
  await ui.click("Back");
  await ui.click("Skip for now");
  assert.equal(saves, 0);
  assert.ok(ui.button("Model and reasoning"));
});

test("administrators can dismiss the guided connection probe without saving, then enable from Find searches", async t => {
  let enabled = false;
  let calls = 0;
  let signal;
  const pending = Promise.withResolvers();
  const writing = Promise.withResolvers();
  const ui = await render(t, "AskAi", {
    withDock: true,
    getAskAiSettings: async () => ({ ...toolkitSettings, enabled }),
    testAskAiConnection: async (_settings, controller) => {
      signal = controller;
      if (++calls === 1) await pending.promise;
    },
    saveAskAiSettings: () => writing.promise.then(() => { enabled = true; }),
  }, workspace);
  const testConnection = async () => {
    await ui.click("Set up Ask AI");
    await ui.click("Continue");
    await ui.click("Continue");
    await ui.approve();
    await ui.click("Run first test");
  };
  await ui.click("Find searches");
  await testConnection();
  assert.ok(!signal.aborted);
  await ui.click("Close dialog");
  assert.ok(signal.aborted);
  await act(async () => pending.resolve());
  assert.equal(enabled, false);
  await testConnection();
  await ui.click("Finish setup");
  await ui.click("Close dialog");
  assert.match(ui.text(), /Saving AI settings/);
  await act(async () => writing.resolve());
  assert.ok(enabled);
  assert.ok(ui.button("Model and reasoning"));
  assert.ok(win.document.activeElement === ui.get('textarea:not([aria-hidden="true"])'), win.document.activeElement?.tagName);
});

test("draft suggestions follow the actual count alias past a filtered sample", async t => {
  const sample = pinned.panels[0].spl + " as total_auths, count(eval(log_type=\"Failed_Attempts\")) as failed_auths by NetworkDeviceName"
    + " | eval fail_rate=100*failed_auths/total_auths | where failed_auths>0 AND total_auths>=100";
  let revision = false;
  const ui = await render(t, "AskAi", {withDock: true, askModel: async () => {
    const spl = sample + (revision ? " | sort -fail_rate" : " | sort -failed_auths");
    revision = true;
    return {search: {title: "Login attempts", spl}, explanation: "Counts and percentage by device."};
  }}, {...pinned, tileRequest: { id: "ise", trigger: null }});
  await ui.click("Which ISE devices had the most failed logins?");
  assert.doesNotMatch(ui.text(), /Why include total attempts/);
  await ui.click("Rank them by failure rate instead.");
  assert.doesNotMatch(ui.text(), /Why include total attempts/);
  assert.equal(ui.button("Rank them by failure rate instead."), undefined);
});

test("an incomplete draft gives an actionable error without blaming the catalogue", async t => {
  const ui = await render(t, "AskAi", {withDock: true, askModel: async () => {
    throw Object.assign(new Error("private provider response"), { name: "UnreadableReply" });
  }}, workspace);
  await ui.click("Ask AI");
  await ui.send("Draft a search by device");
  assert.match(ui.text(), /empty or incomplete answer/);
  assert.doesNotMatch(ui.text(), /private provider|Try a shorter question/);
  assert.ok(ui.button("Try Ask AI again"));
});

test("a slow Toolkit picker recovers on open without interrupting a conversation or changing its connection", async t => {
  const retry = Promise.withResolvers();
  let reads = 0;
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    getAskAiSettings: async () => ++reads === 1
      ? { ...toolkitSettings, available: undefined, retryDiscovery: true } : retry.promise,
    askWorkspace: async (...args) => {
      calls.push(args[5].connection);
      return { explanation: "Current answer", tiles: [] };
    },
  }, workspace);
  assert.equal(reads, 1);
  await ui.click("Ask AI");
  assert.match(ui.text(), /fast/);
  await ui.click("What does this workspace show?");
  await act(async () => retry.resolve(toolkitSettings));
  assert.equal(reads, 2);
  assert.match(ui.text(), /Current answer/);
  assert.match(ui.text(), /Model A · Low/);
  assert.deepEqual(calls, ["fast"]);
  await ui.click("Model and reasoning");
  assert.doesNotMatch(ui.text(), /High/);
});

test("a repeated metadata timeout keeps the named connection and avoids a retry loop", async t => {
  let reads = 0;
  const ui = await render(t, "AskAi", {
    withDock: true, getAskAiSettings: async () => {
      reads++;
      return { ...toolkitSettings, available: undefined, retryDiscovery: true };
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Model and reasoning");
  assert.match(ui.text(), /fast/);
  assert.doesNotMatch(ui.text(), /Model A/);
  assert.equal(reads, 2);
});

test("the workspace can warn before a theme reload even when the current chat is closed", async (t) => {
  const activity = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async () => ({ explanation: "Private explanation", search: { title: "Auth", spl: "index=auth" } }),
  }, { ...workspace, onSessionChange: value => activity.push(value) });
  await ui.click("Ask AI");
  assert.deepEqual(activity, [false]);
  const type = value => act(async () => {
    const box = ui.get('textarea:not([aria-hidden="true"])');
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(box, value);
    box.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await type("Unsent question");
  assert.deepEqual(activity, [false, true]);
  await type("");
  assert.equal(activity.at(-1), false);
  await ui.click("Draft SPL for failed logins by hour");
  assert.equal(activity.at(-1), true);
  await ui.click("Ask AI");
  assert.equal(ui.button("Ask AI").getAttribute("aria-expanded"), "false");
  assert.equal(activity.at(-1), true);
  await ui.click("Ask AI");
  await ui.click("New chat");
  await ui.click("Clear conversation");
  assert.deepEqual(activity, [false, true, false, true, false]);
});

for (const [current, target] of [["Light", "dark"], ["Dark", "light"]]) {
  test(`one click on ${current} switches to ${target} without a menu`, async t => {
    const writes = [];
    let reloads = 0;
    const ui = await render(t, "../../pages/executive_insights/WorkspaceThemeToggle", {}, {
      assistantActive: false, reload: () => { reloads++; }, onError: assert.fail,
    }, {
      "@/common/theme/AppThemeProvider": { useAppThemeControls: () => ({ colorScheme: current.toLowerCase() }) },
      "@/common/theme/userTheme": {
        readAppThemeChoice: () => "splunk",
        saveAppThemeChoice(value) { writes.push(value); return true; },
      },
    });
    assert.equal(ui.button(current).getAttribute("aria-label"), `${current}. Switch to the ${target} theme`);
    await ui.click(current);
    assert.equal(ui.get('[role="menu"]'), null);
    assert.deepEqual(writes, [target]);
    assert.equal(reloads, 1);
  });
}

test("returning to Splunk waits for the preference and protects a question started during the lookup", async (t) => {
  let resolve;
  const writes = [];
  let reloads = 0;
  const ui = await render(t, "../../pages/executive_insights/WorkspaceThemeToggle", {}, {
    assistantActive: false, reload: () => { reloads++; }, onError: assert.fail,
  }, {
    "@/common/theme/AppThemeProvider": { useAppThemeControls: () => ({ colorScheme: "dark" }) },
    "@/common/theme/userTheme": {
      readAppThemeChoice: () => "dark",
      resolveSplunkTheme: () => new Promise(done => { resolve = done; }),
      saveAppThemeChoice(value) { writes.push(value); return true; },
    },
  });
  const follow = () => ui.click("Dark");
  await follow();
  assert.ok(ui.disabled(ui.button("Dark")));
  assert.match(ui.get('[role="status"]').textContent, /Checking your Splunk theme/);
  await ui.mount({ assistantActive: true });
  await act(async () => resolve("light"));
  assert.match(ui.get('[role="dialog"]').textContent, /clears your Ask AI conversation/);
  await ui.click("Cancel");
  assert.equal(ui.get('[role="dialog"]'), null);
  assert.deepEqual(writes, []);
  assert.equal(reloads, 0);
  await follow();
  await act(async () => resolve("light"));
  await ui.click("Reload workspace");
  assert.deepEqual(writes, ["splunk"]);
  assert.equal(reloads, 1);
});

test("clues survive follow-ups and closing, but not removal, New chat or a workspace change", async t => {
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true, askModel: async (...args) => {
      calls.push(args[6].clues);
      return { explanation: "OK" };
    },
  }, workspace);
  const pin = async text => {
    await ui.click(ui.button("Clues pinned") ? "Clues pinned" : "Add clues");
    const field = ui.get('[role="dialog"] textarea:not([aria-hidden="true"])');
    await act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(field, text);
      field.dispatchEvent(new win.Event("input", { bubbles: true }));
    });
    if (text.length > 1800) {
      assert.ok(ui.disabled(ui.button("Pin clues")));
      await act(async () => field.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert.ok(!ui.get('[role="dialog"]'));
      assert.ok(ui.button("Clues pinned"));
    } else await ui.click("Pin clues");
  };
  await ui.click("Ask AI");
  await pin("index=network");
  await pin("a".repeat(1801));
  await ui.send("Show interface failures");
  await ui.click("Close");
  await ui.click("Ask AI");
  await ui.send("Now group by device");
  await pin("index=other");
  await ui.send("Group by severity");
  await ui.click("Clues pinned");
  await ui.click("Remove clues");
  await ui.send("Count by host");
  assert.deepEqual(calls, ["index=network", "index=network", "index=other", undefined]);
  await pin("field=sample");
  await ui.click("New chat");
  await ui.click("Clear conversation");
  assert.ok(ui.button("Add clues"));
  await pin("index=example");
  await ui.mount({ contextId: "another" });
  assert.ok(!ui.button("Clues pinned"));
});

test("more examples opens without sending and the selected workspace question sends once", async t => {
  const calls = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async question => { calls.push(question); return { explanation: "Drafted." }; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.click("Ask AI quick guide");
  assert.ok(ui.get('a[href$="user_guide#ask-ai-quick-start"]'));
  await ui.click("Close dialog");
  await ui.click("More examples");
  assert.deepEqual(calls, []);
  const prompt = "Draft SPL to count ACI faults by fabric and severity.";
  await ui.click(prompt);
  await ui.click("Open Ask AI quick guide");
  assert.ok(ui.get('a[href$="user_guide#ask-ai-quick-start"]'));
  await ui.click("Close dialog");
  assert.match(ui.text(), /Drafted/);
  assert.deepEqual(calls, [prompt]);
});

test("more examples changes with the selected tile and uses its SPL", async t => {
  let request;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async (...args) => { request = args; return { explanation: "Tile explanation." }; },
  }, workspace);
  await ui.click("Ask AI");
  await ui.choose(0, "packet");
  await ui.click("More examples");
  assert.ok(!ui.button("Draft SPL to count ACI faults by fabric and severity."));
  await ui.click("Explain this tile’s handling of missing values.");
  assert.equal(request[5], workspace.panels[0].spl);
});

test("history suggestions require review, fall back without training writes and keep aggregates out of chat", async t => {
  const searches = [];
  let payload;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async (...args) => { payload = args; return { explanation: "Review the sources." }; },
    runSearch: async args => {
      searches.push(args);
      if (args.spl.includes("fit DensityFunction")) throw new Error("Unavailable");
      return { results: [{ observed: "63.219", hours: 155, average: 4, low: 1, high: 8 }] };
    },
  }, pinned);
  await ui.click("Ask AI");
  await ui.click("Is the last hour unusual for ISE authentication failure rate?");
  assert.equal(searches.length, 0);
  assert.equal(payload, undefined);
  await ui.click("Run analysis");
  assert.equal(searches.length, 2);
  assert.match(searches[1].spl, /where isnotnull\(prior\)\n\| fit DensityFunction/);
  assert.doesNotMatch(searches[1].spl, /\binto\b/);
  assert.equal(searches[0].earliestTime, "-168h@h");
  assert.match(ui.text(), /Historical comparison instead.*63.219%.*above/);
  await ui.send("Forecast it");
  assert.equal(searches.length, 2);
  assert.match(ui.text(), /Daily cycle/);
  await ui.click("Run analysis");
  assert.equal(searches.length, 3);
  assert.doesNotMatch(searches[2].spl, /predict/);
  assert.match(ui.text(), /Forecast needs 168 consecutive hours/);
  await ui.send("Draft SPL for ISE failures by device");
  assert.ok(payload);
  assert.doesNotMatch(JSON.stringify(payload), /63\.219/);
});

test("first run recommends available local AI, inspects a role and previews SPL without enabling", async t => {
  let calls = 0;
  const ui = await render(t, "AskAiSetup", {
    getAskAiSettings: async () => ({ ...toolkitSettings, available: [], enabled: false, connection: "" }),
    standaloneAccess: async () => ({ ids: ["ollama:gpt-oss:120b","ollama:gpt-oss:20b","openai:example.org:model"] }),
    checkAnalysisCommands: async () => false,
    checkAskRole: async (role, provider) => {
      assert.equal(role, "operator");
      assert.equal(provider, "standalone");
      return ["ssne_use_ask_ai"];
    },
    testAskAiConnection: async target => { calls++; assert.equal(target.standaloneId,"ollama:gpt-oss:20b"); },
    saveAskAiSettings: assert.fail,
  }, { guidedSetup: true });
  await ui.click("Connect Ask AI");
  assert.match(ui.text(), /Suggested.*ollama:gpt-oss:20b/);
  await ui.click("Use suggestion");
  assert.match(ui.text(), /Low, Medium or High/);
  await ui.click("Review and test");
  assert.match(ui.text(), /Could not verify fit and apply/);
  await ui.click("Check a user role (optional)");
  const field = ui.get('input[placeholder="Enter a role name"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(field, "operator");
    field.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  await ui.click("Check role");
  assert.match(ui.text(), /operator for missing capabilities.*ssne_use_ask_ai/);
  assert.equal(calls, 0);
  await ui.approve();
  await ui.click("Run first test");
  assert.equal(calls, 1);
  assert.match(ui.text(), /SPL sample passed.*index=demo \| stats count by host/);
  await ui.choose(0,"source");
  assert.equal(ui.disabled(ui.button("Run first test")),true);
  assert.doesNotMatch(ui.text(), /SPL sample passed/);
  await ui.click("Back");
  assert.doesNotMatch(ui.text(), /SPL sample passed/);
});

for (const enabled of [false, true]) {
  const label = enabled ? "Ask AI" : "Find searches";
  test(`Dashboard Manager docks ${label} and protects unsaved edits on theme changes`, async t => {
    const ui = await render(t, "AssistantLayout", {
      managerToolbar: true,
      ...(!enabled && { getAskAiSettings: async () => ({ enabled: false }) }),
    }, { context: "Dashboard Manager", dirty: true }, {
      "../hooks/useAvailableDashboardHeight": { useAvailableDashboardHeight: () => 800 },
      "@/common/theme/AppThemeProvider": { useAppThemeControls: () => ({ colorScheme: "dark" }) },
      "@/common/theme/userTheme": { readAppThemeChoice: () => "splunk", saveAppThemeChoice: assert.fail },
      "@splunk/react-ui/Drawer": require("@splunk/react-ui/Drawer"),
    });
    await ui.click(label);
    assert.equal(ui.get("aside").getAttribute("aria-label"), label);
    assert.equal(ui.get('[role="dialog"]'), null);
    assert.equal(ui.button(label).getAttribute("aria-controls"), ui.get("aside").id);
    await ui.click("Dark");
    assert.match(ui.get('[role="dialog"]').textContent, /unsaved changes/);
    await ui.click("Cancel");
    assert.equal(ui.get('[role="dialog"]'), null);
  });
}

test("inline draft preview requires confirmation and separate consent for numeric evidence", async t => {
  const runs = [], prompts = [];
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async () => ({ explanation: "Count events", search: { title: "Events", spl: "index=lab | stats count by host" } }),
    validateDraft: async spl => spl,
    runSearch: async options => { runs.push(options); return { results: [{host:"private-host", count:"42"}] }; },
    invokeModel: async prompt => { prompts.push(prompt); return JSON.stringify({ response: "The preview shows 42 events." }); },
  }, workspace);
  await ui.click("Ask AI");
  await ui.send("Draft a search for events by host");
  await ui.click("Run search");
  assert.equal(runs.length, 0);
  await ui.click("Confirm and run");
  assert.equal(runs.length, 1);
  assert.equal(runs[0].earliestTime, "-2h");
  assert.equal(runs[0].count, 101);
  assert.match(ui.text(), /private-host/);
  await ui.click("Expand results");
  assert.ok(ui.get('[role="dialog"] table'));
  await ui.click("Close dialog");
  await ui.click("Explain results");
  assert.equal(prompts.length, 0);
  await ui.click("Send to Ask AI");
  assert.match(prompts[0], /42/);
  assert.doesNotMatch(prompts[0], /private-host/);
  assert.match(ui.text(), /The preview shows 42 events/);
  assert.doesNotMatch(ui.text(), /"response":/);
});

test("inline draft blocks unsafe commands and cancels a pending search", async t => {
  let signal;
  const ui = await render(t, "AskAi", {
    withDock: true,
    askModel: async question => ({ explanation: "Draft", search: { title: "Events",
      spl: question.includes("unsafe") ? "index=lab | outputlookup test.csv" : "index=lab | stats count" } }),
    validateDraft: async spl => spl,
    runSearch: async options => {
      signal = options.signal;
      return new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    },
  }, workspace);
  await ui.click("Ask AI");
  await ui.send("Draft an unsafe search");
  assert.equal(ui.button("Run search"), undefined);
  await ui.send("Draft a search for event counts");
  await ui.click("Run search");
  await ui.click("Confirm and run");
  await ui.click("Cancel search");
  assert.ok(signal.aborted);
  assert.match(ui.text(), /Search cancelled/);
});
