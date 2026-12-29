const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const page = read("src/main/webapp/pages/user_guide/index.tsx");
const markdown = read("src/main/webapp/pages/user_guide/userGuide.md");
const parser = read("src/main/webapp/pages/user_guide/markdownGuide.ts");
const webpack = read("webpack.config.js");
const css = read("src/main/webapp/pages/user_guide/user-guide.css");
const parserScope = { exports: {} };
vm.runInNewContext(ts.transpileModule(parser, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, parserScope);
const parseGuide = parserScope.exports.parseGuideMarkdown;

test("uses Markdown as the customer-guide source of truth", () => {
  assert.match(page, /import guideMarkdown from "\.\/userGuide\.md"/);
  assert.match(page, /parseGuideMarkdown\(guideMarkdown\)/);
  assert.match(page, /dangerouslySetInnerHTML=\{\{ __html: PARSED_GUIDE\.html \}\}/);
  assert.match(webpack, /test: \/\\\.md\$\/,[\s\S]*?type: 'asset\/source'/);
  assert.match(parser, /escapeHtml[\s\S]*?releasePanel/);
  assert.doesNotMatch(page, /Initial Alpha release|Where workspace settings are saved/);
});

test("documents complete workspace creation, publishing, and persistence", () => {
  assert.match(markdown, /Create a workspace[\s\S]*?Edit workspaces[\s\S]*?New[\s\S]*?Start from a template[\s\S]*?Save workspace/);
  assert.match(markdown, /Publish workspace layout[\s\S]*?Configure Signal Rail/);
  assert.match(markdown, /Where workspace settings are saved[\s\S]*?local\/insights_workspaces\.conf[\s\S]*?local\/customer_topology\.conf[\s\S]*?insights_workspace_preferences\.conf[\s\S]*?browser local storage[\s\S]*?first-party cookie fallback/);
});

test("documents workspace permissions separately from data access", () => {
  assert.match(markdown, /ssne_manage_insights_workspaces[\s\S]*?admin[\s\S]*?sc_admin[\s\S]*?user[\s\S]*?power[\s\S]*?admin_all_objects/);
  assert.match(markdown, /Workspace permission does not grant access to indexed data[\s\S]*?search[\s\S]*?index permissions[\s\S]*?knowledge object permissions/);
});

test("keeps accessible release history in Markdown", () => {
  assert.match(parser, /<details class="scd-guide-release-panel"[\s\S]*?<summary class="scd-guide-release-summary">/);
  assert.match(parser, /scd-guide-release-indicator[\s\S]*?aria-hidden="true"/);
  assert.match(parser, /data-release-action="expand"[\s\S]*?data-release-action="collapse"/);
  assert.match(page, /handleReleaseControl[\s\S]*?querySelectorAll<HTMLDetailsElement>/);
  assert.match(page, /openedForPrint[\s\S]*?panel\.setAttribute\("open", ""\)/);
  assert.match(css, /\.scd-guide-release-summary:focus-visible[\s\S]*?outline:/);
  for (const version of [
    "1.0.35",
    "1.0.44",
    "1.0.45",
    "1.0.46",
    "1.0.49",
    "1.0.50",
    "1.0.51",
    "1.0.52",
  ]) {
    assert.match(markdown, new RegExp(`Version ${version.replaceAll(".", "\\.")}`));
  }
  assert.match(markdown, /Initial Alpha release[\s\S]*?Alpha release considerations/);
  assert.match(markdown, /Beta release[\s\S]*?Beta considerations/i);
  assert.match(markdown, /Version 1\.0\.49[\s\S]*?Secure Data Center Operations[\s\S]*?Upgrade notes/);
  assert.match(markdown, /Version 1\.0\.50[\s\S]*?Property operations and inventory[\s\S]*?customer-neutral/);
  assert.match(markdown, /Version 1\.0\.51[\s\S]*?Add for everyone[\s\S]*?No data migration or Splunk restart is required/);
  assert.match(markdown, /Version 1\.0\.52[\s\S]*?10,000-row limit[\s\S]*?Asset Inventory - Build Lookup/);
});

test("documents the full setup, dashboard, and workspace operating model", () => {
  assert.match(markdown, /Setup has five stages[\s\S]*?Verify readiness[\s\S]*?Apps and add-ons[\s\S]*?Configure data[\s\S]*?Optimize searches[\s\S]*?Review & apply[\s\S]*?Ready to explore[\s\S]*?Set up Ask AI/);
  const centers = markdown.split("### Command Centers")[1]?.split("\n### ")[0];
  assert.ok(centers, "Document the pillar navigation");
  const { readCommandCenters } = require("../src/main/webapp/pages/command_center/definitions.cjs");
  for (const center of Object.values(JSON.parse(readCommandCenters()).centers)) {
    const labels = center.tabs.map(tab => tab.label).join(", ");
    assert.ok(centers.includes(`| ${center.title} | ${labels} |`), center.title);
  }
  assert.match(centers, /Diagnose[\s\S]*?Investigation[\s\S]*?Panel results[\s\S]*?View results[\s\S]*?Dashboard Manager/);
  assert.match(markdown, /Duplicate, edit, and delete a workspace[\s\S]*?Configure the Signal Rail[\s\S]*?Reset behavior/);
  assert.match(markdown, /User-scoped browser local storage[\s\S]*?Memory only/);
});

test("does not link customers to the intentionally excluded Searchbase Canvas", () => {
  assert.doesNotMatch(markdown, /searchbase_canvas/);
});

test("promotes release history while keeping contents and document order aligned", () => {
  const groups = page.match(/const GUIDE_GROUPS = \[([\s\S]*?)\n\];/)[1];
  const ids = [...groups.matchAll(/\{ id: "([^"]+)", label: "[^"]+" \}/g)].map((m) => m[1]);
  const parsedIds = Array.from(parseGuide(markdown).sections, (s) => s.id);
  assert.deepEqual(ids, parsedIds, 'Contents must include every guide section in document order');
  assert.equal(ids.indexOf('release-notes'), 1);
  assert.match(groups, /What’s New \/ Release Notes/);
});

test("renders every recorded release with stable links and only the newest expanded", () => {
  const html = parseGuide(markdown).html;
  const panels = [...html.matchAll(/<details class="scd-guide-release-panel" id="([^"]+)" data-release-label="([^"]+)"( open)?>/g)];
  const versions = ['1.1.20', '1.1.10', '1.1.0', '1.0.90', '1.0.80', '1.0.70', '1.0.60', '1.0.55', '1.0.54', '1.0.53', '1.0.52', '1.0.51', '1.0.50', '1.0.49', '1.0.46', '1.0.45', '1.0.44', '1.0.35'];
  assert.deepEqual(panels.map((m) => m[2]), versions.map((v) => `Version ${v}`));
  assert.equal(panels.filter((m) => m[3]).length, 1);
  assert.ok(panels[0][3]);
  for (const version of versions) {
    const id = `release-${version.replaceAll('.', '-')}`;
    assert.ok(panels.some((p) => p[1] === id));
    assert.ok(html.includes(`href="#${id}"`));
  }
  assert.equal((html.match(/aria-label="Release versions"/g) || []).length, 1);
  assert.equal((html.match(/data-release-action="expand"/g) || []).length, 1);
  const releaseTitles = new Map([...markdown.matchAll(/^::: release (.*?) \| .*?Version (\d+\.\d+\.\d+)$/gm)].map((m) => [m[2], m[1]]));
  assert.equal(releaseTitles.get('1.0.35'), 'Initial Alpha release');
  for (const version of versions.slice(versions.indexOf('1.0.60'), -1)) {
    assert.equal(releaseTitles.get(version), 'Beta release', `${version} was beta`);
  }
  assert.equal(releaseTitles.get('1.0.70'), 'Release Notes');
  assert.equal(releaseTitles.get('1.0.80'), 'Release Notes');
  let releaseDepth = 0;
  for (const tag of html.matchAll(/<\/?details(?:\s[^>]*)?>/g)) {
    releaseDepth += tag[0].startsWith('</') ? -1 : 1;
    assert.ok(releaseDepth >= 0 && releaseDepth <= 1, 'Every release must expand independently');
  }
  assert.equal(releaseDepth, 0);
});

test("release anchors remain unique and escape metadata without counting code examples", () => {
  const source = '## Notes {#release-notes}\n\n```text\n::: release Example | Version 9.9.9\n```\n\n::: release <Title> | Version 1.2.3\nSafe <script> text\n:::\n\n::: release Other | Version 1.2.3\nOld notes\n:::\n';
  const html = parseGuide(source).html;
  assert.equal((html.match(/<details class="scd-guide-release-panel"/g) || []).length, 2);
  assert.match(html, /id="release-1-2-3"/);
  assert.match(html, /id="release-1-2-3-2"/);
  assert.doesNotMatch(html, /<script>|<title>|id="release-9-9-9"/i);
  assert.match(page, /id === "whats-new" \? "release-notes" : id/);
  assert.match(page, /hashchange[\s\S]*?followFragment/);
  assert.match(page, /revealGuideTarget\(match\)/);
  assert.match(page, /revealGuideTarget\(target\)/);
});


test("customer release notes exclude repository and delivery processes", () => {
  const notes = read('README.md').split('## Release notes')[1].split('## Runtime prerequisites')[0];
  const history = markdown.split('## What’s New / Release Notes')[1].split('## Prerequisites')[0];
  const internal = /build\.sh|GitHub|\brepositor(?:y|ies)\b|\bworktree\b|git commits?|commit hash|commit workflow|\bwebpack\b|\bCI\/CD\b|release_eligible|build-profile-manifest|repository-root VERSION|VERSION file|version.stamping|build.(?:allocation|floor)|build.number allocation|release.history floor|yarn test|npm advisories|Node\.js|@types\/react|React Router|Dependabot|ESLint|source.map directives|package provenance/i;
  assert.doesNotMatch(notes, internal, 'package release notes describe customer behavior only');
  assert.doesNotMatch(history, internal, 'all historical in-app release notes describe customer behavior only');
  const version = fs.readFileSync(path.resolve(root, '../../VERSION'), 'utf8').trim();
  assert.match(markdown, new RegExp(`^version: ${version.replaceAll('.', '\\.')}$`, 'm'));
  const releases = [...history.matchAll(/^::: release .*?Version (\d+\.\d+\.\d+)$/gm)];
  assert.equal(releases[0][1], version, 'latest customer release notes match the app version');
  assert.match(history, /Catalyst Operations \(Preview\)[\s\S]*?Security Operations Overview \(Preview\)/);
});

test("both quick guides have working links and cover the path from a draft to a workspace", () => {
  const { html } = parseGuide(markdown);
  for (const id of ["workspace-quick-start", "ask-ai-quick-start"]) {
    assert.ok(html.includes('href="#' + id + '"'));
    const guide = html.split('data-guide-section="' + id + '"')[1].split("</section>")[0];
    for (const [, target] of guide.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(html.includes('id="' + target + '"'), target);
    }
    if (id === "workspace-quick-start") {
      assert.match(guide, /Add for me.*Add for everyone/s);
      assert.match(guide, /Edit workspaces.*Edit section titles.*Add section.*Publish workspace layout/s);
    } else {
      assert.match(guide, /More examples.*Add clues.*Open in Search.*Save to Searchbase.*User-created.*Created by/s);
    }
  }
});
