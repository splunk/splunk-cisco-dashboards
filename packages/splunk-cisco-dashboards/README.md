# @splunk/splunk-cisco-dashboards

Explore Cisco network and security data in Insights Workspaces and Command Centers.
Use Dashboard Manager to create and share your own dashboards.

## Release notes

### 1.1.20 (unreleased)

- Setup can now configure seven Cisco DC Networking index macros and the Cisco Enterprise Networking IOS XE telemetry metrics macro. Review the proposed indexes before saving.
- Expand **About this view** for metric definitions, data sources and troubleshooting in workplace, security, readiness and inventory views. Select the information icon on a scored metric to check its thresholds. Security and building metrics with time-series data show trends on their cards.
- In Searchbase Canvas (Preview), use **Simultaneous searches** beside the page size to choose how many searches can run at once (1–10, default 10). The setting applies to this browser for your account. Lowering the limit lets running jobs finish. Splunk search quotas still apply.
- All Command Centers now share the same metric cards, chart controls, investigation layout and **About this view** guide. Available views and linked searches depend on the panel.
- In Ask AI (Preview), review and run supported read-only SPL drafts directly in the conversation. Expand the result table or review a numeric summary before sharing it with the model for follow-up questions.
- Select a command center chart to inspect its results and linked searches. Choose **View table** for the original rows. Ranked charts preview up to eight categories. A dotted bridge marks a missing interval. Longer gaps have a break.
- In Insights Workspace, select a chart for investigation options. Use the tile menu to configure or hide a tile.
- Insights Workspace and command centers use Searchbase thresholds for matching metrics. ISE and remote access VPN failure rates require at least 20 attempts for a severity rating. Review the configured bands against your service targets.
- Dashboard Manager avoids repeated page scans while charts draw and improves how editor labels identify their controls.
- Fixed 18 searches that returned no data or an unusable chart when matching data was available. They cover ServiceNow, Meraki, SD-WAN, ISE, Umbrella, ThousandEyes, Catalyst, DC Networking, VMware and Attack Analyzer. ThousandEyes SaaS comparisons now group results by source agent. Meraki port rankings count each alert once.
- Network inventory and fault searches keep readings from the same observation together, including when the latest poll omits a value.
- DC Networking history charts use the latest reading per entity in each 15-minute interval. Unknown readings stay unknown. Intersight port rankings now show measured CRC errors before ports without a reported count.
- Diagnostic Deep Dive now shows consistent search links in Insights Workspace and command centers. More charts include linked searches to investigate the underlying activity.
- Meraki wireless trends now distinguish disconnects from reported failures. The SSID failure ranking shows the highest counts first.
- Fixed missing measurement units in Insights Workspace and command centers, including the percentage on the ISE authentication failure rate and its severity thresholds.
- In Insights Workspace and command centers, select a chart to see **Panel results**. Choose **Diagnose** to open the first linked search, then switch searches under **Investigation**. Use **View results** on tables. Hover over the info icon for a summary and select it for more guidance when available.
- In Diagnostic Deep Dive, expand **View SPL** to read the search one command at a time. Choose **Original** to see the exact query or **Expand** for more room. **Copy SPL** always copies the original query.
- Command center key metrics count up when data arrives and transition from the previous value when readings change. Turn on Reduce Motion in your system settings to show final values immediately.
- Command center titles now identify the metric more precisely. In **Panel results**, look under **About This Search** and select the full name under **Source in Searchbase** to open the search in a new tab. This link appears only for Searchbase searches.
- Administrators can choose **Hide from library** on shared dashboards. Select **Show hidden** and **Restore to library** to bring one back. Hiding affects the Dashboard Manager list only. Direct links and permissions stay unchanged.
- **Open in Search** follows chained panels back to the base search and includes each processing step. The action is unavailable if the chain is broken.
- Dashboard Manager shows edit and delete actions according to your Splunk permissions. A saved edit link opens in view mode if you only have read access.
- Dashboard Manager rechecks ownership, sharing and write access before saving. If access changes, reload the library before editing again. Panels warn about incomplete searches and use saved Searchbase time bounds when dashboard time tokens are unresolved. Missing bounds default to the last 24 hours.
- Open Insights Workspace and the nine command centers from Splunk’s **Dashboards** list. Use **Dashboard Manager** to open and edit dashboards created there. Save older dashboards in Dashboard Manager to remove them from the standard list.
- **Ask AI setup** lists available model connections, checks role capabilities and verifies sample SPL before you enable a provider. You can skip AI and continue to use Find searches.
- **Ask AI (Preview)** suggests questions for visible tiles and follow-ups. Review and run historical comparisons, anomaly checks and forecasts for ACI faults, ISE authentication failures and WAN packet loss.
- In **Add search**, choose **Advanced filters > Entire catalogue** and select **Show table searches** to find new Cisco networking searches such as **SD-WAN - BGP Peer State by Edge** and **Nexus Dashboard - Switch Advisories and Live Protect**. Each search requires its corresponding data feed.
- ACI searches distinguish fault codes on the same object. SD-WAN session counts retain edges with no reported local site. ThousandEyes latency displays and path quality scores now convert seconds to milliseconds.
- Open **More examples** in a new Ask AI chat to try a question about a network or a selected tile. Select **?** in the workspace toolbar, Ask AI header or either editor header to open a quick guide.
- In **Ask AI (Preview)**, select **Add clues** to keep source names, fields and sample SPL available across follow-ups in the same chat.
- Choose **Add search > Advanced filters > User-created** to find custom searches saved in this app, including searches saved from **Ask AI (Preview)**. Filter by **Me** or **Other users** to narrow the list.
- Explore each of the five secure networking pillars in a **Command Center**. Choose **Diagnose** to investigate a related search or **View results** to inspect the panel results. Both use the selected time range.
- Compare Catalyst session hours and traffic in **Client usage**. Review device connectivity in **Fleet health**, security data coverage and enforcement in **Investigations**, and ThousandEyes results in **Service health**.
- Explore room occupancy by hour, visitor locations, campus movement and device roles in charts. Choose **View results** and then **View table** for the underlying rows.
- Review Microsoft 365 audit events in **Workplace Intelligence** when your default search indexes include `o365:management:activity`.
- Find Catalyst Operations and IT Health in **Secure Infrastructure > Campus & Wireless** and ThousandEyes in **Agentic Ops > Digital Experience**. Open **More** for Security Operations, Workplace Intelligence, NetOps Readiness and Asset Inventory.
- Command Centers replace the supplied Dashboard Studio dashboards. Existing dashboard bookmarks open the corresponding Command Center. Your own dashboards and shared copies remain in **Dashboard Manager**.
- **Ask AI (Preview)** can suggest sourcetypes when you investigate a specific index, for example `Show all logs index=payments status=denied`. With Splunk MCP Server 2.2 and the `mcp_tool_execute` capability, up to 20 names from the selected time range can go to the configured model. Suggestions may include overlapping time buckets and do not restrict the search. Standard discovery continues if MCP is unavailable.
- In **Ask AI (Preview)**, select **Expand** to review a numbered draft, its explanation and its sources. Compare revisions, edit SPL and review the search details before saving to Searchbase. Select **Collapse** to continue in the compact chat.
- In Insights Workspace, **Ask AI** and **Find searches** open beside the dashboard. Keep using the dashboard while the panel is open. Drag the left edge to resize it. The right-side map adjusts to the available space and moves below the tiles in narrow layouts. If you pan or zoom, resizing the panel keeps your chosen view. On smaller screens the panel can overlap part of the dashboard.
- With Standalone AI and local Ollama GPT-OSS, switch between approved local models in the message box and choose **Low**, **Medium**, or **High** for your next question without losing chat history. AI Toolkit shows the configured level and lets you switch when multiple presets are approved. Switching connections starts a new chat after confirmation.
- **Ask AI (Preview)** can suggest where to look based on the names of visible tiles and sections. A workspace summary cannot verify current values or how recently data arrived. Select a cited tile to find it on the dashboard and ask about its SPL. Select the Ask AI icon in a tile header to start there.
- The app follows your Splunk theme by default. Select **Light** or **Dark** in the Insights Workspace toolbar to switch to the other theme. Switching back to your Splunk theme clears the override.
- Reduced intermittent shading on **One Cisco Glass** cards when hovering over workspace section titles and charts.
- Restored the translucent background on **One Cisco Glass** Signal Rail cards when the Splunk navigation bar is opaque. The cards stay solid if you prefer reduced transparency or higher contrast.
- In Insights Workspace, open **Dashboard actions → KPI glow** to enable the glow separately for Signal Rail glass cards and section KPI tiles. Both start off. Your choices are saved for your account and workspace in this browser.
- Ask AI setup is optional. Select **Set up Ask AI** during readiness checks or after setup to review your saved connections and access status. You can keep the current settings, test a new connection, or select **Set up Ask AI** from the workspace later. Administrators can review saved connections and access requirements. Select the model name in chat to change the model or reasoning level to switch between approved AI Toolkit presets.
- Improved text and input contrast in Ask AI setup when switching between light and dark mode.
- Ask AI (Preview) can check shared saved searches, dashboards and populated field names for investigations. Expand **Sources and checks** to review the evidence. A supported calendar day in your request takes precedence over the workspace time picker for that draft.
- Follow-ups for the same day can reuse recent source checks. Ask AI drafts handle the latest state per object, rankings within groups and follow-up limits more consistently.
- New drafts use the **Custom** category, **Search** sub-category and **Ask AI** tag unless they cite a Searchbase source. Review these settings under **Classification** before saving.
- Ask AI separates output fields, calculation steps and time-bucket details for supported charts. Inline SPL uses syntax highlighting. Search details now distinguish numbered actions and execution steps from search metadata. If the model cannot explain a supported split timechart, Ask AI can show a labeled summary from the selected SPL.
- Ask AI explains time buckets and series columns for simple `timechart` searches with a `by` field. When you request `stats` or `timechart` in a draft, Ask AI omits conflicting aggregations from Searchbase examples.
- **Ask AI (Preview)** keeps your existing Splunk AI Toolkit connection. Administrators can also connect directly to local Ollama or an approved OpenAI-compatible service without installing an AI app. Tile explanations distinguish automatic time buckets from fixed intervals.
- Select a visible workspace tile to explain its SPL directly. You can stop a request and keep editing your question. Ask AI checks supported drafts for syntax and can request one correction. If the correction changes the initial search filters, you keep the original draft.
- Ask AI now explains questions such as “What does this SPL return?” using the supplied SPL, the preceding draft, or the Searchbase search it just recommended. You can include a time range in the follow-up question.

### 1.1.10

Dashboard Manager now preserves added and renamed tabs when you save a dashboard on Splunk Enterprise 9.4 or later.

### 1.1.0

- **Find searches and Ask AI (Preview):** Describe what you want to monitor to find existing Searchbase searches. Review the top five matches first and select **Show more results** to see the next five. Expand **Search details** for available explanations and solutions, or **View SPL** for color-coded SPL. Use **Open in Search** to run a match or **Open in Searchbase** to view its saved entry. If Searchbase is unavailable, use the Splunkbase listing for installation instructions. In a workspace, choose a section to enable **Add for me** and, if you manage the workspace, **Add for everyone**. Hover over or focus either button for details. When an administrator enables an AI Toolkit model connection, authorized users can also draft and explain SPL. Review the draft SPL, then select **Open in Search** to run it with the workspace time range. For a single-aggregation `timechart` split by a field, the results have one column per returned series. The column names depend on the data.
- **Save a draft to Searchbase:** Users with write access can select **Add to Searchbase**, review the prefilled draft, save it and reopen their records at **Basic Information**. Syntax validation does not verify that a draft measures the requested metric.
- **Workspace drilldowns:** Open a tile’s drilldown to view full-height results. Switch between named views when there are related searches, or open **Search guidance** for the active view. Returning to results restores your table sort and scroll position.
- **Workspace resets:** Reset your personal workspace to its published defaults, or restore a built-in workspace’s published settings and shared tile defaults as an administrator. Redundant Searchbase tile overrides are removed so future packaged defaults can take effect.
- **Ask AI explanations:** For a search with a single supported `stats` aggregation, Ask AI describes the event filters, grouping and result fields directly from the SPL. When you edit the draft, review its updated description before saving to Searchbase.
- **Workspace feedback:** If a shared workspace change or reset fails, the workspace shows a dismissible error with the reason. Fixed a startup error that could prevent a workspace from opening when Splunk loaded its page scripts twice.

### 1.0.90
- **New dashboards:** DC Networking Operations, Catalyst Operations (Preview), and Security Operations Overview (Preview).
- **Better workspaces:** Cleaner Signal Rails, maps, charts, and layouts, with shared visualization defaults.
- **More reliable metrics:** Corrected client-health totals, filters, and missing-data handling.
- **Improved investigations:** More accurate DNS, VPN, firewall, SGT, syslog, and transfer-data results and drill-downs.
- **Easier configuration:** Smoother dashboard creation and improved Infoblox index discovery.
- **Better usability:** Readable User Guide formatting, clearer chart labels, and improved keyboard and theme support. The Workspace header shows the build loaded in the browser so you can verify an update after refreshing.

See the in-app **User Guide** for earlier releases, upgrade actions, and configuration instructions.

## Runtime prerequisites

- Cisco Enterprise Networking Add-on for Splunk 3.2.44 or later. This version
  is required for the current and retained sourcetype coverage used by the
  packaged searches and accelerated data-model constraints.

When choosing a data source, use CIM when it preserves the required semantics,
use Cisco app or add-on models for vendor-specific fields, and retain raw searches
when the available data models cannot represent the search accurately. Review
data-model readiness in **Setup > Tune CIM models**.

The Insights Workspace uses the shared components in
`common/components/workspace/`, including KPI tiles, workspace dialogs,
signal rails, and the customer topology map. Search metadata remains
centralized in `default/searchbase.conf`.

## Branding (workspace title + logo)

Workspace titles and subtitles are defined in
`default/insights_workspaces.conf` and can be updated through Workspace
Manager. A user can also use the header branding editor to override the title,
subtitle, or logo for that workspace in their browser profile.

The Overview ships with a neutral inline network mark as its default logo.
Uploaded logo overrides are stored in the browser as data URIs. The legacy
`customer_name` macro remains packaged only for compatibility with external or
custom dashboards that still reference it; the Insights Workspace no longer
dispatches a search to read that macro.

Each React view is mounted from a Simple XML shell through a RequireJS
bootstrap in `appserver/static/`. That directory also contains the shared app
shell styles and the static assets referenced by Dashboard Manager, Setup, and
the React pages. The packaged views include Command Centers and compatibility routes for existing bookmarks. `dashboard.css` is the only
convention-loaded exception in the static inventory; Splunk Web loads it
automatically for Simple XML dashboards.

One mount helper is in active use:

* `common/render-raw.tsx` (`mountPageRaw`) — bare mount, no theme
  provider. Used by Overview so Tailwind owns 100% of the styling.

A `common/render.jsx` (`mountPage`) variant that wraps the page in
`SplunkThemeProvider` (Prisma family) is retained for any future React
view that wants Splunk's default theming.

Tailwind is scoped to `#scan-root` (via `important: '#scan-root'` and
disabled Preflight) so the utilities and resets never bleed into the
surrounding Splunk Web chrome.

## Layout

```
packages/splunk-cisco-dashboards/
├── package.json
├── webpack.config.js
├── .babelrc.js                   # @splunk/babel-preset + @babel/preset-typescript
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
├── .eslintrc.js
├── stylelint.config.js
├── bin/
│   ├── build.js                  # webpack/stage orchestration; pack delegates safely
│   └── package_app.sh            # canonical Splunk release archive builder
└── src/
    └── main/
        ├── webapp/
        │   ├── common/
        │   │   ├── components/
        │   │   │   ├── workspace/ # Workspace tiles, dialogs, signal rail, and topology map
        │   │   │   └── */         # Other shared SUI and topology components
        │   │   ├── hooks/        # Shared search, export, and workspace hooks
        │   │   ├── lib/          # cn() and other utilities
        │   │   ├── services/     # splunkSearchService (SPL allow-list + mock)
        │   │   ├── styles/       # tailwind.css (scoped)
        │   │   ├── types.ts
        │   │   ├── render.jsx    # @splunk/themes mount helper
        │   │   └── render-raw.tsx# bare mount helper (Tailwind dashboards)
        │   └── pages/
        │       ├── executive_insights/
        │       ├── health_monitoring/
        │       ├── topology_canvas_v1/
        │       ├── network_diagram/
        │       ├── searchbase_canvas/
        │       ├── m365_activity_monitoring/
        │       ├── macro_index_tuning/
        │       ├── secure_operations_glass/
        │       ├── user_guide/
        │       └── dashboardbuilder/
        └── resources/
            └── splunk/
                ├── default/
                │   ├── app.conf
                │   └── data/ui/{nav,views}/
                ├── appserver/static/      # shell styles, loaders, and referenced assets
                └── metadata/default.meta
```

## Development

```bash
yarn install                 # from the workspace root
yarn workspace @splunk/splunk-cisco-dashboards start
# or simply, from the workspace root:
yarn start                   # webpack --watch
```

The webpack build emits to `stage/`, mirroring the deployed Splunk app
structure (`appserver/`, `default/`, `metadata/`). A production build
gives you a directory you can symlink into `$SPLUNK_HOME/etc/apps/` or
package as a tarball. The development stage contains both released and
developing app resources; release filtering happens only in temporary package
staging.

## Production build & packaging

```bash
cd ../..
./build.sh                    # Splunkbase: minified, released resources only
./build.sh --developer        # local: released + developing resources
./build.sh --developer --minify # slower, minified developer package
```

The SplunkBase profile always minifies JavaScript and rejects source-map files
or directives. Normal developer builds and `yarn start` keep fast, unminified
production-React bundles.

For a release, edit only the repository-root `VERSION` file. Source `app.conf`
and `app.manifest` keep `0.0.0`/`0` placeholders and are never bumped by the
operator. Packaging reserves a shared GitHub Actions build before compilation
and stamps it into generated output. History and archives are safety floors.
The canonical workflow requires activation on GitHub’s default branch; see the
[root build-number documentation](../../README.md#installation). The
installation target does not influence package allocation. The committed ledger at
[`../../releases/splunkbase-9257.json`](../../releases/splunkbase-9257.json) is
publication history and a build floor, not a manual `current` allocation.
Successful packages are named
`splunk-cisco-dashboards-<version>-<build>.tar.gz` (plus `-developer` for an
explicit developer profile, or `-preview` for a Splunkbase preview). That
tarball is the only emitted package file; packaging validates it internally, and
the root build wrapper verifies its filename identity, gzip integrity, and
release-eligible provenance before use.
A successful `./build.sh --install --splunkbase --auth user:password` run
installs the exact upload-ready tarball it creates. Splunkbase builds require a
clean committed worktree. Uncommitted `./build.sh --install` runs select the
developer profile automatically so local iteration does not require a commit.
`./build.sh --splunkbase-preview` keeps the released-resources-only filter on an
uncommitted worktree and writes a `-preview` tarball marked
`release_eligible: false`, which the release and install gates always reject.
Resources listed under `previewRetained` in `config/build-profile-manifest.json`
survive that filter; it currently carves out the Searchbase Canvas authoring
surface. Entries there must also be declared developing, so the carve-out can
only ever shrink what a preview removes, never add something that always ships.

Resource inclusion is controlled by `config/build-profile-manifest.json`.
The complete workflow and local install command are documented in
[`../../docs/BUILD_PROFILES.md`](../../docs/BUILD_PROFILES.md).

## Mounting model

Each Simple XML view contains:

```xml
<dashboard version="1.1" hideEdit="true" hideExport="true" hideTitle="true"
           script="executive_insights_bootstrap.js">
    <label>Executive Briefing</label>
    <row>
        <panel>
            <html>
                <div id="scan-root"></div>
            </html>
        </panel>
    </row>
</dashboard>
```

`executive_insights_bootstrap.js` waits for the first-run setup gate and then
loads the shared profile-driven React experience:

```js
script.src = '/static/app/splunk-cisco-dashboards/pages/executive_insights.js';
```

That bundle mounts into `#scan-root` and selects either the Executive Briefing
or Secure Networking profile from the current Splunk view name.

## Splunk runtime detection

`common/services/splunkSearchService.js` is the single entry point for
SPL execution.

* In Splunk Web (detected by presence of `window.$C` or a Splunkd CSRF
  cookie) it lazily imports `@splunk/splunk-utils/SearchJob` and runs
  real searches.
* Outside Splunk it falls back to deterministic fixtures so pages still
  render.

You can force one mode or the other with `window.__SPLUNK_RUNTIME__`.

### Security notes

* The shared search service rejects empty, oversized, and control-character
  SPL before it reaches the runtime. App-owned configuration supplies the
  queries; Open in Search values have a separate static-choice and time-range
  guard.
* The Security page time-window selector is allow-listed with an
  enumerated list and re-validated before the search params are formed.
* No Splunk credentials are held by the client — Splunk Web manages auth
  via HttpOnly cookies. The app uses `localStorage` only for user-scoped
  workspace and branding preferences; it does not write Splunk credentials or
  session tokens there.

## License

Copyright 2026 Splunk Inc.

Licensed under the [Apache License, Version 2.0](../../LICENSE). See
[NOTICE](../../NOTICE) for attribution information.
