import { createFetchInit } from "@splunk/splunk-utils/fetch";
import { parseWorkspaceVisualizations } from "@/common/config/workspaceVisualizations";

import {
  PACKAGED_WORKSPACE_FALLBACKS,
  createInsightsWorkspace,
  getWorkspaceSource,
  isWorkspaceId,
  isWorkspaceSectionId,
  isWorkspaceSourceId,
  type InsightsWorkspace,
  type SectionId,
  type WorkspaceDefinitionInput,
  type WorkspaceId,
} from "@/common/config/insightsWorkspaces";
import {
  getDefaultSignalTickerConfig,
  sanitizeSignalTickerConfig,
  sanitizeSignalTickerItem,
  type SignalTickerConfig,
  type SignalTickerItem,
} from "@/common/config/signalTicker";
import { normalizeSharedImageSource } from "@/common/lib/imageSource";

const APP_NAME = "splunk-cisco-dashboards";
export const INSIGHTS_WORKSPACES_CONF_BASENAME = "insights_workspaces";
const TILE_ID_PATTERN = /^[a-z0-9_]{1,128}$/;
const SEARCHBASE_ID_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,255}$/;

const WORKSPACE_STANZA_PREFIX = "workspace.";
const LAYOUT_STANZA_PREFIX = "layout.";
const SIGNAL_ITEM_STANZA_PREFIX = "signal_item.";
const SIGNAL_RAIL_STANZA_PREFIX = "signal_rail.";

const getWorkspaceSignalRailFallback = (
  workspace: InsightsWorkspace,
): SignalTickerConfig => {
  const templateWorkspaceId: WorkspaceId =
    workspace.sourceWorkspace === "agentic_soc"
      ? "agentic_security_operations_center"
      : workspace.sourceWorkspace;
  return getDefaultSignalTickerConfig(templateWorkspaceId);
};

export interface WorkspaceLayoutSection {
  tiles: string[];
  /** Per-tile defaults scoped to this workspace, below personal preferences. */
  vizOverrides?: Record<string, string>;
  visibleCount?: number;
  /** Searchbase stanza IDs intentionally added to this shared workspace section. */
  searchbaseAdditions?: string[];
}

export type WorkspaceLayoutConfig = Partial<
  Record<SectionId, WorkspaceLayoutSection>
>;

export interface InsightsWorkspaceBundle {
  workspaces: InsightsWorkspace[];
  layouts: Record<WorkspaceId, WorkspaceLayoutConfig>;
  signalRails: Record<WorkspaceId, SignalTickerConfig>;
}

interface ConfRestEntry {
  name?: string;
  content?: Record<string, unknown>;
}

const isInSplunkRuntime = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }
  const runtime = window as unknown as {
    __SPLUNK_RUNTIME__?: boolean;
    $C?: unknown;
  };
  if (runtime.__SPLUNK_RUNTIME__ === false) {
    return false;
  }
  if (runtime.__SPLUNK_RUNTIME__ === true) {
    return true;
  }
  return (
    Boolean(runtime.$C) ||
    Boolean(document.cookie?.includes("splunkweb_csrf_token"))
  );
};

const buildReadBaseUrl = (): string =>
  `/en-US/splunkd/__raw/servicesNS/-/${APP_NAME}/configs/conf-${INSIGHTS_WORKSPACES_CONF_BASENAME}`;

const buildMutationBaseUrl = (): string =>
  `/en-US/splunkd/__raw/servicesNS/nobody/${APP_NAME}/scd_insights_workspaces`;

const getCurrentUser = (): string => {
  if (typeof window === "undefined") {
    return "unknown";
  }
  const {$C} = (window as unknown as { $C?: Record<string, unknown> });
  const username = $C?.USERNAME;
  return typeof username === "string" && username.trim()
    ? username.trim()
    : "unknown";
};

const optionalString = (raw: unknown): string | undefined =>
  typeof raw === "string" && raw.trim() ? raw.trim() : undefined;

const optionalInt = (raw: unknown): number | undefined => {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  const parsed = Number.parseInt(String(raw), 10);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const optionalNumber = (raw: unknown): number | undefined => {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const readBoolean = (raw: unknown, fallback: boolean): boolean => {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (typeof raw === "number") {
    return raw !== 0;
  }
  if (typeof raw !== "string") {
    return fallback;
  }
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }
  return fallback;
};

const readMapPosition = (raw: unknown): "right" | "below" | "above" =>
  raw === "below" || raw === "above" ? raw : "right";

const readRegionalView = (raw: unknown): "map" | "table" =>
  raw === "table" ? "table" : "map";

const splitCsv = (raw: unknown): string[] => {
  const value = optionalString(raw);
  if (!value) {
    return [];
  }
  const seen = new Set<string>();
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => {
      if (!part || seen.has(part)) {
        return false;
      }
      seen.add(part);
      return true;
    });
};

const splitTiles = (raw: unknown): string[] =>
  splitCsv(raw).filter((tileId) => TILE_ID_PATTERN.test(tileId));

const splitSearchbaseAdditions = (raw: unknown): string[] => {
  const values = Array.isArray(raw) ? raw : splitCsv(raw);
  const seen = new Set<string>();
  return values
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((searchbaseId) => {
      if (
        !SEARCHBASE_ID_PATTERN.test(searchbaseId) ||
        seen.has(searchbaseId)
      ) {
        return false;
      }
      seen.add(searchbaseId);
      return true;
    });
};

const fallbackSignalRails = (
  workspaces: readonly InsightsWorkspace[],
): Record<WorkspaceId, SignalTickerConfig> =>
  Object.fromEntries(
    workspaces.map((workspace) => [
      workspace.id,
      getWorkspaceSignalRailFallback(workspace),
    ]),
  );

const parseSignalItemEntries = (
  entries: readonly ConfRestEntry[],
): Map<string, SignalTickerItem> => {
  const items = new Map<string, SignalTickerItem>();
  for (const entry of entries) {
    const {name} = entry;
    if (
      typeof name !== "string" ||
      !name.startsWith(SIGNAL_ITEM_STANZA_PREFIX)
    ) {
      continue;
    }
    const id = name.slice(SIGNAL_ITEM_STANZA_PREFIX.length);
    const content = entry.content ?? {};
    const item = sanitizeSignalTickerItem({
      id,
      searchName: content.search_name,
      label: content.label,
      valueField: content.value_field,
      thresholdWarning: optionalNumber(content.threshold_warning),
      thresholdCritical: optionalNumber(content.threshold_critical),
      thresholdDirection: content.threshold_direction,
      thresholdUnit: content.threshold_unit,
    });
    if (item) {items.set(item.id, item);}
  }
  return items;
};

const parseSignalRailEntries = (
  entries: readonly ConfRestEntry[],
  workspaces: readonly InsightsWorkspace[],
): Record<WorkspaceId, SignalTickerConfig> => {
  const signalRails = fallbackSignalRails(workspaces);
  const workspaceIds = new Set(workspaces.map((workspace) => workspace.id));
  const itemsById = parseSignalItemEntries(entries);

  for (const entry of entries) {
    const {name} = entry;
    if (
      typeof name !== "string" ||
      !name.startsWith(SIGNAL_RAIL_STANZA_PREFIX)
    ) {
      continue;
    }
    const workspaceId = name.slice(SIGNAL_RAIL_STANZA_PREFIX.length);
    if (!isWorkspaceId(workspaceId) || !workspaceIds.has(workspaceId)) {
        continue;
    }

    const fallback =
      signalRails[workspaceId] ?? getDefaultSignalTickerConfig(workspaceId);
    const content = entry.content ?? {};
    const configuredItems = splitCsv(content.items)
      .map((itemId) => itemsById.get(itemId))
      .filter((item): item is SignalTickerItem => Boolean(item))
      .map((item) => ({ ...item }));
    const hasItemsField = typeof content.items === "string";
    const rows = optionalInt(content.rows);
    const parsed = sanitizeSignalTickerConfig({
      enabled: readBoolean(content.enabled, fallback.enabled),
      showPriorityDrilldown: readBoolean(
        content.show_priority_drilldown,
        fallback.showPriorityDrilldown,
      ),
      rows: rows === 1 || rows === 2 ? rows : fallback.rows,
      speed: optionalNumber(content.speed) ?? fallback.speed,
      density:
        content.density === "compact" || content.density === "comfortable"
          ? content.density
          : fallback.density,
      fontSize:
        content.font_size === "small" ||
        content.font_size === "standard" ||
        content.font_size === "large"
          ? content.font_size
          : fallback.fontSize,
      items: hasItemsField ? configuredItems : fallback.items,
    });
    if (parsed) {signalRails[workspaceId] = parsed;}
  }

  return signalRails;
};

const extractErrorMessage = async (
  response: Response,
  fallback: string,
): Promise<string> => {
  try {
    const body = (await response.json()) as {
      messages?: Array<{ text?: string }>;
    };
    const detail = Array.isArray(body.messages)
      ? body.messages
          .map((message) =>
            typeof message?.text === "string" ? message.text : "",
          )
          .filter(Boolean)
          .join("; ")
      : "";
    return detail
      ? `${fallback}: ${detail}`
      : `${fallback}: HTTP ${response.status}`;
  } catch {
    return `${fallback}: HTTP ${response.status}`;
  }
};

const parseWorkspaceEntry = (
  entry: ConfRestEntry,
): InsightsWorkspace | null => {
  const stanzaName = entry.name;
  if (
    typeof stanzaName !== "string" ||
    !stanzaName.startsWith(WORKSPACE_STANZA_PREFIX)
  ) {
    return null;
  }
  const id = stanzaName.slice(WORKSPACE_STANZA_PREFIX.length);
  if (!isWorkspaceId(id)) {
    return null;
  }

  const content = entry.content ?? {};
  const sourceWorkspace = content.source_workspace;
  if (!isWorkspaceSourceId(sourceWorkspace)) {
    return null;
  }
  const source = getWorkspaceSource(sourceWorkspace);
  const sourceSectionIds = new Set(
    source.sections.map((section) => section.id),
  );
  const sectionIds = splitCsv(content.sections).filter(
    (sectionId): sectionId is SectionId =>
      isWorkspaceSectionId(sectionId) && sourceSectionIds.has(sectionId),
  );
  const defaultVisibleSections = splitCsv(
    content.default_visible_sections,
  ).filter(
    (sectionId): sectionId is SectionId =>
      isWorkspaceSectionId(sectionId) &&
      (sectionIds.length === 0 || sectionIds.includes(sectionId)),
  );

  return createInsightsWorkspace({
    id,
    label: optionalString(content.label) ?? id,
    sourceWorkspace,
    sectionIds: sectionIds.length > 0 ? sectionIds : undefined,
    defaultVisibleSections:
      defaultVisibleSections.length > 0 ? defaultVisibleSections : undefined,
    maxVisibleSections: optionalInt(content.max_visible_sections),
    minTileCount: optionalInt(content.min_tile_count),
    maxTileCount: optionalInt(content.max_tile_count),
    fallbackTileCount: optionalInt(content.default_tile_count),
    headerTitle: optionalString(content.header_title),
    headerSubtitle: optionalString(content.header_subtitle),
    defaultLogoSrc: normalizeSharedImageSource(content.default_logo_src),
    hideDefaultLogo: readBoolean(content.hide_default_logo, false),
    legacyViewNames: splitCsv(content.legacy_view_names),
    isBuiltIn: readBoolean(content.is_builtin, false),
    enabled: readBoolean(content.enabled, true),
    sortOrder: optionalInt(content.sort_order),
    mapVisible: readBoolean(content.map_visible, true),
    mapPosition: readMapPosition(content.map_position),
    regionalView: readRegionalView(content.regional_view),
  });
};

export const parseInsightsWorkspaceEntries = (
  entries: readonly ConfRestEntry[],
): InsightsWorkspaceBundle => {
  const workspaces = entries
    .map(parseWorkspaceEntry)
    .filter((workspace): workspace is InsightsWorkspace => Boolean(workspace))
    .filter((workspace) => workspace.enabled)
    .sort(
      (left, right) =>
        left.sortOrder - right.sortOrder ||
        left.label.localeCompare(right.label),
    );
  const effectiveWorkspaces =
    workspaces.length > 0 ? workspaces : [...PACKAGED_WORKSPACE_FALLBACKS];
  const workspaceById = new Map(
    effectiveWorkspaces.map((workspace) => [workspace.id, workspace]),
  );
  const layouts: Record<WorkspaceId, WorkspaceLayoutConfig> = {};

  for (const entry of entries) {
    const stanzaName = entry.name;
    if (
      typeof stanzaName !== "string" ||
      !stanzaName.startsWith(LAYOUT_STANZA_PREFIX)
    ) {
      continue;
    }
    const rest = stanzaName.slice(LAYOUT_STANZA_PREFIX.length);
    const separator = rest.indexOf(".");
    if (separator <= 0) {
        continue;
    }
    const workspaceId = rest.slice(0, separator);
    const sectionId = rest.slice(separator + 1);
    const workspace = workspaceById.get(workspaceId);
    if (!workspace || !isWorkspaceSectionId(sectionId)) {
        continue;
    }
    if (!workspace.sections.some((section) => section.id === sectionId))
      {continue;}
    const content = entry.content ?? {};
    const visibleCount = optionalInt(content.visible_count);
    const config = layouts[workspaceId] ?? {};
    config[sectionId] = {
      tiles: splitTiles(content.tiles),
      vizOverrides: parseWorkspaceVisualizations(content.viz_overrides),
      searchbaseAdditions: splitSearchbaseAdditions(
        content.searchbase_additions,
      ),
      visibleCount:
        visibleCount !== undefined
          ? Math.min(Math.max(visibleCount, 1), workspace.maxTileCount)
          : undefined,
    };
    layouts[workspaceId] = config;
  }

  return {
    workspaces: effectiveWorkspaces,
    layouts,
    signalRails: parseSignalRailEntries(entries, effectiveWorkspaces),
  };
};

const loadWorkspaceEntries = async (): Promise<ConfRestEntry[]> => {
  const response = await fetch(
    `${buildReadBaseUrl()}?output_mode=json&count=0`,
    {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) {
    throw new Error(
      await extractErrorMessage(response, "Couldn't load Insights workspaces"),
    );
  }
  const json = (await response.json()) as { entry?: ConfRestEntry[] };
  if (!Array.isArray(json.entry)) {
    throw new Error("Invalid Insights workspace configuration.");
  }
  return json.entry;
};

export const loadInsightsWorkspaces =
  async (): Promise<InsightsWorkspaceBundle> => {
    if (!isInSplunkRuntime()) {
      const workspaces = [...PACKAGED_WORKSPACE_FALLBACKS];
      return {
        workspaces,
        layouts: {},
        signalRails: fallbackSignalRails(workspaces),
      };
    }

    return parseInsightsWorkspaceEntries(await loadWorkspaceEntries());
  };

const workspaceStanzaName = (workspaceId: WorkspaceId): string =>
  `${WORKSPACE_STANZA_PREFIX}${workspaceId}`;

const layoutStanzaName = (
  workspaceId: WorkspaceId,
  sectionId: SectionId,
): string => `${LAYOUT_STANZA_PREFIX}${workspaceId}.${sectionId}`;

const signalRailStanzaName = (workspaceId: WorkspaceId): string =>
  `${SIGNAL_RAIL_STANZA_PREFIX}${workspaceId}`;

const signalItemStanzaName = (itemId: string): string =>
  `${SIGNAL_ITEM_STANZA_PREFIX}${itemId}`;

const signalItemFields = (item: SignalTickerItem): Record<string, string> => {
  const fields: Record<string, string> = {
    search_name: item.searchName,
  };
  if (item.label) {fields.label = item.label;}
  if (item.valueField) {fields.value_field = item.valueField;}
  if (item.thresholdWarning !== undefined) {
    fields.threshold_warning = String(item.thresholdWarning);
  }
  if (item.thresholdCritical !== undefined) {
    fields.threshold_critical = String(item.thresholdCritical);
  }
  if (item.thresholdDirection) {
    fields.threshold_direction = item.thresholdDirection;
  }
  if (item.thresholdUnit) {fields.threshold_unit = item.thresholdUnit;}
  return fields;
};

const upsertStanza = async (
  stanzaName: string,
  fields: Record<string, string>,
): Promise<void> => {
  if (!isInSplunkRuntime()) {
    return;
  }
  const body = new URLSearchParams({
    ...fields,
    updated_at: new Date().toISOString(),
    updated_by: getCurrentUser(),
    output_mode: "json",
  });
  const updateUrl = `${buildMutationBaseUrl()}/${encodeURIComponent(stanzaName)}`;
  const response = await fetch(
    updateUrl,
    createFetchInit({
      method: "POST",
      body: body.toString(),
      headers: { Accept: "application/json" },
    }),
  );
  if (response.ok) {
    return;
  }

  if (response.status === 404) {
    const createBody = new URLSearchParams(body);
    createBody.set("name", stanzaName);
    const createResponse = await fetch(
      buildMutationBaseUrl(),
      createFetchInit({
        method: "POST",
        body: createBody.toString(),
        headers: { Accept: "application/json" },
      }),
    );
    if (createResponse.ok) {
        return;
    }
    throw new Error(
      await extractErrorMessage(
        createResponse,
        `Couldn't create Insights workspace stanza "${stanzaName}"`,
      ),
    );
  }

  throw new Error(
    await extractErrorMessage(
      response,
      `Couldn't update Insights workspace stanza "${stanzaName}"`,
    ),
  );
};

const deleteStanza = async (stanzaName: string): Promise<void> => {
  if (!isInSplunkRuntime()) {
    return;
  }
  const response = await fetch(
    `${buildMutationBaseUrl()}/${encodeURIComponent(stanzaName)}?output_mode=json`,
    createFetchInit({
      method: "DELETE",
      headers: { Accept: "application/json" },
    }),
  );
  if (response.ok || response.status === 404) {
    return;
  }
  throw new Error(
    await extractErrorMessage(
      response,
      `Couldn't delete Insights workspace stanza "${stanzaName}"`,
    ),
  );
};

const workspaceFields = (
  workspace: InsightsWorkspace,
): Record<string, string> => ({
  label: workspace.label,
  source_workspace: workspace.sourceWorkspace,
  sections: workspace.sections.map((section) => section.id).join(","),
  default_visible_sections: workspace.defaultVisibleSections.join(","),
  max_visible_sections: String(workspace.maxVisibleSections),
  min_tile_count: String(workspace.minTileCount),
  max_tile_count: String(workspace.maxTileCount),
  default_tile_count: String(workspace.fallbackTileCount),
  header_title: workspace.headerTitle ?? "",
  header_subtitle: workspace.headerSubtitle ?? "",
  default_logo_src: normalizeSharedImageSource(workspace.defaultLogoSrc) ?? "",
  hide_default_logo: workspace.hideDefaultLogo ? "1" : "0",
  legacy_view_names: workspace.legacyViewNames.join(","),
  is_builtin: workspace.isBuiltIn ? "1" : "0",
  enabled: workspace.enabled ? "1" : "0",
  sort_order: String(workspace.sortOrder),
  map_visible: workspace.mapVisible ? "1" : "0",
  map_position: workspace.mapPosition,
  regional_view: workspace.regionalView,
});

export class InsightsWorkspaceConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InsightsWorkspaceConflictError";
  }
}

const workspaceDefinitionsEqual = (
  left: InsightsWorkspace,
  right: InsightsWorkspace,
): boolean =>
  JSON.stringify(workspaceFields(left)) ===
  JSON.stringify(workspaceFields(right));

const normalizedLayoutSection = (
  section?: WorkspaceLayoutSection,
): WorkspaceLayoutSection | null =>
  section
    ? {
        tiles: [...section.tiles],
        vizOverrides: parseWorkspaceVisualizations(section.vizOverrides),
        visibleCount: section.visibleCount,
        searchbaseAdditions: splitSearchbaseAdditions(
          section.searchbaseAdditions,
        ),
      }
    : null;

const layoutSectionsEqual = (
  left?: WorkspaceLayoutSection,
  right?: WorkspaceLayoutSection,
): boolean =>
  JSON.stringify(normalizedLayoutSection(left)) ===
  JSON.stringify(normalizedLayoutSection(right));

const assertWorkspaceIsCurrent = async (
  expectedWorkspace: InsightsWorkspace,
): Promise<void> => {
  if (!isInSplunkRuntime()) {
    return;
  }
  const latest = await loadInsightsWorkspaces();
  const current = latest.workspaces.find(
    (workspace) => workspace.id === expectedWorkspace.id,
  );
  if (!current || !workspaceDefinitionsEqual(current, expectedWorkspace)) {
    throw new InsightsWorkspaceConflictError(
      "This workspace changed after you opened the editor. Reload the page and review the latest version before saving.",
    );
  }
};

const assertLayoutIsCurrent = async (
  workspace: InsightsWorkspace,
  layout: WorkspaceLayoutConfig,
  expectedLayout: WorkspaceLayoutConfig,
): Promise<void> => {
  if (!isInSplunkRuntime()) {
    return;
  }
  const latest = await loadInsightsWorkspaces();
  const currentLayout = latest.layouts[workspace.id] ?? {};
  for (const section of workspace.sections) {
    if (!layout[section.id]) {
        continue;
    }
    if (
      !layoutSectionsEqual(
        currentLayout[section.id],
        expectedLayout[section.id],
      )
    ) {
      throw new InsightsWorkspaceConflictError(
        `The shared ${section.title} layout changed after this page loaded. Reload and review the latest version before publishing.`,
      );
    }
  }
};

export const saveInsightsWorkspace = async (
  input: WorkspaceDefinitionInput,
  layout?: WorkspaceLayoutConfig,
  expectedWorkspace?: InsightsWorkspace,
  signalRail?: SignalTickerConfig,
): Promise<InsightsWorkspace> => {
  if (!isWorkspaceId(input.id)) {
    throw new Error(
      "Workspace ID must start with a letter and contain only lowercase letters, numbers, and underscores.",
    );
  }
  const workspace = createInsightsWorkspace(input);
  if (expectedWorkspace) {await assertWorkspaceIsCurrent(expectedWorkspace);}
  await upsertStanza(
    workspaceStanzaName(workspace.id),
    workspaceFields(workspace),
  );
  if (layout) {await saveWorkspaceLayout(workspace, layout);}
  if (signalRail) {await saveWorkspaceSignalRail(workspace, signalRail);}
  return workspace;
};

export const saveWorkspaceSignalRail = async (
  workspace: InsightsWorkspace,
  config: SignalTickerConfig,
): Promise<void> => {
  const sanitized = sanitizeSignalTickerConfig(config);
  if (!sanitized) {
    throw new Error("Signal Rail configuration is invalid.");
  }
  for (const item of sanitized.items) {
    // eslint-disable-next-line no-await-in-loop -- Apply workspace changes in order and stop on the first failed write.
    await upsertStanza(signalItemStanzaName(item.id), signalItemFields(item));
  }
  await upsertStanza(signalRailStanzaName(workspace.id), {
    enabled: sanitized.enabled ? "1" : "0",
    show_priority_drilldown: sanitized.showPriorityDrilldown ? "1" : "0",
    rows: String(sanitized.rows),
    speed: String(sanitized.speed),
    density: sanitized.density,
    font_size: sanitized.fontSize,
    items: sanitized.items.map((item) => item.id).join(","),
  });
};

export const saveWorkspaceLayout = async (
  workspace: InsightsWorkspace,
  layout: WorkspaceLayoutConfig,
  expectedLayout?: WorkspaceLayoutConfig,
): Promise<void> => {
  if (!isInSplunkRuntime()) {
    return;
  }
  if (expectedLayout) {
    await assertLayoutIsCurrent(workspace, layout, expectedLayout);
  }
  for (const section of workspace.sections) {
    const sectionConfig = layout[section.id];
    if (!sectionConfig) {
        continue;
    }
    // eslint-disable-next-line no-await-in-loop -- Apply workspace changes in order and stop on the first failed write.
    await upsertStanza(layoutStanzaName(workspace.id, section.id), {
      viz_overrides: JSON.stringify(parseWorkspaceVisualizations(sectionConfig.vizOverrides)),
      tiles: sectionConfig.tiles
        .filter((tileId) => TILE_ID_PATTERN.test(tileId))
        .join(","),
      searchbase_additions: splitSearchbaseAdditions(
        sectionConfig.searchbaseAdditions,
      ).join(","),
      visible_count: String(
        Math.min(
          Math.max(sectionConfig.visibleCount ?? sectionConfig.tiles.length, 1),
          workspace.maxTileCount,
        ),
      ),
    });
  }
};

export const deleteInsightsWorkspace = async (
  workspace: InsightsWorkspace,
): Promise<void> => {
  if (workspace.isBuiltIn) {
    throw new Error("Built-in workspaces cannot be deleted.");
  }
  await assertWorkspaceIsCurrent(workspace);
  await Promise.all(
    [
      ...workspace.sections.map((section) =>
        deleteStanza(layoutStanzaName(workspace.id, section.id)),
      ),
      deleteStanza(signalRailStanzaName(workspace.id)),
    ],
  );
  await deleteStanza(workspaceStanzaName(workspace.id));
};

/**
 * Remove app-local overrides for one packaged workspace so Splunk's merged
 * configuration immediately falls back to default/insights_workspaces.conf.
 * This is intentionally unavailable for custom workspaces because they have
 * no packaged definition to restore.
 */
export const resetBuiltInInsightsWorkspace = async (
  workspace: InsightsWorkspace,
): Promise<void> => {
  const packagedWorkspace = PACKAGED_WORKSPACE_FALLBACKS.find(
    (candidate) => candidate.id === workspace.id && candidate.isBuiltIn,
  );
  if (!packagedWorkspace) {
    throw new Error(
      "Only built-in workspaces can be reset to packaged defaults.",
    );
  }

  if (!isInSplunkRuntime()) {
    return;
  }
  const entries = await loadWorkspaceEntries();
  const layoutPrefix = `${LAYOUT_STANZA_PREFIX}${workspace.id}.`;
  const layouts = new Set(packagedWorkspace.sections.map((section) =>
    layoutStanzaName(packagedWorkspace.id, section.id),
  ));
  const railName = signalRailStanzaName(workspace.id);
  const itemsUsedElsewhere = new Set<string>();
  for (const { name, content } of entries) {
    if (typeof name !== "string") {
        continue;
    }
    if (name.startsWith(layoutPrefix) && /^[a-z][a-z0-9_]{0,63}$/.test(name.slice(layoutPrefix.length))) {
      layouts.add(name);
    }
    if (name.startsWith(SIGNAL_RAIL_STANZA_PREFIX) && name !== railName) {
      for (const id of splitCsv(content?.items)) {itemsUsedElsewhere.add(id);}
    }
  }
  for (const other of PACKAGED_WORKSPACE_FALLBACKS) {
    if (other.id === workspace.id) {
        continue;
    }
    for (const { id } of getDefaultSignalTickerConfig(other.id).items) {
      itemsUsedElsewhere.add(id);
    }
  }

  const packagedSignalItemIds = getDefaultSignalTickerConfig(packagedWorkspace.id)
    .items.map(({ id }) => id);
  await deleteStanza(railName);
  for (const id of packagedSignalItemIds) {
    if (/^[a-z][a-z0-9_]{0,127}$/.test(id) && !itemsUsedElsewhere.has(id)) {
      // eslint-disable-next-line no-await-in-loop -- Apply workspace changes in order and stop on the first failed write.
      await deleteStanza(signalItemStanzaName(id));
    }
  }
  // eslint-disable-next-line no-await-in-loop -- Apply workspace changes in order and stop on the first failed write.
  for (const name of layouts) {await deleteStanza(name);}
  await deleteStanza(workspaceStanzaName(workspace.id));
};
