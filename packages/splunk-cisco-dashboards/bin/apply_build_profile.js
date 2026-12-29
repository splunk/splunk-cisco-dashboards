#!/usr/bin/env node
/* eslint-disable no-console */

"use strict";

const fs = require("fs");
const path = require("path");
const { XMLBuilder, XMLParser } = require("fast-xml-parser");
const { studioViewsByCenter, destinations } = require("../src/main/webapp/pages/command_center/definitions.cjs");

const PACKAGE_ROOT = path.resolve(__dirname, "..");
const SOURCE_RESOURCES_DIR = path.join(
  PACKAGE_ROOT,
  "src",
  "main",
  "resources",
  "splunk",
);
const MANIFEST_PATH = path.join(
  PACKAGE_ROOT,
  "config",
  "build-profile-manifest.json",
);
const SOURCE_VIEWS_DIR = path.join(
  PACKAGE_ROOT,
  "src",
  "main",
  "resources",
  "splunk",
  "default",
  "data",
  "ui",
  "views",
);
const SOURCE_SEARCHBASE_PATH = path.join(
  PACKAGE_ROOT,
  "src",
  "main",
  "resources",
  "splunk",
  "default",
  "searchbase.conf",
);
const SOURCE_SAVEDSEARCHES_PATH = path.join(
  PACKAGE_ROOT,
  "src",
  "main",
  "resources",
  "splunk",
  "default",
  "savedsearches.conf",
);
// developer retains every developing resource, splunkbase retains none, and
// preview retains only what the manifest lists under previewRetained. The
// Searchbase Canvas authoring tool lives there so a preview can still be used
// to inspect the catalogue it is previewing.
const ALLOWED_PROFILES = new Set(["developer", "splunkbase", "preview"]);
const RESOURCE_CATEGORIES = [
  "views",
  "staticAssets",
  "configFiles",
  "confSettings",
  "searchbaseStanzas",
  "savedSearches",
];
const XML_OPTIONS = {
  ignoreAttributes: false,
  preserveOrder: true,
  commentPropName: "#comment",
  trimValues: false,
  processEntities: false,
};

function readManifest(manifestPath = MANIFEST_PATH) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(`Unable to read app build manifest: ${error.message}`);
  }

  if (
    manifest.schemaVersion !== 1 ||
    RESOURCE_CATEGORIES.some(
      (category) => !Array.isArray(manifest.developing?.[category]),
    )
  ) {
    throw new Error(
      "build-profile-manifest.json must declare schemaVersion 1 and developing resource arrays",
    );
  }
  if (
    RESOURCE_CATEGORIES.some(
      (category) => !Array.isArray(manifest.previewRetained?.[category]),
    )
  ) {
    throw new Error(
      "build-profile-manifest.json must declare previewRetained resource arrays",
    );
  }
  return manifest;
}

function resourceIdentity(resource) {
  return typeof resource === "string"
    ? resource
    : `${resource.file}\u0000${resource.stanza}\u0000${resource.key}`;
}

// A preview is a Splunkbase package with a documented set of carve-outs, so
// every retained resource must be one the Splunkbase profile would otherwise
// remove. Anything else means the two lists have drifted apart.
function validatePreviewRetention(manifest) {
  for (const category of RESOURCE_CATEGORIES) {
    const developing = new Set(
      manifest.developing[category].map(resourceIdentity),
    );
    const retained = manifest.previewRetained[category].map(resourceIdentity);
    const unknown = retained.filter((identity) => !developing.has(identity));
    const duplicates = retained.filter(
      (identity, index) => retained.indexOf(identity) !== index,
    );
    if (unknown.length > 0) {
      throw new Error(
        `Preview-retained ${category} must also be declared developing: ${unknown
          .map((identity) => identity.replace(/\u0000/g, " "))
          .join(", ")}`,
      );
    }
    if (duplicates.length > 0) {
      throw new Error(`Preview-retained ${category} has duplicates`);
    }
  }
}

function validateDevelopingStaticAssets(staticAssets) {
  const duplicates = staticAssets.filter(
    (assetPath, index) => staticAssets.indexOf(assetPath) !== index,
  );
  const invalid = staticAssets.filter((assetPath) => {
    if (typeof assetPath !== "string" || assetPath.trim().length === 0) {
      return true;
    }
    const normalized = path.posix.normalize(assetPath);
    return (
      path.posix.isAbsolute(assetPath) ||
      normalized !== assetPath ||
      normalized.startsWith("../") ||
      !normalized.startsWith("appserver/static/")
    );
  });

  if (invalid.length > 0) {
    throw new Error("Invalid developing static asset path in manifest");
  }
  if (duplicates.length > 0) {
    throw new Error(
      `Developing static asset manifest has duplicates: ${[
        ...new Set(duplicates),
      ].join(", ")}`,
    );
  }
}

function validateDevelopingConfigFiles(configFiles) {
  const duplicates = configFiles.filter(
    (filePath, index) => configFiles.indexOf(filePath) !== index,
  );
  const invalid = configFiles.filter((filePath) => {
    if (typeof filePath !== "string" || filePath.trim().length === 0) {
      return true;
    }
    const normalized = path.posix.normalize(filePath);
    return (
      path.posix.isAbsolute(filePath) ||
      normalized !== filePath ||
      normalized.startsWith("../") ||
      (!normalized.startsWith("default/") &&
        !normalized.startsWith("README/"))
    );
  });

  if (invalid.length > 0) {
    throw new Error("Invalid developing config file path in manifest");
  }
  if (duplicates.length > 0) {
    throw new Error(
      `Developing config file manifest has duplicates: ${[
        ...new Set(duplicates),
      ].join(", ")}`,
    );
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validateDevelopingConfSettings(
  confSettings,
  sourceResourcesDir = SOURCE_RESOURCES_DIR,
) {
  const invalid = confSettings.filter(
    (setting) =>
      !setting ||
      typeof setting !== "object" ||
      typeof setting.file !== "string" ||
      !/^default\/[^/]+\.conf$/.test(setting.file) ||
      typeof setting.stanza !== "string" ||
      setting.stanza.trim().length === 0 ||
      typeof setting.key !== "string" ||
      setting.key.trim().length === 0,
  );
  if (invalid.length > 0) {
    throw new Error("Invalid developing conf setting in manifest");
  }

  const identities = confSettings.map(
    ({ file, stanza, key }) => `${file}\u0000${stanza}\u0000${key}`,
  );
  const duplicates = identities.filter(
    (identity, index) => identities.indexOf(identity) !== index,
  );
  if (duplicates.length > 0) {
    throw new Error("Developing conf setting manifest has duplicates");
  }

  for (const { file, stanza, key } of confSettings) {
    const sourcePath = path.join(sourceResourcesDir, ...file.split("/"));
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Developing conf setting file is missing: ${sourcePath}`);
    }
    const parsed = parseConfStanzas(fs.readFileSync(sourcePath, "utf8"));
    const sourceStanza = parsed.stanzas.find((entry) => entry.id === stanza);
    const keyPattern = new RegExp(`^[ \\t]*${escapeRegExp(key)}[ \\t]*=`, "m");
    if (!sourceStanza || !keyPattern.test(sourceStanza.text)) {
      throw new Error(
        `Developing conf setting is missing from source: ${file} [${stanza}] ${key}`,
      );
    }
  }
}

function listSourceViewIds(sourceViewsDir = SOURCE_VIEWS_DIR) {
  return fs
    .readdirSync(sourceViewsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".xml"))
    .map((entry) => path.basename(entry.name, ".xml"))
    .sort();
}

function parseConfStanzas(source) {
  const headerPattern = /^\[([^\]\r\n]+)\][ \t]*(?:\r?\n|$)/gm;
  const matches = [...source.matchAll(headerPattern)];
  const stanzas = matches.map((match, index) => ({
    id: match[1],
    text: source.slice(
      match.index,
      index + 1 < matches.length ? matches[index + 1].index : source.length,
    ),
  }));
  return {
    preamble: matches.length > 0 ? source.slice(0, matches[0].index) : source,
    stanzas,
  };
}

function filterConfSettings(source, settings) {
  const settingsByStanza = new Map();
  for (const { stanza, key } of settings) {
    if (!settingsByStanza.has(stanza)) {
      settingsByStanza.set(stanza, []);
    }
    settingsByStanza.get(stanza).push(key);
  }

  const parsed = parseConfStanzas(source);
  const filteredStanzas = parsed.stanzas.map(({ id, text }) => {
    const keys = settingsByStanza.get(id) || [];
    return keys.reduce(
      (filtered, key) =>
        filtered.replace(
          new RegExp(
            `^[ \\t]*${escapeRegExp(key)}[ \\t]*=.*(?:\\r?\\n|$)`,
            "gm",
          ),
          "",
        ),
      text,
    );
  });
  return `${parsed.preamble}${filteredStanzas.join("")}`;
}

function listSourceSearchbaseStanzaIds(
  sourceSearchbasePath = SOURCE_SEARCHBASE_PATH,
) {
  return parseConfStanzas(fs.readFileSync(sourceSearchbasePath, "utf8"))
    .stanzas.map(({ id }) => id)
    .sort();
}

function listSourceSavedSearchIds(
  sourceSavedSearchesPath = SOURCE_SAVEDSEARCHES_PATH,
) {
  return parseConfStanzas(fs.readFileSync(sourceSavedSearchesPath, "utf8"))
    .stanzas.map(({ id }) => id)
    .sort();
}

function validateDevelopingResourceIds(developingIds, sourceIds, label) {
  const sourceSet = new Set(sourceIds);
  const duplicates = developingIds.filter(
    (id, index) => developingIds.indexOf(id) !== index,
  );
  const stale = developingIds.filter((id) => !sourceSet.has(id));
  const invalid = developingIds.filter(
    (id) => typeof id !== "string" || id.trim().length === 0,
  );

  if (invalid.length > 0) {
    throw new Error(`Invalid developing ${label} ID in manifest`);
  }

  if (duplicates.length > 0 || stale.length > 0) {
    const details = [];
    if (duplicates.length > 0) {
      details.push(`duplicates: ${[...new Set(duplicates)].join(", ")}`);
    }
    if (stale.length > 0) {
      details.push(`missing from source: ${stale.join(", ")}`);
    }
    throw new Error(
      `Developing ${label} manifest is out of sync (${details.join("; ")})`,
    );
  }
}

function validateManifest(
  manifest = readManifest(),
  sourceViewsDir = SOURCE_VIEWS_DIR,
  sourceSearchbasePath = SOURCE_SEARCHBASE_PATH,
  sourceSavedSearchesPath = SOURCE_SAVEDSEARCHES_PATH,
  sourceResourcesDir = SOURCE_RESOURCES_DIR,
) {
  validateDevelopingResourceIds(
    manifest.developing.views,
    listSourceViewIds(sourceViewsDir),
    "view",
  );
  validateDevelopingStaticAssets(manifest.developing.staticAssets);
  validateDevelopingConfigFiles(manifest.developing.configFiles);
  validateDevelopingConfSettings(
    manifest.developing.confSettings,
    sourceResourcesDir,
  );
  validateDevelopingResourceIds(
    manifest.developing.searchbaseStanzas,
    listSourceSearchbaseStanzaIds(sourceSearchbasePath),
    "Searchbase stanza",
  );
  validateDevelopingResourceIds(
    manifest.developing.savedSearches,
    listSourceSavedSearchIds(sourceSavedSearchesPath),
    "saved search",
  );

  validatePreviewRetention(manifest);

  // Bookmark targets and the five original pillar catalogs are in every profile.
  const requiredViews = new Set([
    "dashboard_manager", "command_center_inventory", "command_center_readiness",
    "command_center_workplace", "command_center_security",
    ...Object.keys(studioViewsByCenter),
    ...Object.values(studioViewsByCenter).flat(),
  ]);
  const excludedPillarViews = manifest.developing.views.filter((viewId) =>
    requiredViews.has(viewId),
  );
  if (excludedPillarViews.length > 0) {
    throw new Error(
      `Command Centers and their Studio views cannot be developing-only: ${excludedPillarViews.join(", ")}`,
    );
  }

  return manifest;
}

function hrefTargetsView(href, viewId) {
  if (typeof href !== "string") return false;
  if (href === viewId || href.startsWith(`${viewId}?`)) return true;

  const hashRoute = href.match(/#\/([^?&#/]+)/);
  return Boolean(hashRoute && hashRoute[1] === viewId);
}

function nodeTargetsExcludedView(node, excludedIds) {
  if (!node || typeof node !== "object") return false;
  const attributes = node[":@"] || {};

  if (Object.prototype.hasOwnProperty.call(node, "view")) {
    return excludedIds.has(attributes["@_name"]);
  }
  if (Object.prototype.hasOwnProperty.call(node, "a")) {
    for (const viewId of excludedIds) {
      if (hrefTargetsView(attributes["@_href"], viewId)) return true;
    }
  }
  return false;
}

function filterNavigationNodes(nodes, excludedIds) {
  return nodes.flatMap((node) => {
    if (nodeTargetsExcludedView(node, excludedIds)) return [];

    const filteredNode = { ...node };
    for (const [key, value] of Object.entries(filteredNode)) {
      if (Array.isArray(value) && key !== "#text") {
        filteredNode[key] = filterNavigationNodes(value, excludedIds);
      }
    }
    // Removing the last developer link must also remove its empty submenu.
    if (filteredNode.collection && !filteredNode.collection.some(
      (child) => child.a || child.view || child.collection,
    )) return [];
    return [filteredNode];
  });
}

function countNavigationReferences(nodes, viewId) {
  let count = 0;
  for (const node of nodes) {
    if (nodeTargetsExcludedView(node, new Set([viewId]))) count += 1;
    for (const [key, value] of Object.entries(node)) {
      if (Array.isArray(value) && key !== "#text") {
        count += countNavigationReferences(value, viewId);
      }
    }
  }
  return count;
}

function filterConfStanzas(source, excludedIds) {
  const { preamble, stanzas } = parseConfStanzas(source);
  return (
    preamble +
    stanzas
      .filter(({ id }) => !excludedIds.has(id))
      .map(({ text }) => text)
      .join("")
  );
}

// The originals remain build inputs and regression fixtures in source control.
// Transform the private package copy only. Never touch installed or local views.
function emitCenterBookmarks(directory, reviewNav) {
  if (fs.realpathSync(directory) === fs.realpathSync(SOURCE_VIEWS_DIR)) {
    throw new Error("Bookmark conversion requires a staged copy");
  }
  const groups = new Map();
  for (const file of fs.readdirSync(directory).filter(name => name.endsWith(".xml"))) {
    const view = path.basename(file, ".xml");
    const target = path.join(directory, file);
    const source = fs.readFileSync(target, "utf8");
    if (!/<dashboard\b[^>]*\bversion=["']2(?:\.0)?["']/.test(source)) continue;
    if (view === "studio_expandable_search_example") {
      fs.copyFileSync(path.join(directory, "expandable_search_example.xml"), target);
      continue;
    }
    if (!Object.hasOwn(destinations, view)) {
      throw new Error(`No Command Center destination for ${view}`);
    }
    const [center] = destinations[view].default;
    const shell = fs.readFileSync(path.join(directory, `command_center_${center}.xml`), "utf8");
    const label = source.match(/<label>[^<]+<\/label>/)?.[0];
    if (!label) throw new Error(`Missing bookmark label for ${view}`);
    // Keep production bookmarks intact. Only staged developer builds get
    // separate native Studio views for migration comparisons.
    if (reviewNav) {
      const id = "review_studio_" + view;
      const title = shell.match(/<label>([^<]+)<\/label>/)?.[1] || center;
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(`            <a href="${id}" target="_blank">${label.slice(7, -8)}</a>`);
      fs.writeFileSync(path.join(directory, id + ".xml"), source);
    }
    fs.writeFileSync(target, shell.replace(/<label>[^<]+<\/label>/, () => label)
      .replace('isDashboard="True"', 'isDashboard="False" isVisible="False"'));
  }
  if (reviewNav && groups.size) {
    const nav = fs.readFileSync(reviewNav, "utf8");
    const marker = '<collection label="Visual Labs">';
    if (!nav.includes(marker)) throw new Error("Missing developer navigation anchor");
    const links = Array.from(groups, ([title, entries]) =>
      [`            <collection label="${title}">`, ...entries, "            </collection>"].join("\n"));
    fs.writeFileSync(reviewNav, nav.replace(marker, () =>
      ['<collection label="Studio originals (temporary)">', ...links, '        </collection>', '        ' + marker].join("\n")));
  }
}

function applyBuildProfile(appRoot, profile, options = {}) {
  if (!ALLOWED_PROFILES.has(profile)) {
    throw new Error(
      `Unknown app profile "${profile}"; expected developer or splunkbase`,
    );
  }

  const manifest = validateManifest(
    options.manifest || readManifest(options.manifestPath),
    options.sourceViewsDir || SOURCE_VIEWS_DIR,
    options.sourceSearchbasePath || SOURCE_SEARCHBASE_PATH,
    options.sourceSavedSearchesPath || SOURCE_SAVEDSEARCHES_PATH,
    options.sourceResourcesDir || SOURCE_RESOURCES_DIR,
  );
  const appViewsDir = path.join(appRoot, "default", "data", "ui", "views");
  const appNavPath = path.join(
    appRoot,
    "default",
    "data",
    "ui",
    "nav",
    "default.xml",
  );
  const appSearchbasePath = path.join(appRoot, "default", "searchbase.conf");
  const appSavedSearchesPath = path.join(
    appRoot,
    "default",
    "savedsearches.conf",
  );
  const developingViewIds = [...manifest.developing.views].sort();
  const developingStaticAssets = [...manifest.developing.staticAssets].sort();
  const developingConfigFiles = [...manifest.developing.configFiles].sort();
  const developingConfSettings = [...manifest.developing.confSettings].sort(
    (left, right) =>
      `${left.file}\u0000${left.stanza}\u0000${left.key}`.localeCompare(
        `${right.file}\u0000${right.stanza}\u0000${right.key}`,
      ),
  );
  const developingSearchbaseStanzaIds = [
    ...manifest.developing.searchbaseStanzas,
  ].sort();
  const developingSavedSearchIds = [
    ...manifest.developing.savedSearches,
  ].sort();

  const retained =
    profile === "preview"
      ? new Set(
          RESOURCE_CATEGORIES.flatMap((category) =>
            manifest.previewRetained[category].map(resourceIdentity),
          ),
        )
      : new Set();
  const excluded = (resources) =>
    resources.filter((resource) => !retained.has(resourceIdentity(resource)));
  const excludedViewIds = excluded(developingViewIds);
  const excludedStaticAssets = excluded(developingStaticAssets);
  const excludedConfigFiles = excluded(developingConfigFiles);
  const excludedConfSettings = excluded(developingConfSettings);
  const excludedSearchbaseStanzaIds = excluded(developingSearchbaseStanzaIds);
  const excludedSavedSearchIds = excluded(developingSavedSearchIds);

  if (
    !fs.existsSync(appViewsDir) ||
    !fs.existsSync(appNavPath) ||
    !fs.existsSync(appSearchbasePath) ||
    !fs.existsSync(appSavedSearchesPath)
  ) {
    throw new Error(`Target is not a staged Splunk app: ${appRoot}`);
  }

  for (const viewId of developingViewIds) {
    const viewPath = path.join(appViewsDir, `${viewId}.xml`);
    if (!fs.existsSync(viewPath)) {
      throw new Error(`Staged app is missing manifest view: ${viewPath}`);
    }
  }

  emitCenterBookmarks(appViewsDir, profile === "developer" ? appNavPath : null);
  // Developer keeps all developing views and the source navigation.
  if (profile === "developer") {
    return {
      profile,
      developingViewIds,
      developingStaticAssets,
      developingConfigFiles,
      developingConfSettings,
      developingSearchbaseStanzaIds,
      developingSavedSearchIds,
      removedViewIds: [],
      removedStaticAssets: [],
      removedConfigFiles: [],
      removedConfSettings: [],
      removedSearchbaseStanzaIds: [],
      removedSavedSearchIds: [],
      removedNavReferences: 0,
    };
  }

  const navXml = fs.readFileSync(appNavPath, "utf8");
  const parser = new XMLParser(XML_OPTIONS);
  const parsedNav = parser.parse(navXml);
  let removedNavReferences = 0;
  for (const viewId of excludedViewIds) {
    removedNavReferences += countNavigationReferences(parsedNav, viewId);
  }

  const filteredNav = filterNavigationNodes(
    parsedNav,
    new Set(excludedViewIds),
  );
  const builder = new XMLBuilder({
    ...XML_OPTIONS,
    format: false,
    suppressEmptyNode: true,
  });
  fs.writeFileSync(appNavPath, `${builder.build(filteredNav).trimEnd()}\n`);

  for (const viewId of excludedViewIds) {
    fs.unlinkSync(path.join(appViewsDir, `${viewId}.xml`));
  }

  const removedStaticAssets = [];
  for (const assetPath of excludedStaticAssets) {
    const absoluteAssetPath = path.join(appRoot, ...assetPath.split("/"));
    if (!fs.existsSync(absoluteAssetPath)) {
      // Webpack emits extracted license notices only when it minifies a bundle
      // with qualifying comments. An excluded bundle may have no sidecar.
      if (assetPath.endsWith(".js.LICENSE.txt")) continue;
      throw new Error(`Staged app is missing manifest static asset: ${absoluteAssetPath}`);
    }
    fs.unlinkSync(absoluteAssetPath);
    removedStaticAssets.push(assetPath);
  }

  for (const configPath of excludedConfigFiles) {
    const absoluteConfigPath = path.join(appRoot, ...configPath.split("/"));
    if (!fs.existsSync(absoluteConfigPath)) {
      throw new Error(
        `Staged app is missing manifest config file: ${absoluteConfigPath}`,
      );
    }
    fs.unlinkSync(absoluteConfigPath);
  }

  const settingsByFile = new Map();
  for (const setting of excludedConfSettings) {
    if (!settingsByFile.has(setting.file)) {
      settingsByFile.set(setting.file, []);
    }
    settingsByFile.get(setting.file).push(setting);
  }
  for (const [file, settings] of settingsByFile) {
    const absoluteConfPath = path.join(appRoot, ...file.split("/"));
    if (!fs.existsSync(absoluteConfPath)) {
      throw new Error(
        `Staged app is missing manifest conf file: ${absoluteConfPath}`,
      );
    }
    const source = fs.readFileSync(absoluteConfPath, "utf8");
    fs.writeFileSync(absoluteConfPath, filterConfSettings(source, settings));
  }

  const searchbaseSource = fs.readFileSync(appSearchbasePath, "utf8");
  fs.writeFileSync(
    appSearchbasePath,
    filterConfStanzas(searchbaseSource, new Set(excludedSearchbaseStanzaIds)),
  );

  const savedSearchesSource = fs.readFileSync(appSavedSearchesPath, "utf8");
  fs.writeFileSync(
    appSavedSearchesPath,
    filterConfStanzas(savedSearchesSource, new Set(excludedSavedSearchIds)),
  );

  return {
    profile,
    developingViewIds,
    developingStaticAssets,
    developingConfigFiles,
    developingConfSettings,
    developingSearchbaseStanzaIds,
    developingSavedSearchIds,
    removedViewIds: excludedViewIds,
    removedStaticAssets,
    removedConfigFiles: excludedConfigFiles,
    removedConfSettings: excludedConfSettings,
    removedSearchbaseStanzaIds: excludedSearchbaseStanzaIds,
    removedSavedSearchIds: excludedSavedSearchIds,
    removedNavReferences,
  };
}

function main() {
  const appRoot = process.argv[2];
  const profile = process.argv[3] || "splunkbase";
  if (!appRoot) {
    console.error(
      "Usage: node bin/apply_build_profile.js <staged-app-root> [splunkbase|developer|preview]",
    );
    process.exit(2);
  }

  try {
    const result = applyBuildProfile(path.resolve(appRoot), profile);
    if (profile === "developer") {
      console.log(
        `[build-profile] developer: included ${result.developingViewIds.length} ` +
          `developing view(s), ${result.developingStaticAssets.length} static ` +
          `asset(s), ${result.developingConfigFiles.length} config file(s), ` +
          `${result.developingConfSettings.length} config setting(s), ` +
          `${result.developingSearchbaseStanzaIds.length} ` +
          `developing Searchbase stanza(s), and ` +
          `${result.developingSavedSearchIds.length} developing saved search(es)`,
      );
    } else {
      console.log(
        `[build-profile] ${profile}: excluded ${result.removedViewIds.length} ` +
          `developing view(s), ${result.removedNavReferences} navigation ` +
          `reference(s), ${result.removedStaticAssets.length} static asset(s), ` +
          `${result.removedConfigFiles.length} config file(s), ` +
          `${result.removedConfSettings.length} config setting(s), ` +
          `${result.removedSearchbaseStanzaIds.length} ` +
          `developing Searchbase stanza(s), and ` +
          `${result.removedSavedSearchIds.length} developing saved search(es)`,
      );
      if (profile === "preview") {
        console.log(
          "[build-profile] preview: retained the Searchbase Canvas authoring surface",
        );
      }
    }
  } catch (error) {
    console.error(`[build-profile] ERROR: ${error.message}`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = {
  applyBuildProfile,
  countNavigationReferences,
  filterConfStanzas,
  filterNavigationNodes,
  hrefTargetsView,
  listSourceSearchbaseStanzaIds,
  listSourceSavedSearchIds,
  listSourceViewIds,
  parseConfStanzas,
  filterConfSettings,
  readManifest,
  validateManifest,
  validateDevelopingConfigFiles,
  validateDevelopingConfSettings,
  validateDevelopingStaticAssets,
  validateDevelopingResourceIds,
};
