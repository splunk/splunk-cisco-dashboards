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
  const root = require("react-dom/client").createRoot(container);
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
    getAskAiSettings: async () => settings, aiToolkitUrl: () => "/connections",
    isValidAiConnection: (name) => Boolean(name), isNexusAccountCountQuestion: () => false,
    askAiIntent: () => "draft", isTileExplanation: (text) => text.startsWith("Explain this tile"),
    canValidateDraft: () => true, checkGeneratedDraft: async (answer) => ({ answer, check: "valid" }),
    ...overrides,
  };
  const dependencies = {
    "@splunk/react-ui/Select": Select, "@splunk/react-ui/Drawer": Drawer,
    "@splunk/splunk-utils/search": { addLeadingSearchCommand: (spl) => "search " + spl },
    "@/common/icons/SuiIcon": { Sparkles: () => null },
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
    "../services/standaloneGateway": { standaloneAccess: overrides.standaloneAccess },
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
  dependencies["@/common/components/AskAiExplanation"] = component("AskAiExplanation");
  dependencies["@/common/components/workspace/SearchbaseDrilldownGuidance"] = component("workspace/SearchbaseDrilldownGuidance");
  const exports = component(file);
  const { SplunkThemeProvider } = require("@splunk/themes");
  const mount = (extra) => act(async () => root.render(h(SplunkThemeProvider, { family: "prisma", density: "comfortable", colorScheme: "dark" },
    h(exports.default, { ...props, ...extra }))));
  await mount();
  const get = (q) => container.querySelector(q);
  const button = (label) => Array.from(container.querySelectorAll("button")).find((el) => el.textContent.trim() === label);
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
  return { get, click, button, choose, mount, disabled, text: () => container.textContent };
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
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /2 models are available/);
  assert.equal(ui.disabled(ui.button("Test and enable")), true);
  await ui.choose(1, "alpha");
  await ui.click("Test and enable");
  assert.match(ui.text(), /test failed/);
  assert.deepEqual(saves, []);
  await ui.choose(1, "beta");
  assert.doesNotMatch(ui.text(), /test failed/);
  await ui.click("Test and enable");
  assert.equal(tests[1].provider, "standalone");
  assert.equal(tests[1].standaloneId, "beta");
  assert.deepEqual(saves, [["standalone", "beta", true]]);
  assert.match(ui.text(), /enabled with Standalone AI using beta/);
  await ui.choose(0, "toolkit");
  assert.equal(ui.get("input").value, "approved");
  await ui.click("Disable Ask AI");
  assert.equal(saves[1][2], false);
  assert.match(ui.text(), /Find searches remains available/);
});

test("no standalone models leaves the working Toolkit configuration untouched", async (t) => {
  const ui = await render(t, "AskAiSetup", { standaloneAccess: async () => ({ ids: [] }) });
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /No models are available/);
  assert.match(ui.text(), /enabled with AI Toolkit using approved/);
  assert.equal(ui.disabled(ui.button("Test and enable")), true);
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
  await ui.choose(0, "packet");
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
  assert.equal(ui.get("select").value, "");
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
  await ui.choose(0, "packet");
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
  assert.doesNotMatch(ui.text(), /drafted/);
});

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
  await ui.choose(0, "standalone");
  assert.match(ui.text(), /could not find the Standalone AI endpoint/);
  assert.match(ui.text(), /enabled with AI Toolkit/);
  assert.doesNotMatch(ui.text(), /Could not reach/);
});

test("standalone access denial explains role requirements without suggesting endpoint changes", async (t) => {
  const ui = await render(t, "AskAiSetup", {
    standaloneAccess: async () => { throw new DOMException("denied", "AccessDenied"); },
  });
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
      discover: async scope => ({ range, scope, fields: ["dn"], sources: [], indexes: [], types: [], notes: [] }),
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
  assert.match(ui.text(), /Sources and checks/);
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
  await ui.choose(0, "packet");
  await ui.click("Explain this tile");
  assert.match(ui.text(), /explanation timed out/);
  await ui.click("Try Ask AI again");
  assert.match(ui.text(), /empty or unreadable/);
  assert.doesNotMatch(ui.text(), /private diagnostics|Check the AI Toolkit model connection/);
});
