"use strict";

const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const babel = require("@babel/core");

const packageRoot = path.resolve(__dirname, "..");
const readSource = (relativePath) =>
  fs.readFileSync(path.join(packageRoot, relativePath), "utf8");

const managerScope = readSource(
  "src/main/webapp/common/config/managedStudioViews.js",
);
const dashboardPersistence = readSource("src/main/webapp/common/lib/splunk.js");
const editor = readSource(
  "src/main/webapp/pages/dashboardbuilder/DashboardStudioEditor.jsx",
);
const homePage = readSource(
  "src/main/webapp/pages/dashboardbuilder/DBHomePage.jsx",
);
const searchbasePicker = readSource(
  "src/main/webapp/pages/dashboardbuilder/DropdownWithSearch.jsx",
);
const setupTuner = readSource(
  "src/main/webapp/pages/macro_index_tuning/index.tsx",
);
const commonStyles = readSource("src/main/webapp/common/styles/commonstyles.css");
const userGuide = readSource("src/main/webapp/pages/user_guide/userGuide.md");
const setupBootstrap = readSource(
  "src/main/resources/splunk/appserver/static/start_bootstrap.js",
);
const defaultMacros = readSource(
  "src/main/resources/splunk/default/macros.conf",
);
const searchbase = readSource(
  "src/main/resources/splunk/default/searchbase.conf",
);

const readTopLevelConst = (source, name) => {
  const start = source.indexOf(`const ${name} =`);
  assert.notEqual(start, -1, `Expected ${name} to be declared`);
  const end = source.indexOf("\n};", start);
  assert.notEqual(end, -1, `Expected ${name} to end with a top-level block`);
  return source.slice(start, end + 3);
};

const evaluateTypeScriptConst = (source, name, context = {}) => {
  const declaration = readTopLevelConst(source, name);
  const compiled = babel.transformSync(
    `${declaration}\nmodule.exports = ${name};`,
    {
      filename: "setup-contract.ts",
      presets: ["@babel/preset-typescript"],
    },
  ).code;
  const moduleRecord = { exports: {} };
  const loadDeclaration = vm.runInNewContext(
    `(function(module, exports) {${compiled}\n})`,
    context,
  );
  loadDeclaration(moduleRecord, moduleRecord.exports);
  return moduleRecord.exports;
};

const compiledManagerScope = babel.transformSync(managerScope, {
  plugins: ["@babel/plugin-transform-modules-commonjs"],
}).code;
const moduleRecord = { exports: {} };
const loadManagerScope = vm.runInNewContext(
  `(function(require, module, exports) {${compiledManagerScope}\n})`,
);
loadManagerScope(
  (moduleId) => {
    if (moduleId === "../lib/constants") {
      return { INSIGHTS_APP_ID: "splunk-cisco-dashboards" };
    }
    throw new Error(`Unexpected import: ${moduleId}`);
  },
  moduleRecord,
  moduleRecord.exports,
);

const { getDashboardManagerScope, requiresDashboardManagerRuntime } = moduleRecord.exports;

assert.equal(
  requiresDashboardManagerRuntime({
    dataSources: { primary: { type: "ds.searchbase" } },
  }),
  true,
);
assert.equal(
  requiresDashboardManagerRuntime({
    visualizations: {
      action: { type: "splunk.cisco_drilldown_action" },
    },
  }),
  true,
);
assert.equal(
  requiresDashboardManagerRuntime(
    JSON.stringify({
      inputs: { time: { type: "input.simpleTimePicker" } },
    }),
  ),
  true,
);
assert.equal(
  requiresDashboardManagerRuntime({
    dataSources: { primary: { type: "ds.search" } },
    visualizations: { chart: { type: "splunk.area" } },
    inputs: { time: { type: "input.timerange" } },
  }),
  false,
);
assert.equal(
  requiresDashboardManagerRuntime({
    visualizations: {
      note: {
        type: "splunk.markdown",
        options: { markdown: "Documentation for ds.searchbase" },
      },
    },
  }),
  false,
  "Text mentioning an extension type must not hide an otherwise native dashboard",
);
assert.equal(
  getDashboardManagerScope(
    {
      title: "scd_shared_dashboard",
      app: "splunk-cisco-dashboards",
      tag: "dashboard_manager",
      owner: "creator",
      sharing: "app",
    },
    "another-app-user",
  ),
  "shared",
  "App-shared Dashboard Manager dashboards must remain discoverable to app users",
);

assert.match(
  dashboardPersistence,
  /requiresDashboardManagerRuntime\(jsonDefinition\)[\s\S]*?\? ' isVisible="false"'[\s\S]*?: ''/,
  "Create, copy, and metadata paths must derive native visibility from the definition",
);
assert.match(
  editor,
  /requiresDashboardManagerRuntime\(jsonDefinition\)[\s\S]*?\? ' isVisible="false"'[\s\S]*?: ""/,
  "Editor saves must derive native visibility from the latest definition",
);
assert.match(
  homePage,
  /need those extensions are hidden[\s\S]*?native-only definitions remain available/,
  "Dashboard Manager help must explain conditional native visibility",
);
assert.match(
  homePage,
  /label="Edit"[\s\S]*?handleEditDashboard\(dash\)/,
  "Dashboard library cards must expose a labeled Edit action",
);
assert.match(
  homePage,
  /label="Edit Dashboard"[\s\S]*?handleEditDashboard\(selectedDash\)/,
  "Dashboard previews must let builders resume editing directly",
);
assert.match(
  homePage,
  /const \[dashboardScope, setDashboardScope\] = useState\("yours"\)/,
  "Dashboard Manager must open on the user's dashboards so newly created dashboards expose Edit",
);
assert.match(
  homePage,
  /const \[dashboardSharing, setDashboardSharing\] = useState\("user"\)/,
  "New Dashboard Manager dashboards must default to private creation",
);
assert.match(
  homePage,
  /<RadioList[\s\S]*?value="user"[\s\S]*?Private[\s\S]*?value="app"[\s\S]*?Shared in App/,
  "The create dialog must keep both private and app-sharing choices visible",
);
assert.match(
  dashboardPersistence,
  /sharing = 'user'[\s\S]*?sharing !== 'app'[\s\S]*?owner: namespaceOwner[\s\S]*?sharing: 'app'[\s\S]*?'perms\.read': '\*'/,
  "Only explicit app-shared creation must promote the dashboard to the native shared-app ACL",
);
assert.match(
  editor,
  /const namespaceOwners = \[\.\.\.new Set\(\[owner, "nobody"\]\.filter\(Boolean\)\)\][\s\S]*?if \(response\.status !== 404\)/,
  "Dashboard saves must retry the native shared-app owner namespace after a missing private namespace",
);
assert.match(
  editor,
  /DASHBOARD_MANAGER_TAG,[\s\S]*?undefined,[\s\S]*?"app"/,
  "Dashboard Manager clone and legacy create paths must explicitly request app sharing",
);
assert.match(
  readSource("src/main/webapp/pages/dashboardbuilder/DashboardStudioDrilldownModal.jsx"),
  /colorScheme,[\s\S]*?undefined,[\s\S]*?'app'/,
  "Generated drilldown dashboards must explicitly request app sharing",
);
assert.match(
  commonStyles,
  /dropdown-kpi-compact-toggle[\s\S]*?dropdown-kpi-item-compact/,
  "The Searchbase picker must style both its compact-results control and compact rows",
);
assert.match(
  commonStyles,
  /\.dropdown-kpi-menu \{[\s\S]*?min-width: 440px;[\s\S]*?max-height: calc\(100vh - 24px\);[\s\S]*?resize: both;/,
  "The Searchbase picker must be resizable without exceeding the viewport",
);
assert.match(
  searchbasePicker,
  /const \[compactResults, setCompactResults\] = useState\(true\)[\s\S]*?Compact rows[\s\S]*?compact=\{compactResults\}/,
  "The Searchbase picker must start compact and let users reveal full metadata",
);
assert.match(
  searchbasePicker,
  /useId[\s\S]*?htmlFor=\{compactResultsToggleId\}[\s\S]*?id=\{compactResultsToggleId\}/,
  "The compact-results label must remain associated with its native checkbox",
);
assert.match(
  searchbasePicker,
  /\{!compact && \([\s\S]*?dropdown-kpi-item-id[\s\S]*?dropdown-kpi-row-tags/,
  "Compact rows must omit secondary search metadata without changing selection behavior",
);
assert.match(
  userGuide,
  /Dashboard\s+Manager now makes Edit visible[\s\S]*?compact[\s\S]*?metadata on demand/,
  "Current in-app release notes must cover Dashboard Manager resume and compact picker changes",
);

const selectAppOwnedIndexMacroNames = evaluateTypeScriptConst(
  setupTuner,
  "selectAppOwnedIndexMacroNames",
);
const effectiveMacros = [
  { name: "index_identity", acl: { app: "splunk-cisco-dashboards" } },
  { name: "index_dns_umbrella", acl: { app: "splunk-cisco-dashboards" } },
  { name: "index_network_ftd", acl: { app: "splunk-cisco-dashboards" } },
  { name: "index_thruput(1)", acl: { app: "splunk-cisco-dashboards" } },
  { name: "index_bad-name", acl: { app: "splunk-cisco-dashboards" } },
  { name: "index_time_delta", acl: { app: "SA-EndpointProtection" } },
  { name: "not_an_index_macro", acl: { app: "splunk-cisco-dashboards" } },
];
const routingMacroNames = selectAppOwnedIndexMacroNames(
  effectiveMacros,
  "splunk-cisco-dashboards",
);
assert.deepEqual(Array.from(routingMacroNames), [
  "index_dns_umbrella",
  "index_identity",
  "index_network_ftd",
]);
const buildIndexMacroOrClause = evaluateTypeScriptConst(
  setupTuner,
  "buildIndexMacroOrClause",
);
const routingPredicate = buildIndexMacroOrClause(routingMacroNames);
assert.match(routingPredicate, /`index_identity`/);
assert.match(routingPredicate, /`index_network_ftd`/);
assert.doesNotMatch(
  routingPredicate,
  /index_thruput|index_time_delta|\([^)]*\)/,
  "Generated routing SPL must never invoke parameterized or foreign macros",
);
const injectIndexMacroOrClause = evaluateTypeScriptConst(
  setupTuner,
  "injectIndexMacroOrClause",
  {
    buildIndexMacroOrClause,
    SCD_INDEX_MACRO_OR_PLACEHOLDER: "__SCD_INDEX_MACRO_OR__",
  },
);
const tuningSearchBlock = searchbase.match(
  /\[admin_macro_index_tuning\]([\s\S]*?)(?=\n\[[^\]]+\])/,
)?.[1];
assert.ok(tuningSearchBlock, "Searchbase must contain the setup tuning search");
const tuningTstatsLine = tuningSearchBlock.match(/\nsearch = ([^\n]+)\\\n/)?.[1];
assert.ok(tuningTstatsLine, "The setup tuning search must start with tstats");
const injectedTuningSearch = injectIndexMacroOrClause(
  tuningTstatsLine,
  routingMacroNames,
);
assert.doesNotMatch(injectedTuningSearch, /index_time_delta|index_thruput/);
assert.equal(
  Array.from(injectedTuningSearch).filter((character) => character === "(")
    .length,
  Array.from(injectedTuningSearch).filter((character) => character === ")")
    .length,
  "The generated tstats predicate must keep balanced parentheses",
);
assert.match(
  setupTuner,
  /selectAppOwnedIndexMacroNames\(entries \?\? \[\], APP_NAME\)/,
  "The effective macro inventory must be restricted to this app before dispatch",
);

const cleanIndexToken = evaluateTypeScriptConst(setupTuner, "cleanIndexToken");
const extractIndexTokens = evaluateTypeScriptConst(
  setupTuner,
  "extractIndexTokens",
  { cleanIndexToken },
);
const concreteIndexPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;
const collectConcreteCimDiscoveryIndexes = evaluateTypeScriptConst(
  setupTuner,
  "collectConcreteCimDiscoveryIndexes",
  {
    CONCRETE_INDEX_NAME_PATTERN: concreteIndexPattern,
    extractIndexTokens,
  },
);
assert.deepEqual(
  Array.from(
    collectConcreteCimDiscoveryIndexes([
      { draftDefinition: "index IN (network, network_dnac)" },
      { draftDefinition: "index IN (*)" },
      { draftDefinition: "index=network_spaces" },
      { draftDefinition: "index IN (network*)" },
    ]),
  ),
  ["network", "network_dnac", "network_spaces"],
  "CIM discovery must use only exact indexes from the Configure data draft",
);
const buildCimDataModelDiscoverySearch = evaluateTypeScriptConst(
  setupTuner,
  "buildCimDataModelDiscoverySearch",
  {
    CIM_APP_NAME: "Splunk_SA_CIM",
    CONCRETE_INDEX_NAME_PATTERN: concreteIndexPattern,
  },
);
const endpointDiscoverySearch = buildCimDataModelDiscoverySearch(
  {
    macro: "cim_Endpoint_indexes",
    dataModel: "Endpoint",
    rootNodes: ["Ports", "Processes"],
  },
  ["network", "ep_endpoint"],
);
assert.match(endpointDiscoverySearch, /FROM datamodel=Endpoint/);
assert.match(
  endpointDiscoverySearch,
  /WHERE \(nodename=Ports OR nodename=Processes\) AND index IN \("network", "ep_endpoint"\)/,
);
const networkResolutionDiscoverySearch = buildCimDataModelDiscoverySearch(
  {
    macro: "cim_Network_Resolution_indexes",
    dataModel: "Network_Resolution",
    rootNodes: ["DNS"],
    rootSearch: "tag=network tag=resolution tag=dns",
  },
  ["cisco_umbrella"],
);
assert.match(
  networkResolutionDiscoverySearch,
  /\| search index IN \("cisco_umbrella"\) \(tag=network tag=resolution tag=dns\)/,
  "CIM discovery must search tagged raw events before allowlists are saved",
);
assert.match(
  networkResolutionDiscoverySearch,
  /\| stats count as events values\(index\) as indexes values\(sourcetype\) as sourcetypes dc\(sourcetype\) as sourcetype_count/,
);
assert.doesNotMatch(
  networkResolutionDiscoverySearch,
  /FROM datamodel=Network_Resolution/,
  "CIM discovery must not inherit an empty saved data-model index macro",
);
assert.doesNotMatch(endpointDiscoverySearch, /index IN \(\*\)/);
assert.throws(
  () =>
    buildCimDataModelDiscoverySearch(
      {
        macro: "cim_Endpoint_indexes",
        dataModel: "Endpoint",
        rootNodes: ["Ports"],
      },
      ["network*"],
    ),
  /invalid or wildcard index name/,
);
const formatMacroDefinition = evaluateTypeScriptConst(
  setupTuner,
  "formatMacroDefinition",
  {
    cleanIndexToken,
    DEFAULT_INDEX_IN_DEFINITION: "index IN (*)",
    DEFAULT_INDEX_OR_DEFINITION: "(index=*)",
    DEFAULT_SOURCETYPE_IN_DEFINITION: "sourcetype IN (*)",
  },
);
const isPureIndexAllowlistDefinition = evaluateTypeScriptConst(
  setupTuner,
  "isPureIndexAllowlistDefinition",
);
const buildAdditiveCimDraftDefinition = evaluateTypeScriptConst(
  setupTuner,
  "buildAdditiveCimDraftDefinition",
  {
    cleanIndexToken,
    extractIndexTokens,
    formatMacroDefinition,
    isPureIndexAllowlistDefinition,
  },
);
assert.equal(
  buildAdditiveCimDraftDefinition("index IN (aci, nd)", ["aci"]),
  "index IN (aci, nd)",
  "A bounded CIM scan must not remove a saved but dormant index",
);
assert.equal(
  buildAdditiveCimDraftDefinition("(index=aci OR index=nd)", ["aci"]),
  "(index=aci OR index=nd)",
  "Discovery must not rewrite an equivalent saved definition when no index is new",
);
assert.equal(
  buildAdditiveCimDraftDefinition("index IN (aci)", ["cisco_ise", "aci"]),
  "index IN (aci, cisco_ise)",
  "CIM discovery must add newly detected indexes to the saved allowlist",
);
assert.equal(
  buildAdditiveCimDraftDefinition("()", ["cisco_umbrella"]),
  "index IN (cisco_umbrella)",
  "An empty CIM placeholder must accept indexes found during discovery",
);
assert.equal(
  buildAdditiveCimDraftDefinition("index IN (*)", ["aci"]),
  "index IN (*)",
  "Discovery must preserve an explicit wildcard allowlist",
);
assert.equal(
  buildAdditiveCimDraftDefinition("custom_current_predicate", ["aci"]),
  "custom_current_predicate",
  "Discovery must not rewrite a non-standard current definition",
);
assert.equal(
  buildAdditiveCimDraftDefinition("index=aci sourcetype=cisco:ise:syslog", [
    "cisco_ise",
  ]),
  "index=aci sourcetype=cisco:ise:syslog",
  "Discovery must preserve non-index predicates in a custom definition",
);
const normalizeCimModelSelection = evaluateTypeScriptConst(
  setupTuner,
  "normalizeCimModelSelection",
);
const approvedCimMacros = [
  "cim_Alerts_indexes",
  "cim_Authentication_indexes",
  "cim_Network_Traffic_indexes",
];
assert.deepEqual(
  Array.from(
    normalizeCimModelSelection(approvedCimMacros, [
      "cim_Network_Traffic_indexes",
      "removed_model",
      "cim_Authentication_indexes",
      "cim_Authentication_indexes",
    ]),
  ),
  ["cim_Authentication_indexes", "cim_Network_Traffic_indexes"],
  "CIM selection must discard unknown values, deduplicate, and retain catalog order",
);
assert.deepEqual(
  Array.from(normalizeCimModelSelection(approvedCimMacros, [])),
  [],
  "An empty CIM selection must remain an explicit no-tuning choice",
);
const selectCimRowsByMacroNames = evaluateTypeScriptConst(
  setupTuner,
  "selectCimRowsByMacroNames",
);
const selectMatchedCimMacroNames = evaluateTypeScriptConst(
  setupTuner,
  "selectMatchedCimMacroNames",
  { normalizeCimModelSelection },
);
const cimSelectionRows = [
  {
    macro: "cim_Alerts_indexes",
    changed: true,
    events: 12,
    draftDefinition: "index IN (alerts)",
  },
  {
    macro: "cim_Authentication_indexes",
    changed: true,
    events: 4,
    draftDefinition: "index IN (auth)",
  },
  {
    macro: "cim_Network_Traffic_indexes",
    changed: false,
    events: 0,
    draftDefinition: "index IN (network)",
  },
];
assert.deepEqual(
  Array.from(selectMatchedCimMacroNames(approvedCimMacros, cimSelectionRows)),
  ["cim_Alerts_indexes", "cim_Authentication_indexes"],
  "Every CIM model backed by matching data must enter the setup draft automatically",
);
assert.deepEqual(
  Array.from(
    selectCimRowsByMacroNames(cimSelectionRows, [
      "cim_Authentication_indexes",
      "cim_Network_Traffic_indexes",
    ]),
    (row) => ({ ...row }),
  ),
  [
    cimSelectionRows[1],
    cimSelectionRows[2],
  ],
  "The review control may still narrow the automatically selected CIM rows",
);
assert.deepEqual(
  Array.from(selectCimRowsByMacroNames(cimSelectionRows, [])),
  [],
  "Continuing without CIM tuning must produce no eligible CIM rows",
);
assert.match(
  setupTuner,
  /loadMacroDetailsByConfig\(\s*CIM_MACRO_CONFIGS,\s*\{ requireDefinitions: true \},\s*\)/,
  "CIM discovery must require a trustworthy saved-definition baseline",
);
const fallbackCatalogSource = setupTuner.match(
  /const FALLBACK_SCD_INDEX_MACRO_NAMES = \[([\s\S]*?)\] as const;/,
)?.[1];
assert.ok(fallbackCatalogSource, "Setup must retain a safe routing fallback");
const fallbackRoutingMacros = Array.from(
  fallbackCatalogSource.matchAll(/"(index_[A-Za-z0-9_]+)"/g),
  ([, name]) => name,
);
const configuredRoutingMacros = Array.from(
  defaultMacros.matchAll(/^\[(index_[A-Za-z0-9_]+)\]$/gm),
  ([, name]) => name,
).sort();
assert.deepEqual(
  fallbackRoutingMacros,
  configuredRoutingMacros,
  "The safe fallback must exactly match this app's shipped index macros",
);

const requirementsStart = setupTuner.indexOf(
  "const CORE_DATA_MODEL_REQUIREMENTS:",
);
const requirementsEnd = setupTuner.indexOf(
  "] as const;",
  requirementsStart,
);
assert.ok(
  requirementsStart >= 0 && requirementsEnd > requirementsStart,
  "Setup must declare its required data-model catalog",
);
const requirementsSource = setupTuner.slice(
  requirementsStart,
  requirementsEnd,
);
const requirementObjects =
  requirementsSource.match(/\n  \{[\s\S]*?\n  \},?/g) || [];
const dataModelRequirements = requirementObjects.map((source) => {
  const capabilitySource = source.match(
    /applicableCapabilities:\s*\[([^\]]*)\]/,
  )?.[1];
  const applicableCapabilities = capabilitySource
    ? Array.from(
        capabilitySource.matchAll(/"([^"]+)"/g),
        ([, capabilityId]) => capabilityId,
      )
    : undefined;
  return {
    key: source.match(/key:\s*"([^"]+)"/)?.[1],
    label: source.match(/label:\s*"([^"]+)"/)?.[1],
    app: source.match(/app:\s*([A-Z0-9_]+)/)?.[1],
    model: source.match(/model:\s*"([^"]+)"/)?.[1],
    priority: source.match(/priority:\s*"([^"]+)"/)?.[1],
    ...(applicableCapabilities ? { applicableCapabilities } : {}),
  };
});
assert.equal(dataModelRequirements.length, 14);

const dataCenterModels = dataModelRequirements
  .filter((requirement) =>
    requirement.applicableCapabilities?.includes("data-center"),
  )
  .map((requirement) => requirement.model);
assert.deepEqual(dataCenterModels, [
  "Cisco_DCN_Auth",
  "Cisco_DCN_Counters",
  "Cisco_DCN_Events",
  "Cisco_DCN_Fault",
  "Cisco_DCN_Health",
  "Cisco_DCN_Statistics",
  "Cisco_DCN_Systems",
  "Cisco_DCN_nexus_dashboard",
]);

const selectApplicableDataModelRequirements = evaluateTypeScriptConst(
  setupTuner,
  "selectApplicableDataModelRequirements",
);
const nonDataCenterCapabilities = new Set([
  "enterprise-networking",
  "identity",
  "security",
  "intersight",
  "thousandeyes",
]);
const withoutDataCenterModels = selectApplicableDataModelRequirements(
  dataModelRequirements,
  nonDataCenterCapabilities,
);
assert.deepEqual(
  Array.from(withoutDataCenterModels, (requirement) => requirement.model),
  [
    "Cisco_Catalyst_App",
    "Cisco_Security",
    "Cisco_Intersight",
    "Cisco_ThousandEyes",
    "Authentication",
    "Network_Traffic",
  ],
  "A completed discovery without DC evidence must omit every DC Networking model",
);

assert.deepEqual(
  Array.from(
    selectApplicableDataModelRequirements(
      dataModelRequirements,
      new Set(["intersight"]),
    ),
    (requirement) => requirement.model,
  ),
  ["Cisco_Intersight", "Authentication", "Network_Traffic"],
  "Intersight data must require its vendor model and the CIM baseline",
);
assert.deepEqual(
  Array.from(
    selectApplicableDataModelRequirements(
      dataModelRequirements,
      new Set(["identity"]),
    ),
    (requirement) => requirement.model,
  ),
  ["Cisco_Catalyst_App", "Authentication", "Network_Traffic"],
  "ISE identity data must require the Enterprise Networking model, not the Security model",
);
assert.deepEqual(
  Array.from(
    selectApplicableDataModelRequirements(
      dataModelRequirements,
      new Set(["security"]),
    ),
    (requirement) => requirement.model,
  ),
  ["Cisco_Security", "Authentication", "Network_Traffic"],
  "Security data must require the Cisco Security model and the CIM baseline",
);

const withDataCenterModels = selectApplicableDataModelRequirements(
  dataModelRequirements,
  new Set([...nonDataCenterCapabilities, "data-center"]),
);
assert.deepEqual(
  Array.from(
    withDataCenterModels.filter((requirement) =>
      requirement.applicableCapabilities?.includes("data-center"),
    ),
    (requirement) => requirement.model,
  ),
  dataCenterModels,
  "Detected DC evidence must retain all eight DC Networking models",
);
assert.deepEqual(
  Array.from(
    selectApplicableDataModelRequirements(dataModelRequirements, null),
    (requirement) => requirement.model,
  ),
  dataModelRequirements.map((requirement) => requirement.model),
  "Unavailable discovery evidence must preserve the conservative full catalog",
);
assert.match(
  setupBootstrap,
  /setupRoot\.dataset\.scdSetupDiscoveryState = errors\.data \? "error" : "ready";[\s\S]*?setupRoot\.dataset\.scdSetupDetectedCapabilities =\s*detectedCapabilityIds\.join\(","\);/,
  "Static discovery must bridge its completed capability evidence to React",
);
assert.match(
  setupTuner,
  /setupRoot\?\.dataset\.scdSetupDiscoveryState !== "ready"\)\s*\{\s*return null;\s*\}[\s\S]*?setupRoot\.dataset\.scdSetupDetectedCapabilities/,
  "React must distinguish completed empty evidence from missing or failed discovery",
);
assert.match(
  setupTuner,
  /selectApplicableDataModelRequirements\(\s*CORE_DATA_MODEL_REQUIREMENTS,\s*setupMode \? readDetectedSetupCapabilityIds\(\) : null,\s*\)/,
  "The acceleration list must be derived from setup discovery evidence",
);
assert.match(
  setupTuner,
  /if \(!setupScanReady\) \{[\s\S]*?The routing scan must finish successfully before you continue\./,
  "Step 4 must not advance after a failed routing scan",
);
assert.match(
  setupTuner,
  /scanState === "error"[\s\S]*?Routing scan did not complete[\s\S]*?run the scan again before continuing/,
  "A failed Step 4 scan must never be announced as complete",
);
assert.match(
  setupTuner,
  /onClick=\{continueToCim\}[\s\S]*?aria-describedby="scd-routing-scan-guidance"/,
  "The Continue to CIM action must expose persistent routing-scan guidance",
);
assert.match(
  setupTuner,
  /const SETUP_ROUTE_GUARD_MESSAGE =\s*"Complete the routing scan before opening later setup steps\.";/,
  "The invalid-route guard must explain the prerequisite clearly",
);
assert.match(
  setupTuner,
  /!\["tune-cim", "review"\]\.includes\(setupRoute\)[\s\S]*?message: SETUP_ROUTE_GUARD_MESSAGE[\s\S]*?history\.replaceState\(null, "", "#tune-indexes"\)[\s\S]*?setSetupRoute\("tune-indexes"\)/,
  "Later setup hashes must return to Step 4 until routing is ready",
);
assert.match(
  setupTuner,
  /scanState !== "ready"\)\s*\{\s*return;\s*\}[\s\S]*?current\.message === SETUP_ROUTE_GUARD_MESSAGE[\s\S]*?\{ state: "idle" \}/,
  "A successful routing scan must clear only stale route-guard feedback",
);
assert.match(
  setupTuner,
  /if \(integratedSetupView && scanState !== "ready"\) \{[\s\S]*?complete the routing scan before finishing setup/,
  "Direct navigation must not let integrated setup finish after a failed routing scan",
);
assert.match(
  setupTuner,
  /useState<string\[\]>\(\[\]\)[\s\S]*?label="Data models to tune"[\s\S]*?selectAllAppearance="checkbox"/,
  "Step 5 must provide an accessible picker for reviewing or clearing automatic CIM matches",
);
assert.match(setupBootstrap, /"Tune CIM models"/);
assert.match(setupTuner, /"Tune CIM models"/);
const cimDiscoveryCatalog = setupTuner.match(
  /const CIM_DATA_MODEL_DISCOVERY_CONFIGS = \[([\s\S]*?)\] as const;/,
)?.[1];
assert.ok(cimDiscoveryCatalog, "The approved CIM discovery catalog must exist");
assert.equal(
  [...cimDiscoveryCatalog.matchAll(/model: "([^"]+)"/g)].length,
  22,
  "Step 5 must expose exactly the 22 approved CIM data models",
);
assert.doesNotMatch(
  cimDiscoveryCatalog,
  /cim_Application_State_indexes|model: "App"/,
  "The removed App data model must not remain discoverable or selectable",
);
assert.match(
  setupTuner,
  /<CollapsiblePanel\s+appearance="subtle"\s+defaultOpen[\s\S]*?title=\{setupCimReviewTitle\}/,
  "The selected-model review must be visible by default",
);
assert.match(
  setupTuner,
  /cimScanState === "ready"[\s\S]*?selectCimRowsByMacroNames\(\s*cimRows,\s*selectedSetupCimMacroNames,\s*\)[\s\S]*?const setupCimChangesToSave/,
  "The automatically populated CIM selection must feed the final setup changes",
);
assert.match(
  setupTuner,
  /setSelectedSetupCimMacroNames\(\s*selectMatchedCimMacroNames\(CIM_MACRO_NAMES, discoveredRows\),\s*\)[\s\S]*?Matching models enter the draft plan automatically\./,
  "Step 5 must automatically add matched CIM models to the draft plan",
);
assert.match(
  setupTuner,
  /let cimContinueActionLabel = "Skip CIM tuning";[\s\S]*?isCimLoading[\s\S]*?"Continue to review"[\s\S]*?cimScanState === "ready"[\s\S]*?"Review changes"[\s\S]*?"Continue to review"/,
  "The Step 5 continuation label must distinguish discovery, review, and the initial skip path",
);
assert.match(
  setupTuner,
  /disabled=\{isCimLoading \|\| isSavingCim \? "dimmed" : false\}[\s\S]*?label=\{cimContinueActionLabel\}/,
  "Step 5 must not allow navigation while CIM discovery or saving is active",
);
assert.match(
  commonStyles,
  /\.diag-modal-content code\s*\{/,
  "The legacy light-only code treatment must remain scoped to its diagnostic modal",
);
assert.doesNotMatch(
  commonStyles,
  /(?:^|\n)code\s*\{/,
  "Legacy code colors must not leak into dark setup surfaces",
);
assert.match(
  setupTuner,
  /<Typography[\s\S]*?as="code"[\s\S]*?color=\{\$tone\}[\s\S]*?variant="monoSmallBody"[\s\S]*?withReset/,
  "Definition previews must use reset, theme-aware SUI code typography",
);
assert.match(
  setupTuner,
  /<SetupDefinitionPreview[^>]*>[\s\S]*?\{row\.draftDefinition \|\| "—"\}[\s\S]*?<\/SetupDefinitionPreview>/,
  "Step 4 routing definitions must use the theme-safe preview component",
);
assert.match(
  setupTuner,
  /const SetupTruncatedDefinitionPreview = styled\(SetupDefinitionPreview\)`[\s\S]*?text-overflow: ellipsis;[\s\S]*?white-space: nowrap;/,
  "Step 5 definition previews must remain one-line and ellipsized inside compact table rows",
);
assert.match(
  setupTuner,
  /<SetupTruncatedDefinitionPreview[\s\S]*?title=\{row\.draftDefinition \|\| "Not set"\}[\s\S]*?\{row\.draftDefinition \|\| "Not set"\}[\s\S]*?<\/SetupTruncatedDefinitionPreview>/,
  "Step 5 generated CIM definitions must use the theme-safe preview component",
);
assert.match(
  setupTuner,
  /for \(const row of setupCimRowsToSave\)/,
  "Final setup must persist every selected CIM row, including effective definitions that already match",
);

console.log("Dashboard Manager visibility and setup regression checks passed.");
