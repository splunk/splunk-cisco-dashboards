---
exportTitle: Splunk Secure Networking Essentials User Guide
contentOwner: splunk-cisco-dashboards
version: 1.1.20
lastUpdated: December 2026
---
<!-- Single source of truth for the in-product User Guide and release history. -->

## What this app provides {#overview}

Splunk Secure Networking Essentials provides Cisco-focused dashboards, configurable executive workspaces, and investigation tools in Splunk Enterprise. The app visualizes data that supporting Cisco apps, add-ons, and other integrations have already indexed. It does not collect Cisco data directly.

Use the app to:

- **Ask AI (Preview)** can suggest sourcetypes when you investigate a specific index, for example `Show all logs index=payments status=denied`. With Splunk MCP Server 2.2 and the `mcp_tool_execute` capability, up to 20 names from the selected time range can go to the configured model. Suggestions may include overlapping time buckets and do not restrict the search. Standard discovery continues if MCP is unavailable.
- Review executive health, risk, experience, and operational signals in Insights Workspaces.
- Use Command Centers to investigate a secure networking pillar or an operational issue. Create and share your own dashboards in Dashboard Manager.
- Open a panel's exact search and active time range in Splunk Search.
- Tune index macros so packaged searches work with the indexes in your environment.
- Review Common Information Model (CIM) and Cisco data-model readiness before relying on accelerated searches.

[Home and workspaces quick guide](#workspace-quick-start) · [Ask AI quick guide](#ask-ai-quick-start)

### Common tasks

| I need to | Go to |
| --- | --- |
| Complete initial configuration | **More > Administration > Setup** |
| Map Cisco data to the correct indexes | **Setup > Configure data** |
| Tune optional CIM index allow lists | **Setup > Tune CIM models** |
| Create or duplicate an executive workspace | **Home > workspace switcher > Edit workspaces** |
| Add a KPI tile | Open a workspace section and select **Add search** |
| Save a layout for every viewer | Select **Publish workspace layout** |
| Configure, hide, or show the shared KPI strip | Select the **Configure Signal Rail** sliders icon in the top toolbar, before **Refresh rate**, then toggle **Rail Enabled/Hidden**. The toolbar icon remains available when the rail is hidden. |
| Investigate a dashboard card | Select **About this metric**, **Investigate drivers**, or **Open in Search** |

## What’s New / Release Notes {#release-notes}

Browse the current release and recorded historical versions below. The newest release opens by default. Choose a version link or expand a release to read its changes; use **Expand all** to review the full history. Version **1.0.35** was an **alpha** release; the recorded versions **1.0.44 through 1.0.60** were **beta** releases.

::: release Unreleased | Version 1.1.20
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

:::

::: release Release Notes | December 2026 - Version 1.1.10

Dashboard Manager now preserves added and renamed tabs when you save a dashboard on Splunk Enterprise 9.4 or later.

:::

::: release Release Notes | December 2026 - Version 1.1.0

- **Find searches and Ask AI (Preview):** Find existing Searchbase searches and add them to a workspace section. When an administrator enables an AI Toolkit model connection, authorized users can also explain, draft, and refine SPL from the same button. Open **Setup > Set up Ask AI (optional)** to test and enable a connection.
- **Review Ask AI drafts in Search:** Review the draft SPL, then select **Open in Search** to run it with the workspace time range. For a single-aggregation `timechart` split by a field, the results have one column per returned series. The column names depend on the data.
- **Workspace drilldowns:** Open a tile’s drilldown to view full-height results. Switch between named views when there are related searches, or open **Search guidance** for the active view. Returning to results restores your table sort and scroll position.
- **Searchbase links:** Opening a saved search from the app starts at **Basic Information**.
- **Workspace resets:** Reset personal workspace settings independently of the published workspace. On supported Splunk versions, a workspace factory reset restores packaged layouts and Signal Rail settings even when a packaged stanza has no local override. Adding a tile already on a later page brings it onto the first page.
- **Ask AI explanations:** For a search with a single supported `stats` aggregation, Ask AI describes the event filters, grouping and result fields directly from the SPL. When you edit the draft, review its updated description before saving to Searchbase.
- **Workspace feedback:** If a shared workspace change or reset fails, the workspace shows a dismissible error with the reason. Fixed a startup error that could prevent a workspace from opening when Splunk loaded its page scripts twice.

:::

::: release Release Notes | November 2026 - Version 1.0.90

- **New dashboards:** DC Networking Operations, Catalyst Operations (Preview), and Security Operations Overview (Preview).
- **Better workspaces:** Cleaner Signal Rails, maps, charts, and layouts, with shared visualization defaults.
- **More reliable metrics:** Corrected client-health totals, filters, and missing-data handling.
- **Improved investigations:** More accurate DNS, VPN, firewall, SGT, syslog, and transfer-data results and drill-downs.
- **Easier configuration:** Smoother dashboard creation and improved Infoblox index discovery.
- **Better usability:** Readable User Guide formatting, clearer chart labels, and improved keyboard and theme support.

For upgrade actions and configuration details, see **Install and upgrade** and **Insights Workspaces**.

:::

::: release Release Notes | October 2026 - Version 1.0.80

- Fixed intermittent Insights Workspace startup and shared-header errors. Workspace URLs, Setup, theme choices and update notifications remain available, and content fits beside the navigation.

- Corrected the intrusion investigation to include the standard CIM `allowed` action alongside legacy alert/detected labels. Renamed its display label to **Intrusion Non-Blocking Action Evidence**, preserving the stanza ID, drill-down links and output columns. Blocked, unknown and conflicting actions remain excluded; the result describes the reporting IDS action rather than end-to-end enforcement or exploit success.
- Corrected the vendor-neutral and Infoblox TXT/NULL DNS investigations to prefer CIM `record_type` when `query_type` contains an opcode such as Query, while preserving older query-type mappings and the existing output columns. Added field-readiness guidance for DNS response measurements, intrusion tags, missing vendor feeds and unmet investigation conditions. Missing measurements remain unknown; no thresholds or collection settings were changed.

### User guide

- Promoted **What’s New / Release Notes** near the start of the guide, with direct links to recorded historical versions, accessible expandable notes, and working search and deep links into older releases.
- Corrected the historical release classifications: **1.0.35** is alpha, and every recorded version from **1.0.44 through 1.0.60** is beta. Each version expands independently, including the previously nested 1.0.51 and 1.0.50 notes.

### Insights Workspaces

- Changed DC Networking to chart-first overviews with 27 chart searches and 18 table investigations. Sections start with three charts and support up to nine searches. Trends deduplicate observations within 15-minute buckets; missing data is not filled with zero.
- Added appropriate default workspace icons for every workspace and the workspace switcher. Upload a replacement in **Edit branding**; **Clear (use default)** restores the workspace's SUI icon without discarding its title or subtitle.

- Added the **DC Networking** workspace and **DC Networking Operations** Dashboard Manager companion, backed by forty-five visible library searches. Review five-product lab coverage, exact inventory matches, reported connections, product details and measurement gaps with a shared time picker and the configured DC index mapping.

- Fixed the **Advanced time range** button being clipped and covered by the Dashboard Manager toolbar on Network Service Investigations. Custom ranges and span selection remain accessible beside the quick time shortcuts.
- Added **Network Service Investigations** under Secure Infrastructure with six vendor-neutral evidence tables and related vendor, IPv6 and interface investigations. Added catalogue drilldowns to existing Zero Trust, firewall and WAN dashboards plus on-demand SAN/fabric, certificate and telemetry tabs. Preserved existing overview searches and index routing, retained time context, and documented source requirements and missing-data limits.
- Made **Match workspace** the factory default for map height. Saved personal height preferences remain unchanged, and factory reset restores the new default.
- Restored `r` (refresh) and `t` (cycle time range) when the surrounding Splunk dashboard panel has focus after clicking the workspace background. Typing in Cisco Cloud Control assistants and other text editors remains protected from workspace shortcuts.
- Fixed ISE policy-family activity showing zero when policy snapshots contain repeated multivalue identifiers or counters. Equal values are normalized before grouping and hit-counter calculations; conflicting values and invalid counters are excluded instead of creating misleading activity.
- Replaced SGACL Enforcement Activity Trend in the default Secure Networking workspace with SGT Assignment Coverage and its site/device drilldown. The new searches measure event-weighted SGT coverage for successful ISE authentications, retain missing and conflicting tag context, and distinguish empty windows from zero coverage. The workspace keeps nine tiles per section; saved layout overrides and other workspaces are preserved.
- Added twelve catalogue searches covering ingestion delay and feed quality, observed certificate expiry and rotation candidates, MDS/SAN observation trends and recurrence, and Hyperfabric port-rate trends, directionality and measurement coverage. Missing measurements remain distinct from zero; workspace layouts and collection settings are unchanged.
- Added twelve more optional catalogue investigations for firewall NAT/resource-limit evidence and observed rule activity, Duo/CIM authentication candidates, IOS/Catalyst Center change-impact associations, and cross-vendor IPv6 and decision-field visibility. Documented thresholds, source requirements, unknown observations and the limits of traffic-only capacity/rule conclusions; existing workspace layouts remain unchanged.
- Added eighty optional networking investigations: twenty vendor-neutral CIM/IF-MIB searches and six each for Palo Alto, Fortinet, Juniper/Aruba, Arista, Check Point, F5, Zscaler, Infoblox, CrowdStrike and Microsoft Defender. Added explicit source/field contracts, current/legacy field variants, bounded results, duplicate/conflict handling, counter-reset safeguards and endpoint process-context checks. Documented feed prerequisites and interpretation limits without changing collection, schedules, routing or workspace layouts.
- Fixed CrowdStrike address fallback so invalid or wrong-family aliases no longer hide valid IPv4/IPv6 connection, blocked-network or listener addresses. Preserved valid unspecified listener binds and explicit missing-address guidance.
- Hardened thirteen multivendor searches to reject fractional or out-of-range ports, HTTP codes, byte counts and counters before alias selection. Invalid reset/uptime context now remains explicitly unverified, while fractional timing measurements remain valid. Corrected the Aruba authentication source reference.

:::

::: release Release Notes | October 2026 - Version 1.0.70

- Removed the Beta label from the app name and navigation labels.
- **Search quota assessment:** Searchbase now includes Search Quota Impact by Cloud Label, separating disk, user, role, and instance limits, normalizing MB measurements, and preserving missing telemetry. Select the desired assessment period in the time picker; labels use the latest 15 minutes of introspection data.

### Insights Workspaces

- Fixed workspace shortcuts intercepting text entered in the Cisco Cloud Control assistant and other embedded editors. Typing keeps its letters, and workspace shortcuts remain available from the workspace and unfocused page background.
- Added a shared page-level pause and bounded retries when Splunk rejects searches because concurrent-search slots are exhausted. Affected tiles distinguish **search slots busy** from empty results after retries are exhausted; other dispatch and job failures now report **search failed**. Server quotas and permissions remain under administrator control.

### Setup

- Restored **Refresh status** and the last-checked time in the current **Configure data** step, so acceleration can be checked again without leaving setup or saving the draft plan. The check confirms that acceleration is enabled; summary building may still be in progress.

### Dashboard Manager

- Aligned the default and **24h** shortcut on the 18 Secure Networking dashboards with the advanced time picker's **Last 24 hours** preset (`-24h@h` through `now`). Custom ranges remain unchanged.
- Chart-library debug messages are quiet during normal use. To troubleshoot, add `canvasDebug=1` to the page URL query, before any `#` fragment, and enable the browser console's debug/verbose level. Remove the parameter to disable diagnostics. Warnings and errors remain visible. Diagnostic output can contain chart data; review it before sharing logs.
- Dashboard Manager hides unavailable KPI comparisons when fewer than two valid numeric trend samples exist, including inherited default trends on null or timestamp-only results. Headline values remain unchanged, and unavailable headline colors use the theme default. Constant line and area series receive finite axis bounds; time-based charts omit rows without a valid time coordinate from rendering. Tables and searches keep their original records, and charts add no synthetic samples.
- Extended finite-axis handling to inherited chart series and empty numeric domains, covering affected NetOps Readiness, Data Center runtime, and Spaces capacity views.

- Fixed focus after leaving a fullscreen visualization opened with the keyboard or mouse: focus returns to that panel's native **Fullscreen** button, keeping keyboard navigation in context even when the toolbar was hidden.
- Fixed native Studio conversion for older and Searchbase-backed dashboards: copied searches keep their SPL and time range and native time pickers no longer leave unresolved span parameters. Convert remains available for partially converted copies. The dialog explains that Manager-only investigation controls are removed and that required macros, lookups, commands, and data must still exist.
- Matched the native Dashboard Studio panel toolbar order: **Open in Search**, **Inspect**, **Fullscreen**, **Refresh**, **Add to AI Canvas**, and **Export**. Inspect opens the running search job. On eligible Cisco Cloud Control integrations, AI Canvas supports native and Searchbase-backed panels, carries their resolved search and time range with a bounded result preview, and offers new or existing canvases. Canvas availability and access remain controlled by Splunk and Cisco Cloud Control.

### Upgrade and integration notes

- After upgrading, confirm the installed version/build and test with a representative restricted user, including typing in the actual embedded assistant. Local verification does not establish integrated-cloud behavior.
- Added shared-demo capacity and sign-in troubleshooting guidance. Workspace retries do not increase per-user, role, or stack limits; administrators must size and test expected simultaneous usage.
- For integrated Splunk Cloud deployments, verify AI Canvas access, sharing permissions and exported data with the roles that use them. Cloud Control identity and navigation errors are not resolved by these changes.
:::

::: release Beta release | October 2026 - Version 1.0.60
### Setup

- Added a clear **Refresh status** action and last-checked time for data-model acceleration. Clarified that Splunk can still be building summaries after acceleration is enabled.

### Dashboard Manager

- Added **Sharing** to dashboard cards and the library table so users can see **Private**, **App**, or **All apps** at a glance. Labels refresh after a permission change.
- Added **Permissions** to dashboard cards and table rows. Owners with the required Splunk permissions can promote a private dashboard to **Shared in App** or make it private again without leaving Dashboard Manager. The dialog checks current permissions and preserves ownership and existing edit access.
- Defaulted new dashboards to **Private**, matching standard Splunk creation and avoiding an automatic app-sharing request for users without sharing permission.
- Kept both visibility choices visible, encouraged app sharing for dashboards ready for colleagues, and explained how to share a private dashboard later. Reset the creation dialog to **Private** each time it is reopened.
:::

::: release Beta release | September 2026 - Version 1.0.55
### Zscaler Zero Trust Access

- Added eight Zscaler searches for data coverage, private application access, policy and connection reasons, unreachable applications, connection-status trends, ZIA enforcement outcomes, blocked web activity, and named web threats.
- Distinguished repeated ZPA log records from distinct connection IDs and kept normal connection closures separate from explicit reachability failures.
- Used the configurable security index scope and documented the required Zscaler add-on fields and interpretation limits.
- Fixed Setup discovery to find Zscaler feeds outside existing index scopes and propose their indexes for `index_security`; administrators review and save the routing change.
- Added recommended placement in existing ZTA dashboards to each Zscaler search description, including guidance for complementary ZPA panels on the remote-access dashboard.
- Added Zscaler investigations to relevant cards across all six ZTA dashboards, preserving the six-card layouts and existing investigation choices. Labeled the Zscaler views as separate source detail.

### Insights Workspaces

- Restored the update badge beside the installed version when Splunk reports a newer app release.

### Dashboard Manager

- Added a **Shared** library tab to find dashboards shared in the app, including dashboards created by other users.
- Kept new shared dashboards associated with their creator so they also appear under **Yours**. Editing dashboard metadata preserves existing sharing permissions.
- Opened the linked Searchbase search from the dashboard data-source editor and improved dark-mode text and trend contrast.
- Set Searchbase app filters to this app by default while keeping other apps available to select.
:::

::: release Beta release | September 2026 - Version 1.0.54
### Release overview

- Reduced the app package and JavaScript download sizes.
- Added troubleshooting guidance for app update notifications.

This maintenance release includes the Dashboard Manager reliability and visualization-spacing improvements introduced in version 1.0.53.
:::

::: release Beta release | September 2026 - Version 1.0.53
### Dashboard Manager

- Prevented new dashboards from overwriting existing dashboard IDs or creating private copies that conflict when shared. Creation errors now remain visible in the dialog, duplicate submissions are blocked, and a saved dashboard can still be opened if sharing fails.
- Kept Dashboard Manager error notifications in front of open dialogs and previews until dismissed, with one notification host shared across the library and editor.
- Corrected Network Graph option types to eliminate repeated schema-validation warnings when opening Dashboard Manager and its editor, while preserving validation of graph settings.
- Preserved spacing between Dashboard Manager visualizations by sizing chart content to the space remaining beneath wrapped titles and descriptions.

### Map usability

- Prevented transparent site-marker padding from intercepting nearby link clicks, widened link selection targets, and added keyboard activation with visible focus for map links.

### Search performance

- Replaced raw FTD feed-freshness, WSA volume, SD-WAN audit volume, and total SSE event scans with indexed-metadata `tstats` searches.
- Added model-backed aggregation for ThousandEyes page completion and path-quality detail, plus Catalyst interface spike, drop, and asymmetry candidates. These searches require their companion models and honor the shared summary-coverage setting.
- Deferred display enrichment until after the existing result limits for SSE event detail and FTD anomalous sessions, preserving selection and thresholds.
:::

::: release Beta release | September 2026 - Version 1.0.52
### Release overview

Version 1.0.52 preserves complete large-fleet asset inventories, keeps first-run CIM discovery independent of saved allowlists, and keeps TA-owned Cisco routing definitions outside user-driven tuning.

- Made Insights and Dashboard Manager drill-downs use the workspace's navy, cyan, and purple atmosphere instead of a flat black panel, with a consistent dimmed backdrop instead of an ambiguous transparency slider.

- Moved the Site Roles, View, and Map credits controls into a dedicated rail below the topology viewport, so compact maps keep every site visible and the full map surface remains draggable.

### Workspace usability

- Kept tile information popovers concise on hover and focus, while clicking the same information control reveals the parent tile's complete Searchbase description, explanation, operator action, references, and execution plan.
- Kept the separate tile detail control dedicated to associated drill-down searches and each drill-down search's own metadata.
- Added responsive sizing, safe wrapping for long identifiers, viewport-bounded scrolling, pointer persistence, and Escape dismissal to tile information popovers.
- Prioritized Searchbase-bound topology link searches immediately after the Signal Rail, so live link status and ThousandEyes metrics populate without waiting behind ordinary dashboard sections.

### Asset inventory

- Removed the implicit 10,000-row limit from the **Asset Inventory - Build Lookup** saved search so fleets larger than Splunk's default `sort` limit are written completely to `asset_inventory.csv`.
- Removed the same implicit limit from the **Full Inventory** dashboard table so every row in the generated lookup remains available for display and filtering.
- Added regression coverage for both inventory paths.

### Guided Setup

- Fixed first-run CIM discovery so tagged events are found before a CIM index
  allowlist has been saved, including Umbrella DNS events in `cisco_umbrella`.
- Kept TA-owned Cisco DC Networking routing macros and the Cisco Enterprise
  Networking sourcetype allow-list outside the Setup tuning and save path so
  their static definitions remain managed by the owning TA.
- Grouped the final Settings to be saved review by target app so multiple
  macros and settings remain easy to scan without repeating the app name on
  every row.

### Searchbase catalogue

- Moved the executive **Threat sources** tile from a raw firewall-event scan to the accelerated CIM **Blocked Traffic** dataset. The tile keeps its selected-window distinct-source headline and source scope while avoiding the high-volume distributed-peer failures seen with the previous raw pipeline.
- Restored the missing Searchbase binding for the **Active TE alerts** workspace tile so its Major/Critical alert total, trend, and baseline dispatch with the rest of the IT Health section.
- Corrected Catalyst wireless protocol and SSID traffic charts so punctuation-bearing series names such as `802.11ax` are handled as fields instead of causing a templatized-search parse failure.
- Corrected the Cisco Spaces **Client health by site** chart so duplicate multivalue Catalyst health and site fields are scalarized before numeric filtering and site normalization, restoring the named per-site series instead of an anonymous aggregate.
- Corrected Catalyst client-health handling across IT Critical Systems and Cisco Spaces Network Impact: `-1` and zero-client records are treated as unavailable, single-value tiles show the latest valid score with its reported age, and trend/correlation charts exclude unavailable samples.
- Aligned the Security Resilience **Details & KPI Reference** narrative with the full dashboard section so its guidance remains on one line without an unnecessary scrollbar.
- Corrected dotted-field quoting in Cisco Spaces device counts, Meraki VPN peer status, and Catalyst client-experience aggregations so Dashboard Studio and Searchbase searches resolve their nested fields instead of returning empty metrics.
- Corrected first-time topology saves so a workspace without an existing map stanza uses the create endpoint directly instead of producing an expected 404 before retrying.
- Hardened topology editing against stale-tab overwrites and damaged shared configuration, blocked editing until the canonical map has loaded, preserved intentionally empty maps, and added confirmations for draft discard and factory reset.
- Added 31 searches: Zeek SSH authentication pressure, wired NAC vendor-MAC review, eight SD-WAN security analyses, firewall NAT activity, Meraki blocked destinations, and 19 Cyber Vision asset, event, and syslog views.

### Upgrade notes

- After upgrading, run **Asset Inventory - Build Lookup** once or wait for its next scheduled execution to replace any previously truncated lookup.
- No data migration or Splunk restart is required.
:::

::: release Beta release | September 2026 - Version 1.0.51
### Release overview

Version 1.0.51 fixes shared Searchbase additions in Insights Workspaces.

### Workspace behavior

- Fixed **Add for everyone** so shared Searchbase additions remain in the workspace after a page reload and are available to every viewer.
- Retained validation and de-duplication for both persisted CSV values and in-memory search-reference arrays.

### Upgrade notes

- No data migration or Splunk restart is required.
- Shared searches added with an earlier affected version must be added again after upgrading because the empty saved references cannot be reconstructed.
:::

::: release Beta release | September 2026 - Version 1.0.50
### Release overview

Version 1.0.50 simplifies topology link telemetry configuration, strengthens topology-save reliability, and adds reusable property-operations searches.

### Workspace and dashboard behavior

- Replaced the simultaneous Searchbase and ThousandEyes A2A link controls with one explicit **Telemetry source** choice.
- Kept the telemetry-source options visibly circular and consistently sized at every editor width.
- Show only the active setup path: select a reusable Searchbase search, or select an observed ThousandEyes A2A test directly and optionally narrow it by source and target agent.
- Prioritize the A2A inventory immediately after the signal rail so the direct test list is ready without waiting for every dashboard section to load.
- Removed internal A2A confidence percentages from author-facing choices and clarified the inventory and selection guidance.
- Fixed false stale-edit conflicts when saving topology Searchbase bindings and retained the saved selection after reopening or reloading a workspace.

### Property operations and inventory

- Added reusable AKIPS searches for device availability, inventory location, interface saturation, and interface-error hotspots.
- Added Catalyst Center property views for active issues and client experience, including health, RSSI, onboarding time, and poor-client counts.
- Added Cisco IQ lifecycle-risk views and enriched the unified device inventory with AKIPS location, lifecycle findings, and explainable critical or non-critical classification.
- Kept the searches customer-neutral: no customer index, property, or workspace name is hard-coded, and missing locations remain visible as **Unmapped**.

### Accessibility

- Grouped the telemetry choice as a labeled radio control and connected the ThousandEyes selectors to concise instructions.
:::

::: release Beta release | September 2026 - Version 1.0.49
### Release overview

Version 1.0.49 expands secure-networking coverage, repairs workspace and setup reliability, and improves accessibility, theme consistency and shared configuration security.

### Highlights

- **Secure Data Center Operations:** added a focused dashboard for ACI fabric health, critical faults, capacity, interface anomalies, policy enforcement, Secure Firewall IPS, Isovalent runtime security, and change intelligence.
- Added **About this metric** and **Investigate drivers** actions to every Secure Data Center Operations story card.
- Standardized the secure-networking Dashboard Studio experience around compact story cards, shared searches, on-demand investigations, and adaptive time ranges.
- Dashboard Manager now makes Edit visible immediately after same-tab edit-route changes. Searchbase pickers start with compact rows and let users reveal full metadata on demand.
- Added and refined built-in Insights Workspaces for secure networking, zero trust, network resilience, security operations, executive briefing, and the Agentic Security Operations Center.
- Fixed custom workspace creation and duplication, including shared layouts, section choices, and Signal Rail membership.
- Added readable light and dark appearance across workspace editors, map controls, drawers, fields, notifications, and Setup.
- Kept the installed app version and build visible in the workspace header and moved required Leaflet and basemap attribution into **Map credits**.

### Setup and data readiness

- Changed CIM discovery to one bounded search per data model, with two searches in flight, visible progress, cancellation, and preservation of completed results.
- Added an explicit **Skip CIM tuning** path when no CIM model is selected.
- Added Cisco Security and Cisco Intersight data-model discovery and readiness coverage while retaining raw searches where vendor model fields cannot preserve the required meaning.
- Applied CIM-first search selection where compatible and retained Cisco app or add-on models for vendor-specific fields.
- Updated operational timecharts to follow the selected range automatically while preserving fixed spans for forecasts, cadence analysis, and interval-dependent calculations.
- Added self-contained native statistical baselines for IOS-XR CPU and interface-error anomaly searches.

### Workspace and dashboard behavior

- Added shared workspace management through the `ssne_manage_insights_workspaces` capability for `admin`, `sc_admin`, and deliberately delegated custom roles.
- Kept built-in `user` and `power` roles read-only for shared workspace, topology, and background configuration while preserving personal preferences.
- Added **Add for me** and **Add for everyone** tile visibility choices.
- Add search now opens and resets with only this app selected. Entire catalogue remains available for searches from other installed apps.
- Added configurable Signal Rails, search concurrency, map placement, map height, tile density, typography, section focus, and shared publishing.
- Removed unavailable Agentic SOC section-header actions.
- Open in Search accepts only dashboard-defined safe filter values.
- Custom Insights workspaces can now be created through the bounded persistence endpoint, and template choices retain circular radio controls.
- Topology Searchbase bindings now save without false stale-edit conflicts and remain selected after reopening or reloading a workspace.
- Insights workspace editors, drawers, map controls, Signal Rail controls, topology actions, and Setup retain readable Splunk UI colors in both appearances.

### Accessibility and security

- Topology palette items and key manager/KPI dialogs now support complete keyboard operation. Workspace layers also restore focus when they close.
- Improved non-color selection cues, focus indicators, control labels, and responsive light and dark contrast.
- Removed public geocoding of customer site text; site placement uses an offline city list or explicit coordinates.
- Shared workspace and bounded Dashboard Builder background management support narrow capability delegation.
- Addressed security vulnerabilities in the map visualization and HTML-sanitization components.
- Restored accessible release disclosures, Expand all and Collapse all controls, navigation, search, and complete PDF export.

### Upgrade notes

1. Preserve customer-managed `local` configuration through the upgrade process.
2. Open Setup and review supporting packages, routing macros, optional CIM allow lists, and acceleration readiness.
3. Test representative dashboards and shared workspaces with the roles that use them.
4. Confirm the installed version and build in the app header before reporting a problem.
:::

::: release Beta release | August 2026 - Version 1.0.46
### Published package record

- Introduced the Agentic Security Operations Center workspace and accelerated network-data-model searches for its conference catalogue.
- Added the narrow `ssne_manage_insights_workspaces` capability for shared workspace and topology management.
- Strengthened shared image safeguards, Dashboard Manager editing, and workspace accessibility.

The public package listing is the authoritative record of the exact archive published for this version.
:::

::: release Beta release | Version 1.0.45
This beta release of Splunk App for Secure Networking provides Cisco-focused dashboards, configurable workspaces, and investigation tools in Splunk Enterprise.

### Highlights

- Organizes secure networking content around Zero Trust Access, Secure Infrastructure, Scalable Network Segmentation, Hybrid Mesh Firewalling, and Agentic Ops.
- Includes 16 Cisco-themed Dashboard Studio views for executive insights, network and security operations, infrastructure health, workplace intelligence, and investigations.
- Provides configurable Insights Workspaces with KPI tiles, layouts, signal rails, connectivity maps, themes, and audience-specific views.
- Includes Dashboard Manager tools for creating, editing, cloning, exporting, and presenting dashboards.
- Adds interactive topology tools, drilldowns, Open in Search actions, and a searchable catalogue of shared searches.

### Setup and data readiness

- Guides users through supporting-app validation, Cisco source-type discovery, index-macro configuration, and data-model acceleration checks.
- Supports macro configuration for Cisco networking, security, observability, infrastructure, and workplace integrations.
- Includes an in-app User Guide for setup, dependencies, performance readiness, and troubleshooting.

### Beta considerations

- This release is available only to approved beta participants.
- The app visualizes data already indexed in Splunk Enterprise; it does not collect Cisco data.
- Dashboard results depend on the integrations, source types, fields, data models, index mappings, permissions, and time ranges available in each environment.
- Features, content, and compatibility can change before general availability.
:::

::: release Beta release | Version 1.0.44
This is a beta release of Splunk App for Secure Networking. It provides Cisco-focused executive, network operations, security operations, infrastructure, and building-intelligence experiences within Splunk.

### Highlights

- Introduces Secure Networking experiences organized around Zero Trust Access, Secure Infrastructure, Scalable Network Segmentation, Hybrid Mesh Firewalling, and Agentic Ops.
- Includes 16 Cisco-themed Dashboard Studio views containing executive KPIs, operational trends, security findings, topology context, and investigation workflows.
- Provides executive briefing, IT health, security, Asset Inventory, NetOps Readiness, Cisco Spaces, workplace, and building-intelligence views.
- Adds configurable Insights Workspaces with selectable KPI tiles, layouts, signal rails, site-connectivity maps, presentation themes, and audience-specific views.
- Includes Dashboard Manager tools for viewing, editing, cloning, exporting, and presenting supported dashboards.
- Provides interactive customer-site topology and network-diagram tools.
- Adds drilldowns and **Open in Search** actions for investigating dashboard results directly in Splunk Search.
- Includes a searchable catalogue of shared search definitions for dashboard, workspace, and investigation workflows.

### Data configuration and readiness

- Adds guided setup for validating supporting apps, discovering Cisco source types, and configuring index macros.
- Provides Macro Index Tuning for mapping dashboard searches to indexes used by the local Splunk environment.
- Supports separate discovery and configuration of Splunk Common Information Model index macros.
- Reports required and recommended data-model acceleration readiness, with links to the applicable Splunk management pages.
- Supports companion macro configuration for Cisco Enterprise Networking, Cisco Security Cloud, Cisco ThousandEyes, Cisco Meraki, Cisco Intersight, and Cisco Spaces integrations.
- Includes an in-app User Guide covering setup, data dependencies, macro tuning, workspaces, site connectivity, performance readiness, and troubleshooting.

### Security and operational content

- Includes authentication, policy-enforcement, user-activity, remote-access VPN, segmentation, infrastructure-health, firewall, and threat-detection dashboards.
- Provides Palo Alto policy-outcome and Cisco ISE Security Group Tag correlation content where the required data is available.
- Includes Cisco SD-WAN controller threat hunts for suspicious access, software downgrade, certificate failures, path traversal, privilege escalation, persistence, and multi-stage activity.
- Provides Cisco Catalyst Center, Secure Firewall, ISE, Meraki, ThousandEyes, Spaces, Duo, Cyber Vision, UCS, Intersight, SD-WAN, data-center networking, Secure Access, and XDR content where supported telemetry is present.

### Beta considerations

- This release is available only to approved beta participants.
- Splunk App for Secure Networking visualizes data already ingested into Splunk; it does not collect Cisco data directly.
- Dashboard availability and results depend on supporting apps, source types, fields, data models, index mappings, permissions, and time ranges.
- Not every supporting integration is required for every dashboard.
- Some features require accelerated data models or optional supporting apps.
- Beta functionality, content, and compatibility may change before a generally available release.
:::

::: release Initial Alpha release | Version 1.0.35
This is the first Alpha release of Splunk App for Secure Networking. It provides Cisco-focused executive, network operations, security operations, infrastructure, and building-intelligence experiences within Splunk.

### Highlights

- Introduces Secure Networking experiences organized around Zero Trust Access, Secure Infrastructure, Scalable Network Segmentation, Hybrid Mesh Firewalling, and Agentic Ops.
- Includes 16 Cisco-themed Dashboard Studio views containing executive KPIs, operational trends, security findings, topology context, and investigation workflows.
- Provides executive briefing, IT health, security, Asset Inventory, NetOps Readiness, Cisco Spaces, workplace, and building-intelligence views.
- Adds configurable Insights Workspaces with selectable KPI tiles, layouts, signal rails, site-connectivity maps, presentation themes, and audience-specific views.
- Includes Dashboard Manager tools for viewing, editing, cloning, exporting, and presenting supported dashboards.
- Provides interactive customer-site topology and network-diagram tools.
- Adds drilldowns and **Open in Search** actions for investigating dashboard results directly in Splunk Search.
- Includes a searchable catalogue of shared search definitions for dashboard, workspace, and investigation workflows.

### Data configuration and readiness

- Adds guided setup for validating supporting apps, discovering Cisco source types, and configuring index macros.
- Provides Macro Index Tuning for mapping dashboard searches to indexes used by the local Splunk environment.
- Supports separate discovery and configuration of Splunk Common Information Model index macros.
- Reports required and recommended data-model acceleration readiness, with links to applicable Splunk management pages.
- Supports companion macro configuration for Cisco Enterprise Networking, Cisco Security Cloud, Cisco ThousandEyes, Cisco Meraki, Cisco Intersight, and Cisco Spaces integrations.
- Includes an in-app User Guide covering setup, data dependencies, macro tuning, workspaces, site connectivity, performance readiness, and troubleshooting.

### Security and operational content

- Includes authentication, policy-enforcement, user-activity, remote-access VPN, segmentation, infrastructure-health, firewall, and threat-detection dashboards.
- Provides Palo Alto policy-outcome and Cisco ISE Security Group Tag correlation content where the required data is available.
- Includes Cisco SD-WAN controller threat hunts for suspicious access, software downgrade, certificate failures, path traversal, privilege escalation, persistence, and multi-stage activity.
- Provides Cisco Catalyst Center, Secure Firewall, ISE, Meraki, ThousandEyes, Spaces, Duo, Cyber Vision, UCS, Intersight, SD-WAN, data-center networking, Secure Access, and XDR content where supported telemetry is present.

### Alpha release considerations

- This release is available only to approved Alpha participants.
- Splunk App for Secure Networking visualizes data already ingested into Splunk; it does not collect Cisco data directly.
- Dashboard availability and results depend on supporting apps, source types, fields, data models, index mappings, permissions, and time ranges.
- Not every supporting integration is required for every dashboard.
- Some features require accelerated data models or optional supporting apps.
- Alpha functionality, content, and compatibility may change before a generally available release.
:::

## Home and workspaces quick guide {#workspace-quick-start}

Open **Insights Workspace** in the left menu. Try building a view for a morning operations review. You can start by adding a tile just for yourself.

### Read the home page

1. Select the workspace title at the top left to switch views. Choose a time range such as **Last 24 hours** and use **Refresh** to update the results.
2. Scan the **Signal Rail**, the row of headline metrics at the top. Expand a section to see its tiles. Use the arrows to page through tiles or the section menu **⋮ > Focus this section** to give it more room.
3. Open a tile in **Search** to investigate the data. For help understanding the calculation, choose **Ask AI about this tile** when available.

### Add a tile for yourself

1. Open **⋮** on the section heading and choose **Add search**.
2. Check **Visibility** before adding anything. Choose **Add for me** to try the tile in this browser. Managers may see **Add for everyone** selected by default. That choice changes the shared workspace.
3. Search by name or tag. For example, try `packet loss`. **Suggested** limits results to the section. Under **Advanced filters**, select **Entire catalogue** to broaden the search and check the app filter.
4. Select the add button on the matching search. Use **Show more tiles** in the section menu or page through the section if the tile is off screen. Open **Configure tile > Options > Chart style** to change its appearance.

### Create or manage a shared workspace

Workspace managers can select the workspace title and choose **Edit workspaces**. If you need access, ask your Splunk administrator about `ssne_manage_insights_workspaces`.

1. Select **New** to start from a template, or select an existing workspace and choose **Duplicate** to copy its layout. To edit the original, select it and change its settings directly.
2. For a new workspace, enter a **Display name** such as **Morning operations** and a unique **Workspace ID** such as `morning_ops`. Start the ID with a lowercase letter and use only lowercase letters, numbers and underscores.
3. Choose a template, check **Workspace sections**, and select at least one area. Set the visible tile count and map placement. **Display name** appears in the switcher. **Header title** appears on the page.
4. Select **Save workspace**. Check the time range, section names and tiles in the saved view. To remove a custom workspace, choose **Delete workspace** only after reviewing who uses it. Built-in workspaces cannot be deleted.

### Add, rename or hide a section

- **Add a new area.** In **Edit workspaces**, select your workspace, check the area under **Workspace sections**, and select **Save workspace**.
- **Rename a section.** Open a section’s **⋮ > Edit section titles**. Edit the title in **Edit sections** and select **Save**.
- **Change visibility.** In that same dialog, use **Hide** or **Show** beside a specific section. **Add section** reveals the next hidden section. It is disabled when all available sections are visible or the visible limit is reached. Keep at least one section visible.

### Share the layout

Drag tiles into order and use **Show more tiles** or **Show fewer tiles** to adjust the count. From **Configure tile**, select **Publish workspace layout**, review the change and choose **Publish layout**. This shares the tile order and visible counts with viewers. Use **Configure Signal Rail** in the top toolbar to choose and order the shared headline metrics separately.

See [workspace permissions and saved settings](#workspaces-where-settings-are-saved) or [create a search with Ask AI](#ask-ai-quick-start).

## Ask AI quick guide (Preview) {#ask-ai-quick-start}

Open **Ask AI** on the Insights Workspace toolbar. If you see **Find searches**, you can still browse saved searches. Ask your administrator to check the AI connection and your access.

### Check a metric against its history

Try “Is WAN packet loss unusual?” or “Forecast ISE authentication failure rate.” Ask AI suggests questions based on visible tiles, chat clues and recent questions. Select **Review analysis SPL** to check what the search covers. **Run analysis** returns a summary in the chat. **Open in Search** runs the same search in Splunk. Neither action sends results to the language model.

These searches use all matching data you can access through the app’s index macros. They use their own time range and do not apply your tile filters or clues. For a specific site or fabric, ask for a draft SPL search instead.

- **Comparison** checks the last complete hour against the 5th and 95th percentiles of the preceding 167 hours. At least 120 of those hours must have observations. ACI counts distinct controller, object and fault code combinations with warning, minor, major or critical severity. Hours without observations are missing, not zero.
- **Anomaly check** uses the AI Toolkit’s `fit DensityFunction` on prior hours only. It assumes a normal distribution. An unusual value is a reason to investigate. No model is saved.
- **Forecast** uses `predict` with a daily cycle and requires 168 consecutive hourly samples. Compare the last hour’s estimate with its actual value before relying on the current hour’s forecast. If fitting or forecasting is unavailable, the panel tries a percentile comparison.
- **Check Spaces temperature with my saved model** under **More examples** requires your existing `spaces_temperature_density_model` in this app. It uses `apply` on the previous complete hour’s sensor averages. If scoring fails, check model access and sensor coverage.

### Try a three-question investigation

1. Select **More examples** in a new chat. Selecting a question sends it immediately. Try “Draft SPL to count ACI faults by fabric and severity.”
2. In the same chat, ask “Keep only critical faults and rank fabrics by count.” You can change the question without repeating the original request.
3. Ask “Which field identifies the fabric, and what happens if it’s missing?” Compare the explanation with the draft. If your environment uses a different field, tell Ask AI its name.

Use **Add clues** to keep field names, source names or a short SPL example available across follow-ups. For example, “Our controller field is apic_host. Group by controller when the fabric name is missing.” Use only details you have verified. **What AI can see** shows what may reach the model. Leave out secrets and raw events.

### Choose a starting point

| Goal | Try this |
| --- | --- |
| Understand the page | What does this workspace show? |
| Understand a metric | Select a tile at the top of the chat, then ask “How is this calculated?” |
| Find an existing search | Find a search for Catalyst Center device health. |
| Create a search | Draft SPL to rank Meraki networks by offline device count. |
| Refine a draft | Show only the top five and include the network name. |

Use **Clear tile** to leave the selected metric. **New chat** clears the conversation, clues and unsaved drafts after confirmation. Save any draft you want to keep first.

### Choose a model and reasoning level

If you have multiple approved local GPT-OSS models, select the model beside the message box. Choose **Low** for a quick first draft, **Medium** for a follow-up or **High** for a more involved question. Higher levels can take longer. Switching local models keeps the conversation. With AI Toolkit, the available presets depend on your approved connections. Switching connections starts a new chat after confirmation.

### Check, save and reuse the search

Inline previews show up to 100 rows, 20 columns and 512 characters per cell. **Explain results** lets you review the SPL, time range and numeric summary before sending them to the selected model. Sensitive values can appear in SPL. Follow-up questions include part of the previous answer. Use **Open in AI Canvas** on eligible systems to share the search and preview rows separately.

1. Select **Expand** to review the SPL, sources and explanation. Check the index, time range, filters and grouping. A draft can pass syntax checks and still answer the wrong question.
2. For supported read-only drafts, select **Run search**, review the SPL and time range, then select **Confirm and run**. Splunk uses your permissions. Select **Cancel search** to stop waiting. **Expand results** shows the preview in a larger table. Use **Open in Search** for full results.
3. With write access, select **Add to Searchbase**. Review the name, description, SPL, category, sub-category and tags. Select **Save to Searchbase** and look for the confirmation with the saved name.
4. To add it to the home page, open the section’s **⋮ > Add search > Advanced filters**. Select **User-created**, then **Created by > Me**. Search for the saved name, check **Visibility** and add the tile. If it is already in the section, select **Show added searches** to find it.

See [the home page quick guide](#workspace-quick-start) for personal and shared layout options.

## Prerequisites {#prerequisites}

Install only the supporting products required by the dashboards you plan to use. Not every integration is required for every dashboard.

| Dependency | App folder | Data model | How the app uses it |
| --- | --- | --- | --- |
| Splunk Common Information Model add-on | `Splunk_SA_CIM` | Authentication, Change, Endpoint, Intrusion Detection, Network Resolution, Network Sessions, Network Traffic, and Web | Portable CIM-first searches and index allow lists |
| Cisco Security Cloud | `CiscoSecurityCloud` | `Cisco_Security` | Cisco security model macros and vendor-specific security fields |
| Cisco Intersight Add-On for Splunk | `Splunk_TA_Cisco_Intersight` | `Cisco_Intersight` | Intersight telemetry, acceleration readiness, and model coverage |
| Cisco ThousandEyes App for Splunk | `ta_cisco_thousandeyes` | `Cisco_ThousandEyes` | ThousandEyes model macros, application experience, and path telemetry |
| Cisco Enterprise Networking App for Splunk | `cisco-catalyst-app` | `Cisco_Catalyst_App` | Catalyst Center, ISE, Meraki, SD-WAN, NetFlow, health, inventory, and audit datasets |
| Cisco DC Networking App for Splunk | `cisco_dc_networking_app_for_splunk` | `Cisco_DCN_Auth`, `Cisco_DCN_Counters`, `Cisco_DCN_Events`, `Cisco_DCN_Fault`, `Cisco_DCN_Health`, `Cisco_DCN_Statistics`, `Cisco_DCN_Systems`, `Cisco_DCN_nexus_dashboard` | Acceleration checks for detected DC Networking data. VMware or Isovalent data alone triggers these checks only when the DC app is installed. |
| Splunk AI Toolkit | Installed app | Not applicable | Searches that use commands such as `fit` or `apply` |

Every viewer also needs app access, the `search` capability, permission to search the selected indexes, and permission to use referenced data models and knowledge objects.

### Search selection policy

For each search, use an accelerated CIM model when it preserves the required meaning and fields; use a Cisco app or add-on model for vendor-specific coverage; and use raw indexed events only when neither model can represent the search faithfully.

1. Use an accelerated CIM data model when it preserves the required meaning and fields.
2. Use a Cisco app or add-on data model for vendor-specific fields that CIM does not represent.
3. Search raw indexed events only when neither data-model option can represent the search accurately.

Data-model acceleration improves eligible `tstats` searches but does not replace correct data ingestion, tagging, field extraction, or index permissions.

For event counts and freshness that need only indexed fields (such as index, sourcetype, and time), use index-backed `tstats` directly. This avoids raw payload scans without depending on model tagging or summary freshness. Do not replace source-feed health with summary health.

For model-backed searches, the shared `summariesonly` setting controls whether incomplete summaries may be supplemented from unsummarized data. Summary-only mode can be faster but can omit recent or uncovered events. Validate acceleration coverage before enabling it; shortening the dashboard window does not repair a coverage gap. Event-detail searches may still need raw fields. Apply expensive display enrichment after bounded selection when this preserves filtering and ranking.

## Install and upgrade {#install}

### Install the app

1. In Splunk Web, open **Apps > Manage Apps**.
2. Select **Install app from file**.
3. Upload the Splunkbase package and follow your deployment policy for app installation.
4. Open Splunk Secure Networking Essentials and start Setup.
5. Complete the guided review before opening the dashboard workspace.

Distributed and Splunk Cloud deployments must use their normal app-management process. Installation can require an operator-controlled Splunk restart when new endpoint configuration is loaded. Saving Setup choices after installation does not require a restart.

### Complete initial Setup

Setup has five stages.

1. **Verify readiness** checks Cisco data coverage, freshness and packages. Expand **Apps and add-ons** to inspect installed versions. Resolve required dependencies in Manage Apps and refresh status. Package changes take effect separately.
2. **Configure data** scans a bounded time range. Select an application and route to compare definitions, select indexes and choose a search performance mode. Expand the routing table for all proposals.
3. **Optimize searches** checks each supported CIM model. Clear any matched allow list you want to leave unchanged. You can skip tuning when no model remains selected.
4. **Review & apply** compares the current and proposed settings. Confirm the changes to save them.
5. **Ready to explore** summarizes saved changes and initial data coverage. Open your workspace or set up Ask AI.

**Set up Ask AI** is also available during readiness checks. Choose a provider and model, review access, test the connection and finish AI setup. These changes save independently of the routing draft.

Setup persists every reviewed user-tunable app routing macro and matched CIM allow list to the owning app's local configuration, including definitions that currently match a shipped default. Setup preserves the combined DC Networking macro and the Enterprise Networking sourcetype allow list.

Routing and CIM changes are saved at final confirmation. Canceling Setup discards that draft.

### Upgrade the app

Back up customer-managed `local` configuration before an upgrade. Packaged defaults can change, but customer changes belong in `local`, not `default`. After upgrading:

1. Open Setup and review package readiness.
2. Re-run Configure data if indexes or source types changed.
3. Review optional CIM discovery and data-model acceleration.
4. Open representative dashboards with the roles that use them.
5. Confirm the installed version and build displayed in the app header when reporting a problem.

The version label shows the installed app version and build. In Insights Workspaces, a separate update badge appears beside it when Splunk reports a newer version. Select the badge to open the upgrade flow. If Splunk has not discovered an update or the update check is unavailable, the badge stays hidden; its absence does not confirm that you have the latest release.

#### Older configurations

- If you use a local `index_dc` override, include the Hyperfabric index before using its dashboards.
- Rerun **Setup > Configure data > Run scan** if Infoblox DNS data is missing from the proposed network indexes.
- Topology links saved by search name may need to be rebound after catalogue name changes. In the Overview map, select the affected link and choose its replacement search. Links bound by stanza ID are unaffected.

Replace the removed legacy *FDEM - Link TLH to AUB ThousandEyes A2A Health* search with *Overview - Link ThousandEyes A2A Health*. For renamed searches, use these replacements:

| Old name | New name |
| --- | --- |
| NetOps Readiness - Q3 - DNAC: APs to fix before the exercise | NetOps Readiness - Q3 - DNAC: APs to fix before the surge event |
| NetOps Readiness - Q8 - Spaces: Surge multiplier per building (baseline week vs exercise) | NetOps Readiness - Q8 - Spaces: Surge multiplier per building (baseline week vs surge event) |
| Cisco Spaces Intelligence - Spaces baseline x exercise - same metrics, side-by-side | Cisco Spaces Intelligence - Spaces baseline vs surge event - same metrics, side-by-side |
| Cisco Spaces Intelligence - Spaces baseline x exercise - surge multiplier | Cisco Spaces Intelligence - Spaces baseline vs surge event - surge multiplier |
| Cisco Spaces Intelligence - Spaces - WiFi associations by SSID + exercise annotations | Cisco Spaces Intelligence - Spaces - WiFi associations by SSID + surge event annotations |

### Validate an integrated Splunk Cloud upgrade

Use the tenant's approved app-management process to install the available release. A local installation or a Splunkbase listing does not confirm that a cloud tenant has upgraded. Read back the installed version and build before testing.

With the same restricted account and launch path used by viewers, check that:

- The workspace loads and searches complete with the intended index and knowledge-object permissions.
- Typing `r` and `t` in the Cisco Cloud Control assistant keeps the letters without refreshing the background workspace or changing its time range.
- Clicking the workspace background, then pressing `r` or `t`, refreshes the data or cycles the time range. Repeat after moving focus to a workspace control; typing in the assistant must still leave the background unchanged.
- Dashboard creation, personal preferences, and sharing follow the account's permissions.
- If **Add to AI Canvas** is available, a new and an existing canvas receive the intended search and time range, and the resulting card opens successfully.

Test expected simultaneous usage separately. A successful administrator session or a single-user check does not establish shared-demo capacity.

## Macro index tuning {#macro-tuning}

Setup discovers indexes that contain supported Cisco source types and proposes bounded macro definitions. Review every proposal before saving it.

Setup checks each installed companion app for supported index macros. It uses event data for DC Networking and a separate metrics search for IOS XE telemetry. Choose a range that covers all relevant indexes. Setup skips unmatched routes. Saving changes affects other searches that use these macros.

### Configure app and companion macros

1. Open **Setup > Configure data**.
2. Choose a short time range that contains representative data.
3. Select **Run scan**.
4. Review the detected indexes and source types for each macro.
5. Edit a proposal when the detected scope is incomplete or too broad.
6. Choose **Balanced** while raw-event fallback is required, or choose the accelerated mode only after its required data models are ready.
7. Continue to CIM tuning or the final review.

Primary app macros use definitions such as `index IN (network, security)`. CIM and some companion-app macros use expressions such as `(index=network OR index=security)`.

| Macro owner | Examples | Saved location |
| --- | --- | --- |
| Splunk Secure Networking Essentials | `index_catalyst`, `index_firewall`, `index_spaces`, `index_security` | `splunk-cisco-dashboards/local/macros.conf` |
| Splunk Common Information Model add-on | `cim_Authentication_indexes`, `cim_Network_Traffic_indexes` | `Splunk_SA_CIM/local/macros.conf` |
| Cisco Enterprise Networking | `cisco_catalyst_app_index`, `cisco_catalyst_sdwan_index`, `cisco_telemetry_metrics_indexes` | `cisco-catalyst-app/local/macros.conf` |
| Cisco DC Networking | `cisco_dc_aci_index`, `cisco_dc_nd_index`, `cisco_dc_n9k_index`, `cisco_dc_hyperfabric_index`, `cisco_dc_mds_index`, `cisco_dc_isovalent_index`, `cisco_dc_vmware_index` | `cisco_dc_networking_app_for_splunk/local/macros.conf` |
| Cisco Security Cloud | `nvm_sysdata_index`, `nvm_process_index`, `nvm_flowdata_index` | `CiscoSecurityCloud/local/macros.conf` |
| Cisco Intersight Add-On for Splunk | `cisco_intersight_index` | `Splunk_TA_Cisco_Intersight/local/macros.conf` |
| Cisco ThousandEyes App for Splunk | `stream_index`, `path_viz_index`, `activity_index`, `event_index`, `trace_index`, `alert_index` | `ta_cisco_thousandeyes/local/macros.conf` |

### Tune CIM models

CIM discovery is separate from source-type discovery because it evaluates each model's root CIM tags against the configured indexes before reading or changing saved allowlists. It runs one search per data model, allows two searches in flight, preserves completed results, reports progress, and allows cancellation. A slow or unavailable model therefore does not block all other models.

Every model backed by matching data enters the final review draft automatically. Clear a model only when you want its saved allow list to remain unchanged. Use a short range first; expand the range only when representative tagged data is missing.

### Review acceleration

Macro discovery and data-model acceleration are separate checks. Use the readiness links in Setup to open the applicable Data Models management page. A model can have a correct index allow list but still lack usable acceleration summaries.

## Data sources {#data-sources}

| Product area | Typical source types or data | Primary macro |
| --- | --- | --- |
| Catalyst Center | `cisco:dnac:*`, `cisco:catalyst:center:*` | `index_catalyst` |
| Firewall | `cisco:asa`, `cisco:ftd*`, `cisco:sfw:*`, `cisco:sourcefire:*`, `cisco:estreamer:*` | `index_firewall` |
| Identity | `cisco:ise:*`, Windows, and Active Directory | `index_identity`, `index_windows` |
| Network infrastructure | `cisco:ios*`, `cisco:telemetry`, network syslog, `infoblox:dns`, and `ib:dns` | `index_network` |
| Network detection | Zeek connection, DNS, TLS, HTTP, and notice logs | `index_zeek` |
| Meraki | `meraki:*` | `index_meraki` |
| Cisco Spaces | `cisco:spaces:*` | `index_spaces` |
| ThousandEyes | `cisco:thousandeyes:*` and TA data-model macros | `index_thousandeyes` |
| Intersight | `cisco:intersight`, `cisco:intersight:*` | `index_intersight` |
| Cisco SD-WAN | `cisco:sdwan:*` | `index_sdwan` |
| Data center | `cisco:dc:aci:*`, `cisco:dc:hyperfabric:*`, `cisco:dc:mds:*`, `cisco:dc:nd:*`, `cisco:dc:nexus9k*` | `index_dc` |
| Security stack | Cisco XDR, Umbrella, Secure Access, Secure Endpoint, Isovalent, Zscaler ZPA/ZIA, and related security sources | `index_security` |
| F5 BIG-IP | `f5:bigip:*` | `index_f5` |
| Duo | `cisco:duo:*` | `index_duo` |
| Cyber Vision | `cisco:cybervision:*` | `index_cybervision` |
| UCS | `cisco:ucs*` | `index_ucs` |
| Network Visibility Module | `cisco:nvm:*` | `index_nvm` |
| DHCP | Windows DHCP Server logs (`DhcpSrvLog`) and ISC DHCP logs (`dhcpd`) | `index_dhcp` |

Include all DC indexes in your local `index_dc` override. For example, a lab
using separate indexes can use `index IN (aci, hyperfabric, mds, nd, nexus)`;
preserve any additional indexes already configured for your deployment.
The shipped default remains customer-neutral.

The new Cisco networking catalogue searches select individual `resource_type`,
`dataset`/`endpoint_id`, or `component` schemas. Latest-observed tables describe
the selected time window, not a guaranteed complete current snapshot. Missing
measurements remain unknown, cumulative counters are not summed across polls,
and the dataset coverage table reports observed sources rather than inventing
healthy rows for missing feeds. Application inventory is not measured traffic;
MDS API-success summaries and collection configuration are not alarm or
throughput KPIs. Microburst peak and duration values retain vendor units.

Dashboard results depend on source types, normalized fields, data models, index mappings, permissions, and the selected time range. An empty result can mean that no matching condition occurred; it does not always indicate a collection failure.

## Dashboards {#dashboards}

Use the five pillars in the app menu for network investigations. Open **More** for shared operational views or to manage your own dashboards. Features marked **Preview** are available for feedback.

### Command Centers

Select a pillar in the app menu to open its **Overview**. Choose another tab to investigate that part of the network. The selected time range applies to the tab, its details and **Open in Search**. The default **Last 24 hours** starts at `-24h@h` and ends at `now`. The start is rounded down to the hour. Use the time picker for a custom range.

| Command Center | Tabs |
| --- | --- |
| Zero Trust Access | Overview, Authentication, Policy, User Activity, Detection & Response, Remote Access VPN |
| Secure Infrastructure | Overview, Infrastructure Health, Secure Data Center, DC Networking, SD-WAN, Service Investigations, Campus & Wireless |
| Scalable Network Segmentation | Overview, Segmentation Operations |
| Hybrid Mesh Firewalling | Overview, Threat Detection, DLP & Cloud Security |
| Agentic Ops | Overview, Network Assurance, Executive Assurance, Digital Experience |
| Security Operations | Overview, Threats & enforcement, Identity, Investigations |
| Workplace Intelligence | Overview, Building, Environment, Capacity, Rooms, Visitors, Operations, Microsoft 365 |
| NetOps Readiness | Readiness score, Before · Capacity planning, During · Live operations, After · Recovery, Service health |
| Asset Inventory | Inventory, Data coverage, Firewall coverage |

Select **About this view** for guidance on the current tab or section. Where available, use **Customize** to choose up to four metrics and **Compare with prior window** to compare readings. Select a perspective above a chart to change how the panel presents the results. **Table** displays the underlying rows.

Open the panel actions menu and choose **Diagnose** to open the first supporting search for a panel. Choose a numbered search in **Investigation** to switch searches without changing the time range. Select **Panel results** to return to the original results. Select a chart to open **Panel results** directly. For panels with site actions, choose **View results** in the panel header. For individual issues, clients, verdicts, sites and ThousandEyes links, open **View table** and select the relevant row link. Choose **View table** to inspect the rows and **View chart** to switch back. Charts with site drilldowns keep their click actions. Select a column heading to sort. The table shows up to 1,000 rows. **Open in Search** runs the selected search in Splunk. **Open in Searchbase** opens the saved definition when available. A zero is a measured value. **No results** means the selected range returned no matching data.

- In **Zero Trust Access**, use **Authentication** to investigate wireless trust and authentication failures. Under **User Activity > User investigation**, apply a username or wildcard to the cross-source activity search.
- In **Secure Infrastructure > Secure Data Center**, switch between Fabric Operations, Data Center Security, Runtime Security and Runtime Investigation. Only the selected section runs its searches.
- In **Scalable Network Segmentation > Segmentation Operations > Endpoint enforcement**, investigate endpoint group bindings and policy denials.
- In **Hybrid Mesh Firewalling > Threat Detection > Firewall investigations**, select a verdict to inspect matching events.
- In **NetOps Readiness**, select a site in the score breakdown to inspect its contributing factors.

Use **Refresh results** to update the current view. Bookmark the address to return to a tab or investigation. Bookmarks for the supplied Dashboard Studio views now open Command Centers. Use **More > Dashboard Manager** for your own dashboards and shared copies.

When configured, **Ask AI** can explain the selected panel’s search. The panel’s result rows stay in Splunk. On eligible deployments, **Open in AI Canvas** lets you send the search, time range and up to 100 result rows as a table to a selected AI Canvas.

### Dashboard actions

- Select a headline value to inspect the corresponding results. Return to the tab to continue investigating.
- **Open in Search** opens the selected SPL with the active time range and applicable filters.
- Dashboard Manager view controls support display options, zoom, export, and cloning for supported dashboards.

### Create a dashboard

The library has two tabs. **Yours** contains dashboards you own. **Shared** contains dashboards shared in the app that you have permission to read. A dashboard you own and share appears in both **Yours** and **Shared**. Existing app-owned dashboards appear in **Shared**. Private dashboards do not appear in **Shared**.

1. Open **More > Dashboard Manager** and select **Create New**.
2. Enter a title and optional description. The dashboard ID follows the title in lowercase (`Dashboard ABC` becomes `dashboard_abc`). Select **Edit ID** to choose a custom ID before saving; it stays unchanged when the title changes and cannot be renamed after creation. Then choose who can see the dashboard: **Private** (selected initially) or **Shared in App**. Share a ready dashboard in the app so colleagues can benefit; app sharing requires permission to publish dashboards in this app. You can start privately and change its permissions on Splunk's **Dashboards** page to share it later if your role permits. Select an **Absolute** or **Grid** layout.
3. Select **Create** once. The button shows **Creating…** while the request is in progress, and the editor opens when creation succeeds.

If an ID already exists, change the ID or title, or cancel and open the existing dashboard to edit it. Creating a dashboard does not overwrite the existing one. Creation errors remain visible inside the dialog.

If the dashboard is saved but app sharing fails, select **Open saved dashboard** to continue with the saved dashboard. If the request cannot be confirmed, check the dashboard library before trying again. Other Dashboard Manager error notifications appear above open dialogs and previews and remain until dismissed.

### Security Operations Overview (Preview)

Open **More > Security Operations** and select **Security Operations Overview (Preview)** where available.

**Enforcement by Policy Set:** the donut is accompanied by a visible list of complete policy-set names, authentication counts and percentages. Values remain readable without hover or selection. **SD-WAN Application Experience** shows healthy/degraded site trends; **SD-WAN Site Health** lists each site's reported device and tunnel states.

**Cloud Firewall Verdicts:** each slice has a count and percentage in the value list. Select a slice or its value to highlight the verdict and filter **Cloud Firewall Event Details**. The value-list controls also support keyboard selection. Select the same verdict again or use **Clear verdict filter** to show all verdicts. The table displays up to 50 matching events, prioritized by action and recency; use **Open in Search** for the complete search result. The verdict applies before event selection limits. The Source Health table below reports ingestion freshness and does not change with verdict selection. Sidebar filters do not narrow this cloud firewall view.

Select a headline value to open its investigation. The dialog offers the headline result and any configured supporting detail. Supporting searches can describe a subset of the headline, so their row counts may differ. The selected time range is retained; sidebar filters do not narrow the all-site headline totals. Identity investigation values retain the applied username or wildcard.

The dialog loads on demand and requests cancellation when closed. Changing the dashboard tab, time range or sidebar filters closes it. Up to 200 rows are displayed; use **Open in Search** for the complete result. Empty observations and unavailable searches have separate messages. Use **Information** to review the search's meaning.

### Campus & Wireless

Use **Client usage** to compare session hours and traffic by band, protocol and SSID. **Fleet health** brings together Catalyst inventory, Meraki counts and SD-WAN connectivity. In **Sites**, thicker links indicate more devices with that role. Choose **View results** and then **View table** for the returned rows. For traffic by protocol, use **Diagnose** to compare the Catalyst data model with the client events.

Open **Secure Infrastructure > Campus & Wireless** for Catalyst Operations and IT Health. Select an issue in **Devices & issues** to see the issue details, or select a client in **Clients** to investigate its activity. Open **Agentic Ops > Digital Experience** for ThousandEyes latency, loss, jitter, alerts and endpoint traces.

The Site and Client type controls apply to the labeled detail panels; all-site summary panels retain their reported scope. Missing or invalid health readings remain unavailable rather than appearing as measured zero. Use the time selector to choose the investigation window.

Wired and wireless total/healthy headlines use the latest global source window for each controller, matched by source start/end time and client type. The displayed total sums those controller totals. A healthy total is shown only when every included controller has a matching nonnegative healthy reading no greater than its total. An incomplete or conflicting healthy reading stays unavailable; it is not capped or borrowed from an older window. These headlines are snapshots; the separate trend charts retain their historical views.

### Investigations and workplace activity

In **Security Operations > Investigations**, check **Signal coverage** before interpreting a low event count. Use **Firewall & malware** to inspect application traffic, URL blocks and file detections. **NetOps Readiness > Service health** compares test degradation, latency, loss and jitter with site and tunnel status.

In **Workplace Intelligence**, open **Rooms** for occupancy by weekday and hour. **Visitors** shows movement between buildings from presence events and the latest visitor counts from device count events. The bundled map covers Austin, Boston, Chicago and Plano. The map uses Esri basemap tiles. Choose **View results** and then **View table** to read the results without map tiles. **Microsoft 365** shows audit activity by workload, operation, account and client. It requires access to `o365:management:activity` in your default search indexes. Missing events do not confirm an absence of activity.

## Insights Workspaces {#workspaces}

Map height defaults to **Match workspace** for new view preferences and after a factory reset. You can select **Compact** in **Dashboard controls > Map height**; saved personal choices are preserved across upgrades.

Insights Workspaces are reusable, audience-specific views of Searchbase-backed KPIs. A workspace combines header metadata, sections, default tiles, a Signal Rail, map settings, and presentation defaults. Built-in workspaces provide packaged starting points; custom workspaces store customer-specific choices without changing packaged definitions.

### Change the app theme

The button next to full screen shows your current theme, **Light** or **Dark**. Hover over it to see which theme comes next. Select it to switch the app, including navigation, Ask AI, setup and managed dashboards.

The app follows **Preferences → Global → Theme** in Splunk by default, including **Default System Theme**. A manual choice applies only to your account in this browser. Switch back to your Splunk theme to follow that preference again.

Switching colors reloads the workspace with your current time range and refresh rate. If you have an Ask AI conversation or an unsent question, you can cancel the reload and save your work first. Refresh other open tabs to see the change.

### Built-in workspaces

| Workspace | Initial focus |
| --- | --- |
| Secure Networking | All five secure-networking pillars |
| DC Networking | Attention, data coverage, relationships, and five data-center products |
| Zero Trust Access | Identity, infrastructure, and agentic operations |
| Network Resilience | Infrastructure, segmentation, firewalling, and agentic operations |
| Agentic Security Operations Center | DNS, firewall, network detection, and unified investigation |
| Security Operations | Security, IT health, and custom executive content |
| Executive Briefing | IT health, security, and building intelligence |

### DC Networking {#workspaces-dc-networking}

The signal rail summarizes Nexus Dashboard critical anomalies, ACI critical faults, Nexus 9000 CPU pressure, SAN transmit wait and Hyperfabric administrative enablement. These are observed measurements; administrative enablement does not establish operational availability. A card without configured health thresholds is labeled **Watching**.

The DC signal rail defaults to **Original** KPI cards with small observed trend lines. Its style selection is saved separately from other workspaces. A signal without sufficient history displays **Trend unavailable**.

The map uses the standard **Command** view and shows up to three named fabrics reported by Nexus Dashboard. Fabrics are ranked by observed active critical anomalies, then all observed active anomalies, within the selected time range. A fabric appears only when inventory and a reported account/controller identity are available. Node numbers indicate the displayed rank. The small fabric set fits the available map space as equal peers. Critical or warning colors reflect reported active anomalies; overall health remains unknown. Fabric details state the observed connectivity and how many named fabrics were eligible. Inter-fabric links are unreported.

Select a fabric to inspect its reported source and open the map evidence search. The search uses the workspace time range and includes the same three fabrics and their active-anomaly counts for comparison. Complete inventory remains available in the search library. Use related library searches for endpoint/port evidence and exact-serial inventory matches. Those records answer different questions; they do not establish inter-fabric traffic paths.

Open **DC Networking** from the workspace switcher. Start with **What needs my attention?**, confirm five-product coverage and observation age, then follow **Investigate related evidence** into product details and related observations. The packaged sections cover Nexus Dashboard, ACI, Nexus 9000, MDS / SAN Analytics through NDFC, and Nexus Hyperfabric. This demo labels its existing observations as lab data.

Use the shared time picker to change the overview window; the same time applies to charts, table drilldowns and Search. Section launch links carry the time into **DC Networking Operations**, the self-contained SSNE companion. For the full product workflow, open the Cisco DC Networking App from Splunk Apps after verifying its version and available views. All DC workspace searches use the existing `index_dc` macro directly, so the configured DC index mapping remains the single routing contract. Account/fabric/device filters narrow observations within that mapping; they never replace it.

Missing data remains unknown. Hyperfabric administrative enablement does not establish availability, and a counter record without measured rates does not establish throughput. SAN Analytics capability inventory does not establish flow performance. Exact serial matches identify shared inventory; reported endpoint/port records identify connections. Neither establishes a traffic path or proves the cause of an incident.

Each DC section ships with **nine selected searches and nine visible tiles**. Line and area trends, bucket columns, ranked bars, radial gauges and fill gauges match the question being asked. Gauges use measured percentages only. Use the section tile-count control and **Add search** to customize the selection; existing personal tile-count preferences remain in place until reset. Tables remain available through **Investigate related evidence**. Trends show latest observations per entity in each 15-minute bucket, not a guaranteed continuous snapshot; empty buckets stay unavailable.

Critical share shows a percentage headline with a red trend for classified active Nexus Dashboard anomalies and ACI faults. Recognized severities, including Medium, form the denominator; cleared and unclassified observations are excluded. Gauges, chart annotations and composition views follow the active app theme; explicit configured gauge colors remain supported.

Each workspace has an appropriate **React SUI icon** by default. Open **Edit branding** to upload an image. Uploaded images take precedence; **Clear (use default)** and saving restores the SUI icon while keeping the other branding fields.

To demonstrate quick dashboard creation, select **Dashboard Manager > Create New**, then **Add Searchbase**. Search **DC Networking Workspace**, select the questions you need, and choose **Add selected**. The searches bring their SPL, descriptions and visualization defaults. Save the new dashboard with a separate name to preserve the companion. Scoped DC dashboards stay in Dashboard Manager so native conversion cannot drop their filters.

### Create a workspace {#workspaces-create-a-workspace}

You need the `ssne_manage_insights_workspaces` capability to create a shared workspace.

1. Open **Home**, select the workspace title, and select **Edit workspaces**.
2. Select **New**.
3. Enter a display name and a unique workspace ID. The ID must start with a letter and contain only lowercase letters, numbers, and underscores.
4. Under **Start from a template**, choose the catalogue and initial sections that match the audience. The template is only a starting point.
5. Set the default visible tiles per section, map placement, map presentation, header title, header subtitle, and at least one section.
6. Select **Save workspace**. The app opens the saved workspace for review.
7. Arrange the tiles and visible count in each section.
8. Select **Publish workspace layout** to save the shared section layout.
9. Select **Configure Signal Rail** to choose and order the shared KPI membership.

Test the workspace with a role that represents the intended audience before publishing it. Workspace management permission does not grant access to searches or indexed data.

### Duplicate, edit, and delete a workspace

- **Duplicate** copies the source workspace metadata, sections, shared layout, and Signal Rail into a new custom workspace.
- Editing a built-in workspace creates local overrides while preserving the packaged default definition.
- Built-in workspaces cannot be deleted. A workspace manager can delete a custom workspace.
- Deleting a custom workspace removes its shared local stanza and associated layout. It does not delete Searchbase definitions or indexed data.

### Add and publish searches {#workspaces-add-and-publish-searches}

- **Add for me** adds a private tile to the current user's browser-scoped workspace view.
- **Add for everyone** adds a shared tile to the workspace layout and requires workspace-management permission. The section's **Add search** drawer selects this scope when you have permission.

The picker opens in **Suggested** scope with searches from `splunk-cisco-dashboards` that match the active section. Choose **Advanced filters > User-created** to list custom searches saved by you and other users in this app, including tables, without typing a name. Filter by **Created by** to see your searches or those created by other users. Searches without a recorded author appear only under **Everyone**. Select **Entire catalogue** to browse compatible searches from other installed Searchbase providers. The app filter still starts with only `splunk-cisco-dashboards` selected. Searches already configured in the section remain hidden unless the user chooses to show added searches.

Workspace managers can publish a tile style from **Configure tile > Chart style > Save as workspace default for all users**. Personal choices take precedence; choose **Default** on a tile to inherit the shared style. Publishing affects only the selected workspace and does not change the search definition.

**SGT assignment coverage:** The Secure Networking workspace includes `secure_networking_sgt_assignment_coverage_trend` in Scalable Network Segmentation, replacing SGACL Enforcement Activity Trend. Select **View coverage by site/device** to open `secure_networking_sgt_assignment_coverage_by_site_device`. Coverage is the percentage of successful ISE authentication events with one usable, non-default SGT. Missing, default, and conflicting tag values remain in the denominator; the selected-window percentage is weighted by event count. Repeated authentications count repeatedly, so this measures reported authentication coverage rather than distinct endpoints or SGACL enforcement. An empty window reports no observations, with no coverage percentage. The detail retains missing or ambiguous site/device context and returns at most 1,000 groups; `TotalGroups` and `DetailRowsTruncated` indicate additional groups. Existing shared or personal layout overrides retain their saved tiles; a workspace manager can replace the old tile and publish the layout to adopt this change.

### Find, draft, and save a search with Ask AI (Preview)

Select **Ask AI** or **Find searches** in the workspace toolbar. The workspace stays interactive while the panel is open. On a narrow screen the panel can cover part of the workspace. Close the panel with the **X** or press Escape inside it. Reopen it to continue the same chat while you stay on the page.

In **Ask AI**, select **Expand** to review the current draft or **Collapse** to return to the compact chat. Drag the left edge of either panel to resize it. With a keyboard, tab to the resize handle and press the left arrow to widen the panel or the right arrow to narrow it. In **Find searches**, use **Widen** and **Reset width** to switch sizes. The panel fits smaller windows automatically and restores your preferred width when space allows. Ask AI and Find searches share your preferred workspace panel width in this browser.

Use **Find searches** to browse Searchbase by product, metric, or monitoring goal. Administrators can open **Set up Ask AI** from the workspace panel or select it under **Verify readiness** during installation. In Ask AI, select the settings icon to choose a provider, select one or more connections and test them. For advanced settings, open **Set up Ask AI** after setup completes. To skip it during installation, select **Continue to Configure data**.

1. In guided setup, select **Connect Ask AI** or **Change connection**. In the separate Ask AI wizard, select **Get started** or **Add a connection**. Choose a provider and a model. Only one provider is active at a time.
2. Review the available AI Toolkit connections and Standalone AI models. On first setup, **Use suggestion** selects a visible Toolkit connection if you have command access, otherwise an available local or configured HTTPS model. Check the destination with your administrator. **Check again** refreshes the lists. If no model appears, follow the provider requirements below or skip AI.
3. Under **Check a user role (optional)**, enter a role name and select **Check role** to check direct and inherited capabilities. Verify Toolkit connection sharing separately. **Optional analytics** checks whether Splunk lists the `fit` and `apply` commands. The check does not run a model or verify data coverage. You can still draft searches without those commands.
4. Choose a sample question about events by host, source or sourcetype. Confirm organizational approval and select **Run first test**. Each selected model must generate a simple count grouped by the requested field in a fictional demo index. Check the displayed SPL. No events are read and no generated search is run. If the sample fails, check access and retry or select another model. Changing the question requires fresh approval.
5. Choose **Finish setup** to enable the connection for all workspaces. Closing the wizard before this step leaves the active settings unchanged. To edit the list directly, use **Connections** and **Test and enable**.

### Provider requirements

- **Splunk AI Toolkit** is the default. In **AI Toolkit > Connections**, open **Edit permissions** for the connection, set sharing to **App**, grant **Read** to each intended role and save. In **Splunk Settings > Roles**, grant those roles the `apply_ai_commander_command` capability. In the Model step, choose the default connection. Use **Add connection** for each additional model or reasoning level configured as a separate connection in AI Toolkit. Use **Refresh list** after creating a connection in AI Toolkit. If the list is unavailable, enter the exact connection names. When Ask AI is off, administrators can also open **Set up Ask AI** from **Find searches**.
- **Standalone AI** uses the app’s own connection. Select a model from the list. Administrators can test a connection. Other users need the `search` and `ssne_use_ask_ai` capabilities. No AI Toolkit installation is needed for this option.
  - **Local Ollama** requires a running Ollama service on the Splunk Enterprise search head at `127.0.0.1:11434` with the chosen local model installed. In a cluster, provision each search head. A laptop running Ollama cannot serve a remote search head through this address.
  - **OpenAI-compatible** requires a service supporting bearer authentication and HTTPS chat completions at `/v1/chat/completions` on port 443. Over HTTPS, choose **OpenAI-compatible API** in the wizard, enter a public hostname, model ID and new provider key. Finishing verifies the endpoint again and creates a key in Splunk credential storage before enabling the connection. If saving the settings fails, check for the stored key before retrying. Existing keys cannot be overwritten here. For manual setup, an administrator sets `api_host` (lowercase public DNS hostname only) and `api_model` under `[model]` in the app’s local `ask_ai.conf`. In Splunk secure credential storage for this app, create an app-shared password with realm `ssne_ask_ai`, the hostname as username and the API token as password. Restrict credential access to administrators. Never put tokens in configuration files. Confirm outbound access and provider approval before testing. Direct connections are in Preview and have not been qualified on Splunk Cloud.
  - If Splunk cannot find the Standalone AI endpoint after an install or upgrade, ask your administrator to check whether the search head needs a restart to load the new routes. Retry Ask AI setup after the routes are active.
  - If a prior preview connection is unavailable, select and test an available provider. If the model stops responding, check the service and access, then retry. No automatic switch occurs.

### Using Ask AI

With AI Toolkit, select the model name in the message box to open **Model and reasoning**. Choose an available model and reasoning level, then select **Done**. Each AI Toolkit choice represents an approved connection. A single entry means only one choice is available. **Connection default** means Toolkit did not report a reasoning level. Standalone AI starts with the model selected in setup. If your administrator approves additional local GPT-OSS models, choose a model beside the reasoning menu. Switching local models keeps your messages, clues and reasoning level. Administrators can list additional installed model IDs in `[model]` under `additional_standalone_models` in the app’s `local/ask_ai.conf`, for example `ollama:gpt-oss:120b`. Separate multiple IDs with commas. With local Ollama GPT-OSS, each new chat starts at **Low**. Open the reasoning menu beside the model and choose **Low**, **Medium**, or **High**. Your selection takes effect immediately for the next question. The level stays selected for this chat and preserves messages and pinned clues. Higher levels can take longer. Switching connections requires confirmation and clears earlier messages and drafts. Save drafts you need first. **Disable Ask AI** leaves **Find searches** available.

Select **What AI can see** below the message box to review the scope. Ask AI can send your question, recent conversation, workspace name, selected time range, tile and section names, the selected tile’s SPL, relevant Searchbase definitions, and selected index, sourcetype and field names to the selected model. It does not attach event results. Check your question and SPL for sensitive values. If the model is unavailable, you can still use matching Searchbase searches. Ask AI will not send your request to the other provider.

Enter a question and press Enter to send it. Use Shift+Enter for a new line. Start with **What does this workspace show?** or ask which tiles cover a topic. Workspace summaries use up to 80 eligible tile names and their sections. They cannot tell you the latest values or whether a metric is healthy. Even when the time range ends at **Now**, check the latest event timestamp to see how recent the data is.

Select **Add clues** beside Send. Enter relevant fields, source details or sample SPL, then choose **Pin clues**. For an event investigation, put a simple filter such as `index=network` or `sourcetype=network:events` on its own line. Each such line narrows the search. Keep example SPL on a separate line with its commands. Ask AI does not run pasted SPL. Check the draft before running it.

Select **Clues pinned** to edit or remove clues. The configured model receives pinned clues with questions, so omit credentials and raw events. The chat keeps up to 24 exchanges and can use up to 10 recent answers as space allows. Clues stay pinned even as older messages drop out. Removing clues does not erase earlier messages or drafts. Start a **New chat** for a clean slate. Switching workspace or connection, or reloading the page, also clears clues.

Select a tile under **On this workspace** to focus it on the dashboard and use it for follow-up questions. A reference becomes unavailable if its tile is no longer visible.

To explain a specific metric, select the Ask AI icon in its header or choose it from the list at the top of the panel. Only eligible Searchbase tiles on the current page of expanded sections appear. Select the suggested explanation or type a question. Follow up with a request such as “Group this by site instead.”

**Clear tile** removes the selected definition from future requests. **New chat** asks you to confirm before clearing the conversation and unsaved drafts. Saved searches stay in Searchbase. **Stop** stops waiting and restores your question if you have not typed a new one. The provider may still complete the request.

Expand **Search details** on a Searchbase match to read the description, explanation and guidance. Expand **Search metadata** for tags, the default visualization and the Search ID. If a model response is unavailable, Ask AI can describe supported single-measure time charts grouped by a field directly from their SPL. This summary does not run the search.

For supported charts, review **Output fields** and **How it works** in the reply. If the reply defines the fields, expand **What the fields mean**. Expand **Time buckets and empty results** to check how Splunk handles gaps and fallback rows. Expand **Tile SPL** to compare the explanation with the original search.

For an event investigation, include a source, an identifier and one calendar day. For example, ask “Show all logs for index=payments status=failed on 2026-12-05.” Ask AI checks a limited set of shared saved searches and dashboards visible to your role. It can run metadata searches and sample field names from up to 100 events in Splunk. Ask AI ignores empty fields when suggesting filters and keeps filters you specify explicitly. A follow-up in the same chat can reuse source and field names for up to one minute when the source and calendar day stay the same. It does not run the dashboard searches or send those dashboard definitions or sampled events to the model.

Expand **Sources and checks** to review the source hints and sampled fields. A missing or empty field in a sample may have values in other events. Check that the suggested fields identify the intended objects. For rankings, verify the grouping and sort direction before using the results. When Ask AI uses a text match for an unconfirmed fabric, check the controller mapping before attributing events. Follow up with “Use apic_host=controller-1” if that is the mapped controller, or “Show across all fabrics” to compare the device across fabrics. Use **New chat** for an unrelated investigation.

Ask AI checks supported draft syntax in Splunk without running the search. If Splunk rejects the syntax, Ask AI may send the question and draft to the same model once for correction. The corrected SPL must pass another syntax check. Always review the fields, filters and calculation before running a draft. A syntax check cannot confirm that the search answers your question.

Choose a draft or select **Expand**. **Draft SPL** shows the search, **Explanation** describes how it works and **Sources** shows the available references. Use **More draft actions** to copy or edit SPL, or select **Validate SPL** when available. Asking why a calculation is needed keeps the draft available for the next change. Select **Compare drafts** to review revisions. In compact chat, select **earlier exchanges** to revisit older questions.

Check that the search measures what you intended. For example, a host-wide memory metric includes other processes on the host. To measure Splunk itself, verify that the query selects Splunk process telemetry.

Select **Open in Search** to run the displayed SPL. For a dated investigation, check the day shown on the draft. It runs from midnight to the following midnight in your Splunk time zone. The timestamps stay in the SPL if you save it. Otherwise the workspace time picker applies unless the SPL specifies a time range. With write access, select **Add to Searchbase**, review the name, description and SPL, then choose a category and sub-category and edit the tags as needed. A draft can inherit the classification of its cited Searchbase source. Otherwise it starts with **Custom**, **Search** and the **Ask AI** tag. Select **Save to Searchbase** when ready. Splunk checks supported SPL before saving. If the save is unconfirmed, retry to check the same search. The confirmation names the saved search. To find it in a workspace section, open **Add search** and enter the saved name with the default app filter selected. Select **Open in Searchbase** to view its **Basic Information**. To place a saved match, choose a workspace section and select **Add for me** for this browser or **Add for everyone** for the shared layout if you manage that workspace.

### Configure the Signal Rail

Use **Style** on the rail to choose a personal presentation. **Minimal Enterprise** uses neutral cards with full labels, values, categories, and explicit health badges. **Prism Pulse** uses a restrained angled critical panel, placing the first critical signal first while keeping the other signals in relative order. Its small trends use timestamped observations; unavailable trends remain marked as unavailable. Both layouts adapt to the rail's available width, using two rows when needed to keep labels readable. Rows, text size, density, speed, Pause, and Search controls remain available. Pause and Style float over the cards when you hover over the rail or focus it with the keyboard, without reserving an empty column; they stay visible while the style menu is open. On touch devices, these controls remain visible below the cards. A positive **Rail speed** moves Minimal Enterprise and Prism Pulse even when every signal fits. Set speed to **Static** to stop movement, or use **Pause** to inspect signals. Hovering over the rail or moving keyboard focus into it also pauses movement while you interact. With motion disabled, scroll horizontally if needed. Reduced-motion preferences disable automatic movement. Search shortcuts are visible and keyboard accessible. Existing Signal Orbit and Event Horizon selections now use Minimal Enterprise. Other style selections, One Cisco Glass, and the default style are unchanged.

The new styles draw trends only from real timestamped search observations, using up to the latest 60 samples. A headline-only search shows **No trend**; no synthetic trend is drawn. The halos and background lighting are decoration, not measurements or network links. Health labels use the existing search thresholds; **Watching** continues to indicate an unclassified or unavailable health state. The inline summary prioritizes critical signals, then warnings, then watching; hover over it for all health counts. These three styles use a dark presentation surface in either app appearance. Two-row and larger-text preferences can increase the rail height.

Signal Rail membership and order are shared workspace configuration. Speed, density, and KPI text size are per-user preferences. Signal Rail searches are prioritized during initial loading. The Agentic Security Operations Center workspace also avoids dispatching searches from collapsed sections and supports a personal one-to-four concurrent-search setting.

Workspace searches default to two simultaneous requests per page. When Splunk explicitly reports that search slots are exhausted, the page pauses new tile requests and retries with increasing, randomized delays, for at most four attempts per search. A server-provided retry delay is honored up to 30 seconds. If capacity remains unavailable, affected tiles show **search slots busy** instead of treating the rejection as an empty result. Wait for running searches to finish, then refresh. Other tabs and users share the server's limits; this page-level queue does not increase Splunk capacity or coordinate all sessions. Ask the administrator to review per-user, role and platform capacity for the expected simultaneous demo load.

### Explore the operational search library

Searchbase includes twelve additional searches for data quality, certificate lifecycle, MDS/SAN, and Hyperfabric. Search for **Networking Data**, **ISE - Repeated**, **Zeek - Observed Certificate**, **Zeek - Certificate Rotation**, **MDS**, or **Hyperfabric** in the catalogue. These searches do not add workspace tiles, schedule jobs, or enable collection automatically.

A second set adds twelve optional investigations. Search for **ASA and FTD**, **FMC - Observed NAT**, **FMC - Low-Activity**, **Duo - Repeated Denials**, **Duo - Push**, **CIM Authentication - Password Spray**, **IOS - Link State**, **IOS - Routing Adjacency**, **Catalyst Center - First Active Issues**, or **Cross-Vendor Traffic**.

- **Firewall operations:** Inspect explicit NAT/resource-limit messages, observed NAT tuple concentration, and rules seen in five or fewer connection records. These require the documented ASA/FTD syslog or FMC/eStreamer fields. Traffic records cannot identify never-used or shadowed rules, measure appliance capacity headroom, or justify removing a rule. Translation creation failures are not automatically pool exhaustion.
- **Identity sequences:** Find at least three Duo denials before success within ten minutes, five denied/fraud push events in a fifteen-minute bucket, or CIM authentication sources with at least ten failures across five users in fifteen minutes. These editable thresholds identify investigation candidates. Duo events are deduplicated by usable transaction ID or event hash, with conflicting identities excluded; equal timestamps do not establish earlier ordering. The password-spray search requires the CIM Authentication model and follows `scd_summariesonly`.
- **Change-impact candidates:** Review IOS link or BGP/OSPF messages within fifteen minutes after observed configuration activity, or first selected-window active Catalyst Center issues after administrative audit activity. Correlation requires the same reporting host; Catalyst Center also requires an exact device ID on both feeds. Repeated issue polls cannot create a new post-audit issue. Temporal association does not prove cause, disruption, or a successful change.
- **Cross-vendor and IPv6 visibility:** Compare observed IPv4/IPv6 record mix, IPv6-involved denied destinations, and address/decision field coverage across supported FTD/eStreamer, Palo Alto traffic, Zeek connection, and Zscaler ZIA feeds. Only explicit vendor actions establish allow/deny decisions; Zeek connection state and TCP reset alone do not. Unknown decisions and invalid addresses remain in coverage denominators. These are record counts, not unique sessions or comparable vendor traffic totals.

All twelve investigations return at most 1,000 groups, with `TotalGroups` and `RowsTruncated` indicating omitted groups. Use a finite window and start short on busy systems, especially for searches that order events. Streamstats history limits can undercount high-volume sequences. A no-observation result can reflect missing source fields, index routing, permissions, the data model, or unmet thresholds; it is not a healthy-state verdict. These additions do not change workspace layouts, schedules, index macros, or collection settings.

- **Data quality:** Compare event time with index time, inspect fifteen-minute feed bucket occupancy, or find repeated/conflicting ISE policy scalar values. Start raw-event delay searches with a short finite window on busy deployments. Bucket occupancy is not collector uptime, and completely unobserved feeds need an expected-source inventory to detect them.
- **Certificates:** Review expiry detail, lifecycle bands, and subjects with multiple fingerprints. Requires `zeek:x509` observations through `index_zeek`. Expiry is evaluated against the current clock; records without usable fingerprints are excluded, and missing or conflicting validity remains unknown. Multiple fingerprints suggest a rotation investigation, not proof of successful renewal or deployment.
- **MDS/SAN:** Review sampled transmit-wait and CPU/memory trends or repeated transmit wait of at least 10% in two fifteen-minute buckets. The editable 10% threshold is for investigation. Sampled bucket counts do not measure continuous congestion duration.
- **Hyperfabric:** Review observed port-rate trends, latest directional imbalance, and rate-field completeness. Rates are Mbps, not link utilization. Directional traffic can be normal. Missing directions remain unknown; valid zero rates mean idle only when both directions are present. Coverage includes observed counter identities, without assuming inventory IDs equal performance port indexes.

Table searches return at most 1,000 groups and expose `TotalGroups` and `RowsTruncated` where applicable. Empty output guidance does not establish that the environment is healthy. The existing index macros and the user's role determine which sources are visible.

### Explore multivendor networking searches {#multivendor-search-library}

The catalogue includes **80 optional multivendor searches**: twenty vendor-neutral investigations and six each for ten vendor ecosystems. In **Add search**, select **Entire catalogue**, enable **Show table searches** and **Show drill-down searches**, and search by the prefixes below. Review each entry's source contract and interpretation guidance in Searchbase before adding it to a workspace.

CrowdStrike connection, blocked-network and listener searches choose the first valid textual address matching the event's IPv4 or IPv6 family. Invalid or wrong-family aliases cannot hide a valid later address. Unspecified listener bind addresses (`0.0.0.0` and `::`) remain valid; raw integer-encoded addresses still require add-on normalization.

Port, HTTP response-code, byte-count and interface-counter measurements require whole numbers within the ranges documented in each search. Each alias is validated before fallback; a valid preferred value keeps precedence. Fractional timing and signal measurements remain valid. Invalid interface reset or uptime values remain unknown and contribute to `ContinuityUnverifiedIntervals`.

| Search prefix | Investigations and input requirements |
| --- | --- |
| **Network Essentials** (20) | Traffic/application records, explicit decisions, destination/port fan-out, remote-administration ports, durations, authentication outcomes/source diversity/method visibility, DNS outcomes/query types/latency, HTTP errors/cleartext destinations, intrusion actions, change failures, IPv6 decision visibility, and IF-MIB interface error rates. Nineteen use CIM tags and normalized fields; interface rates require flattened IF-MIB counter samples. No Cisco source or companion model is required. |
| **Palo Alto** (6) | Terminal application bytes, denied zone/rule boundaries, GlobalProtect failures, threat actions, terminal-session reasons and HA system messages. Requires the matching PAN traffic, GlobalProtect, threat and system feeds with their parsed fields. |
| **Fortinet** (6) | VDOM policy denials, VPN transition messages, SD-WAN probe measurements, IPS actions, configuration audit paths and reported application risk. Supports `fgt_*`, `fortinet_*` and `fortigate_*` traffic/event/UTM families; verify the names and fields used by the deployed add-on. |
| **Juniper / Aruba** (6) | Four **Juniper** searches inspect SRX denied/closed flows, BGP state messages and commit activity. Two **Aruba** searches inspect access-authentication failures and client SNR. Junos, Aruba/ClearPass authentication and flattened Central client metrics are separate contracts; Junos syslog alone does not provide Aruba client measurements. |
| **Arista** (6) | Interface error/discard/octet counter rates, latest observed interface state, BGP adjacency messages and LANZ queue measurements. Counter/state searches need flattened metric snapshots; LANZ needs an event exporter. EOS syslog alone does not supply these measurements. |
| **Check Point** (6) | Denied services, VPN failures, IPS signatures, policy-install audit messages, observed NAT pairs and rule-action inventory. Requires the chosen Log Exporter parser and the appropriate traffic, blade or management-audit fields. Both `cp_log:syslog` and legacy `cp_log` are recognized. The older Splunk Log Exporter add-on is archived; confirm a suitable ingestion/parser route for the deployment. |
| **F5** (6) | Pool-member monitor messages, HTTP response errors, ASM blocked violations, APM policy denials, TLS handshake failures and HA role messages. Requires the corresponding BIG-IP syslog, iRule, ASM or APM logging formats. |
| **Zscaler** (6) | ZIA HTTP errors and request/response sizes; ZPA server-setup measurements, user public-IP diversity, private-IP field visibility and double-encryption labels. Requires the selected NSS/LSS feeds and fields. Connection status and encryption labels do not independently establish policy allowance or end-to-end protection. |
| **Infoblox** (6) | NXDOMAIN and SERVFAIL evidence, threat-protection actions, query-name diversity, TXT/NULL activity and DHCPv4 NAK messages. Requires the corresponding DNS response, threat or DHCP feeds. Historical query-only DNS mappings cannot establish response outcomes. |
| **CrowdStrike** (6) | Process/destination context, blocked-network evidence, DNS-name diversity, IPv6 destinations, listener ports and containment completion activity. Requires the relevant Falcon FDR sensor event families; detections alone are insufficient. Process context uses agent plus stable sensor process identifiers and retains missing/conflicting rollup context. |
| **Microsoft Defender** (6) | Process network events, connection failures, Network Protection blocks, remote-administration ports, public-destination fan-out and remote-session process activity. Requires exported advanced-hunting events. Direct rows and nested `properties` fields are supported; Network Protection blocks can arrive in DeviceEvents rather than DeviceNetworkEvents. |

These searches use the existing network, firewall, security, F5 and Windows index macros. An administrator must include the actual source indexes in those scopes; adding a catalogue entry does not change routing, install an add-on, enable collection or grant access. CIM searches use event tags and field normalization without requiring accelerated data models.

For TXT/NULL investigations, `record_type` takes precedence because `query_type` can contain a DNS opcode such as Query; older resource-type mappings through `query_type` remain supported. DNS response-time investigations require an actual `response_time` measurement in seconds and a resolver. Query-only logs and TTL values cannot provide that measurement. Missing latency remains unknown rather than zero.

The **Intrusion Non-Blocking Action Evidence** investigation needs both `ids` and `attack` tags, a signature, and the CIM `allowed` action or a legacy alert/detected action. The label describes the reporting IDS action, not passage through every control or a successful exploit. Blocked, unknown and conflicting actions remain excluded. If an intrusion feed exists but its tags are absent, have the add-on owner check its eventtype source predicate, enabled tags and sharing in this app context. For any empty investigation, first verify the exact source family, then usable fields, then the documented conditions. An absent feed needs collection; a threshold-based investigation can correctly remain empty until its conditions occur. Keep controlled fixture checks separate from indexed vendor data and do not lower thresholds simply to populate a panel.

Start with a short, finite window on busy systems. Each search returns at most 1,000 groups and exposes `TotalGroups` and `RowsTruncated`. Missing/conflicting values remain unknown. Counts describe observations or explicitly labeled valid measurement intervals, rather than unique sessions, incidents, current states or outages. Counter rates require successive samples for the same device/interface; counter decreases, reported discontinuities/uptime decreases, missing/conflicting snapshots, intervals over one hour and counters beyond exact integer precision are excluded. `ContinuityUnverifiedIntervals` flags missing discontinuity/uptime context; a reset that occurs and recovers between observations can still affect rates. Rates are not link utilization or packet-loss percentages. LANZ queue and ZPA setup measurements retain source units where stated; verify exporter units before comparison.

The definitions do not automatically add tiles or schedule searches. The result cap bounds returned rows, not scanned events or grouping memory; qualify high-volume deployments using short representative windows. A tested query is not proof that a particular vendor feed is populated or fully qualified. True unused/shadowed-rule analysis and appliance capacity headroom still require configuration inventory and capacity counters.

### Where workspace settings are saved {#workspaces-where-settings-are-saved}

| Scope | What is saved | Location and behavior |
| --- | --- | --- |
| Shared workspace | Metadata, sections, header, map defaults, shared tile layout, shared additions, and Signal Rail membership | `local/insights_workspaces.conf`; visible to every viewer and preserved as local configuration during upgrades |
| Shared topology | Sites, links, telemetry bindings, map defaults, and shared section titles | `local/customer_topology.conf`; saved through the protected topology endpoint |
| Account preference | Signal Rail speed, density, and text size | `insights_workspace_preferences.conf` in the signed-in user's Splunk namespace, with browser storage only as a fallback when the endpoint is unavailable |
| App theme | Light or Dark | Saved for your account in this browser across all workspaces. Switching back to your Splunk theme clears the override. |
| Browser preference | Personal sections, tile order and count, hidden tiles, private additions, section presentation, chart display, map split and height, search concurrency, appearance, and last workspace | User-scoped browser local storage for the current account, workspace, browser profile, and Splunk Web origin; the last workspace also has a first-party cookie fallback |
| Current session | Focused section, active tile page, show-all state, and unsaved editor changes | Memory only; reloading the page discards these states |

Clearing browser storage can remove personal browser preferences and unpublished changes. It does not remove shared configuration files.

### Workspace permissions by role and capability {#workspaces-workspace-permissions-by-role-and-capability}

| Action | `user` or other role | `power` | Delegated custom role | `admin` or `sc_admin` |
| --- | --- | --- | --- | --- |
| Open workspaces and run permitted searches | Allowed | Allowed | Allowed | Allowed |
| Keep personal layout and display preferences | Allowed | Allowed | Allowed | Allowed |
| Create, edit, duplicate, or delete shared workspaces | Not allowed | Not allowed | Allowed | Allowed |
| Publish shared layouts, sections, and Signal Rail membership | Not allowed | Not allowed | Allowed | Allowed |
| Edit shared customer topology | Not allowed | Not allowed | Allowed | Allowed |
| Replace a factory tile's Searchbase or shared thresholds | Not allowed | Not allowed | Not allowed | Allowed |

The app grants `ssne_manage_insights_workspaces` to the exact `admin` and `sc_admin` roles by default. The built-in `user` and `power` roles do not receive it. Assign that capability to a custom role only when its members must manage shared workspaces and topology. `admin_all_objects` alone does not open Workspace Manager, and the delegated app capability does not permit factory `searchbase.conf` changes. If the current-user context cannot be read, the app denies shared and factory changes.

Workspace permission does not grant access to indexed data. Each viewer still needs the `search` capability, index permissions, data-model access, and knowledge object permissions required by the tile.

### Reset behavior

- **Reset tile** clears your personal overrides for the selected tile and restores its published settings.
- **Reset personal workspace** in **Configure tile** restores your tile, section, layout, map height, search concurrency, and Signal Rail settings to the workspace defaults.
- **Reset workspace to factory defaults** in **Dashboard controls** uses Splunk Enterprise 10.6 or later to restore the built-in workspace's published configuration and clears your personal workspace settings. Shared tile labels, mappings, thresholds, and search bindings also return to their packaged values. Other workspaces using those same tiles inherit these changes. Redundant local Searchbase visualization overrides are removed so future packaged defaults can take effect. Searchbase search definitions and organization-wide drilldowns keep their saved settings. Signal Rail items used by other workspaces also keep their saved settings.
- **Reset to defaults** in **Edit branding** restores the workspace title, subtitle, and logo for all viewers after confirmation.
- **Reset to factory** in the topology editor restores the packaged map for all viewers of that topology and keeps custom section titles. In **Health Monitoring**, **Factory reset** restores just the selected KPI's saved settings after confirmation.

## Site connectivity {#site-connectivity}

The topology editor controls the workspace map title, subtitle, center, zoom, sites, links, roles, circuit capacity, and telemetry bindings. Shared topology is saved in `local/customer_topology.conf` through a capability-protected endpoint.

1. Open a workspace that displays the map and open the topology editor.
2. Set the map title and subtitle.
3. Move the map to the intended center and zoom, then select **Use current view**, or enter the values directly.
4. Add or edit sites with explicit coordinates.
5. Add links and select the matching ThousandEyes agent-to-agent test when available.
6. Save the topology.

The editor first checks its offline city list. For an unmatched site, enter explicit coordinates. Customer site text is never sent to a public geocoder. A bound ThousandEyes test can retain its permalink or construct a link from the test and account IDs. Keep the Leaflet and active map-provider credits available through **Map credits**.

## Network service and catalogue investigations {#network-service-investigations}

Open **Secure Infrastructure > Service Investigations** to compare application transfers, explicit policy decisions, DNS NXDOMAIN responses, DNS response times, HTTP server errors and allowed remote administration traffic. The six tables use CIM-tagged data across vendors. Configure the corresponding add-ons, field extractions, tags, index routing and search permissions before using them.

Select **View results** in the table header and choose a search under **Investigation**. For IPv6 and interface evidence, use **Related investigations** above the tables. The selected search uses the same time range. Check the user, device and session identifiers before comparing results across sources. The app does not apply a row filter from one table to another.

In the original Network Service Investigations dashboard, use **Investigate** beside a table. **About** explains the data source and how to interpret the results. Select **Advanced time range** beside the **30d** shortcut to choose a custom range and span.

You can also use **View results** and **Diagnose** in these Command Centers.

- In **Zero Trust Access**, use **Overview** or **Authentication** for authentication and remote access details.
- In **Hybrid Mesh Firewalling**, open **Threat Detection** for NAT, firewall rule actions and threat evidence.
- In **Secure Infrastructure**, open **SD-WAN** for changes, probes, routing and interface details.

Start with a short time range on busy feeds. Service Investigations runs six panel searches. Choosing a related investigation runs one additional search at a time. The 1,000-row display limit does not limit the events Splunk scans or the memory it uses to aggregate them.

Missing observations can reflect absent sources, missing fields, permissions, routing, unmet conditions or the selected window. Check data coverage before interpreting an empty result as healthy. Record totals may overlap across feeds. Avoid adding them together to count unique sessions or incidents.

## Supporting assets {#lookups}

| Asset | Purpose |
| --- | --- |
| `default/searchbase.conf` | Authoritative catalogue of named searches, metadata, explanations, drilldowns, and visualization options |
| `default/insights_workspaces.conf` | Packaged workspace, layout, Signal Rail, and signal-item definitions |
| `local/insights_workspaces.conf` | Customer shared workspace and layout overrides |
| `local/customer_topology.conf` | Customer shared map, site, link, and topology settings |
| `site_topology_lookup.csv` | Catalyst Center site-name enrichment used by client and device panels |
| `scd_summariesonly` | Controls accelerated-summary behavior for eligible `tstats` searches |
| `spaces_hierarchy(1)` | Normalizes Cisco Spaces hierarchy fields |
| `dnac_site_normalize(1)` | Normalizes Catalyst Center site labels |

Searchbase definitions are app-managed factory content. Workspace managers choose and arrange those definitions but cannot rewrite factory searches unless they also have the required administrative access.

## Operations {#operations}

- Start investigations with a narrow time range and expand it only when required.
- Re-run Configure data after onboarding a source or moving Cisco data between indexes.
- Monitor acceleration health for data-model-backed searches.
- Use **Open in Search** to distinguish no matching events from missing fields, permissions, or collection.
- Test shared workspaces with representative user roles after permission or knowledge-object changes.
- Keep customer configuration in `local` and preserve it through the deployment process.
- Use the installed version and build shown in the app header when opening a support case.

### Plan search capacity for shared demos

Count active sessions and the searches they run together, rather than provisioned accounts. The workspace's two-request default applies to one page; other tabs, dashboards, and users can consume the same server resources. Review effective per-user limits, any enforced cumulative role limits, and overall stack capacity with the Splunk administrator before increasing quotas. Raising a quota does not add compute capacity.

For integrations that assign a demo account at launch, confirm whether the account is reserved exclusively for that session and when it can be reused. Sessions sharing a Splunk identity can compete against that identity's search limit. Do not assume that a large account pool provides an equal number of simultaneous search slots.

### Diagnose integrated sign-in and navigation

A SAML sign-in can succeed while additional Cisco Cloud Control identity or navigation requests fail. When reporting an integration issue, include the launch path, installed app version/build, account type and role, time of failure, and the failing service's status and error text. Compare the app with a standard Splunk page under the same login to help identify the affected component. Remove session tokens and credentials from any evidence you share.

Two dashboard notifications accompanied by `Module name "@emotion/is-prop-valid" has not been loaded yet` identify a dependency-loading race in the shared header, separate from identity or permissions failures. Version 1.0.80 starts Insights Workspace as a native React page before initializing Splunk navigation, avoiding the legacy Simple XML loader path. An earlier dependency bridge alone cannot guarantee ordering when the header is cached. After upgrading, reload the page and confirm the installed version/build. Other Splunk pages can still require a shared-header fix from the integration owner. Studio navigation HTTP 403, SCIM/CORS failures and token-exchange errors require separate integration investigation; the workspace change does not grant access to those services.

Ask the identity or integration owner to investigate token-exchange failures, service authorization errors, and cross-origin request failures. An app upgrade does not by itself change identity-provider settings, service permissions, browser cross-origin policy, or Splunk search quotas.

## Troubleshooting {#troubleshooting}

| Symptom | First checks |
| --- | --- |
| A panel is empty | Confirm the time range, run Configure data, verify the macro, then open the panel in Search. |
| A search is slow | Narrow broad macro definitions, shorten the time range, and inspect data-model acceleration. |
| A tile reports search slots busy | Wait for running searches to finish, then refresh. Reduce the personal simultaneous-search setting and close unused demo tabs. Ask the administrator to review search concurrency limits and stack capacity if this persists. |
| A tile reports search failed | Open the tile's search in Splunk Search and inspect its error, permissions, and required macros, lookups, models, or commands. A failed search is not an empty result. |
| Typing r or t in an embedded assistant refreshes the workspace or changes time | Confirm that version 1.0.70 or later is installed, refresh the page, and retest the actual assistant editor. If it persists, report the installed build and affected editor to the app owner. |
| Workspace r and t shortcuts do nothing after clicking the dashboard background | Upgrade to version 1.0.80 or later and refresh the page. In earlier versions, moving focus to a workspace control with Tab can restore the shortcuts. Shortcuts intentionally stay inactive while typing in an assistant or text field. |
| Splunk opens, but Cisco Cloud Control fails to load | Capture the failing request's status and error text without tokens. Compare a standard Splunk page under the same login and contact the identity or integration owner; successful SAML login does not confirm every connected service is available. |
| A CIM panel is empty | Confirm tags, event types, CIM index macros, model permissions, required fields, and acceleration. |
| A Cisco model search is empty | Confirm the companion app, model root and child datasets, source types, and model fields. |
| Setup discovery takes too long | Use a shorter representative range. CIM discovery reports each model independently and can be canceled without losing completed results. |
| Setup cannot finish | Return to Configure data after a failed routing scan, or choose Balanced mode when accelerated-only prerequisites are incomplete. |
| A workspace cannot be saved | Confirm `ssne_manage_insights_workspaces`, then inspect the bounded REST error returned by Splunk Enterprise. |
| A dashboard cannot be created | Read the error inside the Create dialog. For an existing dashboard ID, choose a different title or open the existing dashboard to edit it. If the request cannot be confirmed, check the library before retrying. |
| A dashboard was saved but sharing failed | Select **Open saved dashboard** and check the reported sharing error and your permissions before changing its sharing settings. |
| A personal layout disappeared | Check whether browser storage or cookies were cleared. Publish layouts that must be shared. |
| A duplicated workspace has unexpected content | Confirm the source workspace, shared layout, and Signal Rail before saving the copy. |
| Site names or links are missing | Verify topology configuration, coordinates, lookup data, ThousandEyes bindings, and data permissions. |
| A field projection changes search behavior | Open the search and disable search optimization for a pipeline affected by optimizer field pruning. |
| New JavaScript or dashboard definitions do not appear | Refresh Splunk Web. Ask the Splunk administrator whether the deployment process requires a restart after endpoint changes. |
| A new release has no Update link | Confirm the installed app version, **Check for Updates**, and the release's compatibility with your Splunk platform version. Ask your administrator to check Splunkbase connectivity and the app update-check interval. A release appearing on Splunkbase does not by itself confirm that the instance has discovered it. |
