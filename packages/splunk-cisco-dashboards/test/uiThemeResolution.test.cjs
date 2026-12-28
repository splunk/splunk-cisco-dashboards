"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");

const appRoot = path.resolve(__dirname, "..");

test("application controls and embedded dashboards share the same theme and styling contexts", () => {
  // A direct UI upgrade can leave older transitive theme providers installed.
  // Identical version strings alone do not guarantee shared React contexts.
  for (const context of ["@splunk/themes", "styled-components"]) {
    const application = require.resolve(context, { paths: [appRoot] });
    for (const consumer of [
      "@splunk/react-ui",
      "@splunk/dashboard-core",
      "@splunk/visualizations",
    ]) {
      const manifest = require.resolve(`${consumer}/package.json`, { paths: [appRoot] });
      const embedded = require.resolve(context, { paths: [path.dirname(manifest)] });
      assert.equal(embedded, application, `${consumer} must share the app's ${context}`);
    }
  }
});

const fs = require("node:fs");
const ts = require("typescript");
const web = path.join(appRoot, "src/main/webapp");
const views = path.join(appRoot, "src/main/resources/splunk/default/data/ui/views");

function load(relative, dependencies = {}, runtime) {
  const source = fs.readFileSync(path.resolve(web, relative), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", "window", compiled)(exports, (name) => {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected theme dependency ${name}`);
    return dependencies[name];
  }, runtime);
  return exports;
}

// Use the installed Splunk aliases without a browser or script loader.
const themes = load(require.resolve("@splunk/splunk-utils/themes"), {
  scriptjs: {}, "@splunk/splunk-utils/url": {},
});
const storageHelpers = runtime => load("common/config/insightsWorkspaces.ts", {}, runtime);
const noUser = storageHelpers();
const userTheme = (getUserTheme, runtime) => load("common/theme/userTheme.ts", {
  "@splunk/splunk-utils/themes": { ...themes, getUserTheme },
  "../config/insightsWorkspaces": runtime ? storageHelpers(runtime) : noUser,
}, runtime);

test("a signed-in preference wins over stale page choices and OS settings", async () => {
  for (const [name, color] of Object.entries({
    enterprise: "light", enterpriseDark: "dark", prismaDark: "dark",
    prismaLight: "light", dark: "dark", light: "light",
  })) {
    const opposite = color === "light" ? "dark" : "light";
    const { resolveUserTheme, shellColorScheme } = userTheme(async () => name);
    const shell = {
      $C: { SPLUNK_UI_THEME: opposite },
      matchMedia: () => ({ matches: opposite === "dark" }),
      get localStorage() { assert.fail("Per-page overrides must be ignored"); },
    };
    assert.equal(await resolveUserTheme(shell), color);
    assert.equal(shellColorScheme({ $C: shell.$C, DASHBOARD_THEME: name }), color);
    assert.equal(shellColorScheme({ $C: { SPLUNK_UI_THEME: name } }), color);
    const inherit = userTheme(async () => "default_system_theme");
    assert.equal(await inherit.resolveUserTheme(shell), opposite);
  }
});

test("the shell is a bounded fallback if native theme discovery fails or stalls", async (t) => {
  const shell = { $C: { SPLUNK_UI_THEME: "enterpriseDark" } };
  assert.equal(await userTheme(async () => { throw Error("Unavailable"); }).resolveUserTheme(shell), "dark");
  assert.equal(await userTheme(async () => undefined).resolveUserTheme(shell), "dark");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending = userTheme(() => new Promise(() => {})).resolveUserTheme(shell);
  t.mock.timers.tick(4000);
  assert.equal(await pending, "dark");
});

test("the app's Simple XML wrappers and native Visual Labs example inherit Splunk navigation", () => {
  const checked = [];
  for (const name of fs.readdirSync(views).filter((file) => file.endsWith(".xml"))) {
    const xml = fs.readFileSync(path.join(views, name), "utf8");
    if (xml.includes('version="1.1"') || name === "studio_expandable_search_example.xml") {
      checked.push(name);
      assert.doesNotMatch(xml, /<dashboard\b[^>]*\btheme=/, name);
    }
  }
  assert.ok(checked.length >= 12);
});

const app = "splunk-cisco-dashboards";
const view = "sn_zta_posture";
const { createStudioPresentation, recordStudioSave, withCommandCenterTime } = load("pages/dashboardbuilder/studioTheme.js", {
  "lodash-es": { isEqual: require("node:util").isDeepStrictEqual },
  "@/common/config/managedStudioViews": load("common/config/managedStudioViews.js", {
    "../lib/constants": { INSIGHTS_APP_ID: app },
  }),
  "@/common/theme/c3VisualizationPalette": load("common/theme/c3VisualizationPalette.ts"),
});
function contrast(a, b) {
  const luminance = (hex) => hex.slice(1).match(/../g).map((channel) => {
    const v = parseInt(channel, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }).reduce((result, v, i) => result + v * [0.2126, 0.7152, 0.0722][i], 0);
  const pair = [luminance(a), luminance(b)];
  return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
}

test("every managed Studio story can be viewed in light mode without rewriting its searches or authored colors", () => {
  let pages = 0;
  let layouts = 0;
  for (const name of fs.readdirSync(views).filter((file) => file.endsWith(".xml"))) {
    const xml = fs.readFileSync(path.join(views, name), "utf8");
    if (!/<dashboard\b[^>]*version="2"/.test(xml)) continue;
    const source = JSON.parse(xml.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)[1]);
    const snapshot = structuredClone(source);
    assert.ok(createStudioPresentation(source, "dark", path.basename(name, ".xml"), app).definition === source);
    const { definition, authoredDefinition } = createStudioPresentation(source, "light", path.basename(name, ".xml"), app);
    assert.ok(definition.dataSources === source.dataSources, name);
    assert.ok(definition.inputs === source.inputs, name);
    for (const layout of Object.values(definition.layout.layoutDefinitions)) {
      if (layout.options.backgroundColor) assert.equal(layout.options.backgroundColor, "#f4f7fa", name);
      layouts += 1;
    }
    for (const { options = {} } of Object.values(definition.visualizations)) {
      const { fontColor, majorColor, tableFormat, seriesColors, seriesColorsByField } = options;
      const check = (paint, background, minimum) => {
        if (!/^#[0-9a-f]{6}$/i.test(paint)) return;
        const ratio = contrast(paint, background);
        assert.ok(ratio >= minimum, `${name} ${paint} on ${background} has contrast ${ratio}`);
      };
      assert.doesNotMatch(options.backgroundColor ?? "", /^#(131a23|1c2738)$/i);
      check(fontColor, "#e7eef5", 4.5);
      check(majorColor, "#ffffff", 4.5);
      check(tableFormat?.headerColor, "#e7eef5", 4.5);
      for (const color of [...(seriesColors ?? []), ...Object.values(seriesColorsByField ?? {})]) {
        check(color, "#f4f7fa", 3);
      }
    }
    assert.deepEqual(authoredDefinition(structuredClone(definition)), snapshot, name);
    assert.deepEqual(source, snapshot, name);
    pages += 1;
  }
  assert.ok(pages >= 30 && layouts >= 63);
});

test("saving a theme-adjusted view preserves edits and leaves customer content untouched", () => {
  const original = {
    layout: { options: { backgroundColor: "#0F1117" } },
    visualizations: { one: {
      dataSources: { primary: "query" },
      options: { fontColor: "#ecf0f5", markdown: "sample #131a23", backgroundColor: "#131a23" },
      context: { severityColors: [{ value: "#fa5762", from: 0 }], annotation: [{ value: "#ecf0f5" }] },
    } },
    dataSources: { query: { options: { query: 'index=foo | eval tint="#131a23"' } } },
  };
  const { definition, authoredDefinition } = createStudioPresentation(original, "light", view, app);
  assert.ok(createStudioPresentation(original, "light", "customer", app).definition === original);
  assert.ok(createStudioPresentation(original, "light", view, "other").definition === original);
  const mixed = { ...original, layout: { layoutDefinitions: {
    first: original.layout, second: { options: { backgroundColor: "#101010" } },
  } } };
  assert.ok(createStudioPresentation(mixed, "light", view, app).definition === mixed);
  const migrated = structuredClone(definition);
  migrated.layout = { layoutDefinitions: { layout_1: migrated.layout }, globalInputs: ["time"] };
  migrated.visualizations.copy = structuredClone(migrated.visualizations.one);
  migrated.visualizations.copy.dataSources.primary = "copiedQuery";
  const restored = authoredDefinition(migrated);
  assert.deepEqual(restored.layout.layoutDefinitions.layout_1, original.layout);
  assert.deepEqual(restored.layout.globalInputs, ["time"]);
  assert.deepEqual(restored.visualizations.copy, {
    ...original.visualizations.one, dataSources: { primary: "copiedQuery" },
  });

  // The already-mounted editor still has its light colors after a save.
  migrated.layout.layoutDefinitions.layout_2 = { options: { width: 1300 } };
  migrated.visualizations.one.options.fontColor = "#552244";
  let record = { data: JSON.stringify(original) };
  for (let n = 1; n <= 2; ++n) {
    const converter = createStudioPresentation(
      JSON.parse(record.mountedData ?? record.data), "light", view, app,
    );
    const saved = converter.authoredDefinition(migrated);
    record = recordStudioSave(record, saved, "Dashboard", "Updated");
    assert.equal(record.mountedData, JSON.stringify(original));
    const exported = JSON.parse(record.data);
    assert.equal(exported.visualizations.one.options.fontColor, "#552244");
    assert.equal(exported.visualizations.copy.options.backgroundColor, "#131a23");
    assert.deepEqual(exported.layout.layoutDefinitions.layout_1, original.layout);
    assert.equal(exported.layout.layoutDefinitions.layout_2.options.width, 1300);
  }

  const changed = structuredClone(definition);
  assert.equal(changed.layout.options.backgroundColor, "#f4f7fa");
  assert.equal(changed.visualizations.one.context.severityColors[0].value, "#c52233");
  assert.deepEqual(changed.visualizations.one.context.annotation, original.visualizations.one.context.annotation);
  assert.equal(changed.visualizations.one.options.markdown, "sample #131a23");
  changed.visualizations.one.options.fontColor = "#102030";
  changed.visualizations.two = { options: { backgroundColor: "#ffffff" } };
  const edited = authoredDefinition(changed);
  assert.equal(edited.visualizations.one.options.fontColor, "#102030");
  assert.equal(edited.visualizations.one.options.backgroundColor, "#131a23");
  assert.deepEqual(edited.visualizations.two, changed.visualizations.two);
  assert.deepEqual(edited.dataSources, original.dataSources);
  assert.deepEqual(edited.layout, original.layout);
  const custom = { ...original, layout: { options: { backgroundColor: "#333333" } } };
  assert.ok(createStudioPresentation(custom, "light", view, app).definition === custom);
});

const { navigationHref } = load("common/theme/navigationTheme.ts");
const appUrl = "https://splunk.example/prefix/ja-JP/app/splunk-cisco-dashboards/";

test("native dashboard links carry the viewer theme without modifying other apps, downloads or searches", () => {
  const { origin } = new URL(appUrl);
  const link = `${appUrl}setup?setup=1&tool=ask-ai#ask-ai`;
  const dark = navigationHref(link, origin, "dark");
  assert.equal(dark, `${appUrl}setup?setup=1&tool=ask-ai&theme=dark#ask-ai`);
  assert.equal(navigationHref(dark, origin, "light"), dark.replace("theme=dark", "theme=light"));
  const studio = `${appUrl}studio_expandable_search_example`;
  assert.equal(navigationHref(studio, origin, "dark"), `${studio}?theme=dark`);
  for (const other of [link.replace("splunk.example", "another.example"),link.replace("splunk-cisco-dashboards","another"),
    `${appUrl}dashboard_manager#/story`, `${appUrl}search?q=foo`, `${appUrl}user_guide.pdf`]) {
    assert.equal(navigationHref(other, origin, "dark"), other);
  }
});

test("classic pages resolve the viewer once before startup, keep the route and cannot loop when a server ignores theme", async () => {
  const { prepareDashboardTheme } = load("common/theme/classicTheme.ts", {
    "./userTheme": userTheme(),
    "./navigationTheme": { themeDashboardLinks() {} },
    "@splunk/splunk-utils/url": { createStaticURL: (path) => "/prefix/en-US/static/" + path },
  });
  let requests = 0;
  const urls = [];
  const shellFor = (DASHBOARD_THEME, selected, href) => ({
    DASHBOARD_THEME,
    location: { href, replace: (to) => urls.push(to) },
    requirejs(paths, ready) {
      assert.deepEqual(paths, ["/prefix/en-US/static/build/api/get_theme.js"]);
      requests += 1;
      ready({ getTheme: async () => selected });
    },
  });
  const start = `${appUrl}setup?setup=1&step=4#tune-indexes`;
  const initial = shellFor("enterprise", "dark", start);
  assert.deepEqual(await Promise.all([prepareDashboardTheme(initial), prepareDashboardTheme(initial)]), [false, false]);
  assert.equal(requests, 1);
  assert.deepEqual(urls, [`${appUrl}setup?setup=1&step=4&theme=dark#tune-indexes`]);
  assert.equal(await prepareDashboardTheme(shellFor("dark", "dark", urls[0])), true);
  assert.equal(await prepareDashboardTheme(shellFor("enterprise", "dark", urls[0])), true);
  assert.equal(await prepareDashboardTheme(shellFor("enterprise", "light", start)), true);
  assert.equal(await prepareDashboardTheme({ DASHBOARD_THEME: "dark", location: { href: start } }), true);
  assert.equal(await prepareDashboardTheme({}), true);
  assert.equal(urls.length, 1);
  assert.equal(await prepareDashboardTheme(shellFor("dark", "light", urls[0])), false);
  assert.equal(urls[1], urls[0].replace("theme=dark", "theme=light"));
});


test("setup checks the user's theme in the same versioned script as its startup", () => {
  const config = require("../webpack.config.js")();
  const wizard = config.entry.setup_bootstrap;
  assert.equal(wizard.filename, "../start_bootstrap.js");
  assert.ok(wizard.import[0].endsWith("/common/theme/initializeDashboard.ts"));
  assert.ok(wizard.import[1].endsWith("/appserver/static/start_bootstrap.js"));
  const copy = config.plugins.find(plugin => plugin.constructor.name === "CopyPlugin");
  assert.ok(copy.patterns.some(pattern => pattern.globOptions?.ignore.includes("**/appserver/static/start_bootstrap.js")));
});

test("charts and legends resolve the same safe light colors and preserve the dark palette", () => {
  const { resolveSeriesColor, visualizationPalette, C3_VISUALIZATION_COLORS } =
    load("common/theme/c3VisualizationPalette.ts");
  for (const [name, paint] of Object.entries(C3_VISUALIZATION_COLORS)) {
    const light = resolveSeriesColor(paint, "light");
    assert.ok(contrast(light, "#f4f7fa") >= 3, name);
    assert.equal(visualizationPalette("light")[name], light);
    assert.equal(visualizationPalette("dark")[name], paint);
    assert.equal(resolveSeriesColor(paint, "dark"), paint);
  }
});

test("light NetOps bars contrast at their lowest fill opacity", () => {
  const { resolveSeriesColor } = load("common/theme/c3VisualizationPalette.ts");
  const templates = fs.readFileSync(path.join(web, "data/kpi-templates.ts"), "utf8");
  const colors = [...templates.matchAll(/color: '(#[a-f0-9]{6})'/gi)].map(match => match[1]);
  assert.ok(colors.length >= 5);
  const channels = (paint) => paint.slice(1).match(/../g).map(value => parseInt(value, 16));
  for (const bg of ["#ffffff", "#f7fbff"]) {
    for (const color of new Set(colors)) {
      const paint = resolveSeriesColor(color, "light");
      const fill = channels(paint).map((v, i) =>
        Math.round(v * 0.84 + channels(bg)[i] * 0.16).toString(16).padStart(2, "0")
      ).join("");
      assert.ok(contrast("#" + fill, bg) >= 3, color);
    }
  }
});

function browser(username) {
  const items = new Map();
  return {
    $C: { USERNAME: username, SPLUNK_UI_THEME: "enterprise" },
    items,
    localStorage: {
      getItem: key => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      removeItem: key => items.delete(key),
    },
  };
}

test("app theme overrides are opt-in and isolated by browser and account, and Follow Splunk clears them", async () => {
  const win = browser("user@example.com");
  const legacy = "splunk-cisco-dashboards:insights-workspace-color-scheme";
  win.items.set(legacy, "dark");
  win.items.set(storageHelpers(win).userScopedStorageKey(legacy), "dark");
  const original = new Map(win.items);
  let preference = "prismaLight";
  let requests = 0;
  const lookup = async () => { requests++; return preference; };
  const appTheme = userTheme(lookup, win);
  assert.equal(appTheme.readAppThemeChoice(), "splunk");
  assert.equal(await appTheme.resolveUserTheme(), "light");
  assert.equal(appTheme.saveAppThemeChoice("dark"), true);
  assert.equal(await userTheme(lookup, win).resolveUserTheme(), "dark");
  assert.equal(requests, 1, "manual startup should not wait for the platform");
  assert.equal(await appTheme.resolveSplunkTheme(), "light", "the underlying user preference is intact");
  assert.equal(userTheme(lookup, browser(win.$C.USERNAME)).readAppThemeChoice(), "splunk");
  win.$C.USERNAME = "viewer";
  assert.equal(appTheme.readAppThemeChoice(), "splunk");
  assert.equal(appTheme.saveAppThemeChoice("light"), true);
  preference = "enterpriseDark";
  assert.equal(await appTheme.resolveUserTheme(), "light");
  assert.equal(appTheme.saveAppThemeChoice("splunk"), true);
  assert.equal(await appTheme.resolveUserTheme(), "dark");
  win.$C.USERNAME = "user@example.com";
  assert.equal(appTheme.readAppThemeChoice(), "dark");
  assert.equal(appTheme.saveAppThemeChoice("splunk"), true);
  assert.deepEqual(win.items, original);
  preference = "enterprise";
  assert.equal(await appTheme.resolveUserTheme(), "light");
});

test("unavailable storage, invalid values and missing accounts keep the native theme without reporting false success", async () => {
  const win = browser("viewer");
  const theme = userTheme(async () => "enterpriseDark", win);
  win.localStorage.setItem = () => {};
  assert.equal(theme.saveAppThemeChoice("light"), false);
  win.localStorage.getItem = () => "invalid";
  assert.equal(await theme.resolveUserTheme(), "dark");
  assert.equal(theme.saveAppThemeChoice("splunk"), false, "verify the entry actually disappeared");
  win.localStorage.getItem = () => { throw Error("read blocked"); };
  assert.equal(theme.saveAppThemeChoice("splunk"), false);
  Object.defineProperty(win, "localStorage", { get() { throw Error("blocked"); } });
  assert.equal(await theme.resolveUserTheme(), "dark");
  assert.equal(theme.saveAppThemeChoice("light"), false);
  assert.equal(theme.saveAppThemeChoice("splunk"), false);
  const anonymous = browser("");
  const signedOut = userTheme(async () => "dark", anonymous);
  assert.equal(signedOut.saveAppThemeChoice("light"), false);
  assert.equal(await signedOut.resolveUserTheme(), "dark");
  assert.equal(anonymous.items.size, 0);
});

test("manual theme reaches classic navigation before startup and clearing it repairs stale themed links", async () => {
  const win = browser("viewer");
  const theme = userTheme(undefined, win);
  const links = [];
  const { prepareDashboardTheme } = load("common/theme/classicTheme.ts", {
    "./userTheme": theme,
    "./navigationTheme": { themeDashboardLinks: (value) => links.push(value) },
    "@splunk/splunk-utils/url": { createStaticURL: path => path },
  });
  const route = appUrl + "setup?setup=1&tool=ask-ai&theme=light#ask-ai";
  let url = route;
  let lookups = 0;
  const dashboard = (current) => ({
    DASHBOARD_THEME: current,
    location: { href: url, replace: to => { url = to; } },
    requirejs(paths, ready) { lookups++; ready({ getTheme: async () => "light" }); },
  });
  theme.saveAppThemeChoice("dark");
  assert.equal(await prepareDashboardTheme(dashboard("light")), false);
  assert.equal(url, route.replace("theme=light", "theme=dark"));
  assert.equal(await prepareDashboardTheme(dashboard("enterpriseDark")), true);
  assert.equal(lookups, 0);
  theme.saveAppThemeChoice("splunk");
  assert.equal(await prepareDashboardTheme(dashboard("dark")), false);
  assert.equal(url, route);
  assert.equal(await prepareDashboardTheme(dashboard("light")), true);
  assert.deepEqual(links, ["dark", "light"]);
});

test("a theme reload carries only the current user's time controls across one reload on this history entry", () => {
  const win = browser("viewer");
  const existing = { state: "unrelated" };
  let reloads = 0;
  win.history = { state: existing, replaceState(state) { this.state = state; } };
  win.location = { reload() { reloads++; } };
  const { reloadWithTheme, themeReloadSettings, clearThemeReloadSettings } =
    load("pages/executive_insights/themeReload.ts", { "@/common/config/insightsWorkspaces": storageHelpers(win) }, win);
  const range = { earliest: "-7d@h", latest: "now", label: "Last 7 days", spanSeconds: 604800 };
  reloadWithTheme("secure", range, 60);
  assert.equal(reloads, 1);
  assert.equal(themeReloadSettings("dc"), undefined);
  win.$C.USERNAME = "other";
  assert.equal(themeReloadSettings("secure"), undefined);
  win.$C.USERNAME = "viewer";
  assert.deepEqual(themeReloadSettings("secure"), { earliest: "-7d@h", latest: "now", refresh: 60 });
  const key = Object.keys(win.history.state).find(k => !(k in existing));
  win.history.state[key].refresh = "1";
  assert.equal(themeReloadSettings("secure"), undefined);
  clearThemeReloadSettings("secure");
  assert.deepEqual(win.history.state, existing);
  assert.equal(themeReloadSettings("secure"), undefined);
  assert.equal(win.items.size, 0);
  win.history.replaceState = () => { throw Error("unavailable"); };
  reloadWithTheme("secure", range, 60);
  assert.equal(reloads, 2);
});

test("the Command Center time range is transient on all 20 original Studio dashboards", () => {
  const { studioViewsByCenter } = require("../src/main/webapp/pages/command_center/definitions.cjs");
  const names = Object.values(studioViewsByCenter).flat();
  assert.equal(names.length, 20);
  const params = new URLSearchParams({ "form.time_tok.earliest": "-4h@h", "form.time_tok.latest": "now" });
  for (const name of names) {
    const xml = fs.readFileSync(path.join(views, name + ".xml"), "utf8");
    const source = JSON.parse(xml.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)[1]);
    const snapshot = structuredClone(source);
    const key = Object.keys(source.inputs).find(id => source.inputs[id].options?.token === "time_tok");
    assert.ok(key, name);
    for (const theme of ["light", "dark"]) {
      const base = createStudioPresentation(source, theme, name, app);
      const { definition, authoredDefinition } = withCommandCenterTime(base, params);
      assert.equal(definition.inputs[key].options.defaultValue, "-4h@h,now,auto", name);
      assert.deepEqual(authoredDefinition(structuredClone(definition)), snapshot);
      const edited = structuredClone(definition);
      edited.inputs[key].options.defaultValue = "-15m,now,auto";
      assert.equal(authoredDefinition(edited).inputs[key].options.defaultValue, "-15m,now,auto");
      assert.deepEqual(source, snapshot);
      const invalid = new URLSearchParams(params);
      invalid.set("form.time_tok.earliest", "0,now | stats count");
      assert.equal(withCommandCenterTime(base, invalid), base);
      assert.equal(withCommandCenterTime(base, new URLSearchParams()), base);
    }
  }
});

test("Dashboard Manager leaves the Splunk navigation shell background to the active theme", () => {
  const css = fs.readFileSync(path.join(appRoot, "src/main/webapp/common/styles/commonstyles.css"), "utf8");
  assert.doesNotMatch(css, /^div\[role=["']main["']\]\s*\{[^}]*background(?:-color)?\s*:/m);
});
