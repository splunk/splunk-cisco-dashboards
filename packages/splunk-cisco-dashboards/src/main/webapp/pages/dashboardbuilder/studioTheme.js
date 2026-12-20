import { isEqual } from "lodash-es";
import { hasPackagedStudioPalette } from "@/common/config/managedStudioViews";
import { LIGHT_SAFE_SERIES_COLORS } from "@/common/theme/c3VisualizationPalette";

// The shipped Studio stories have explicit dark canvas, card and text paints.
// Studio themes its own controls, but leaves those paints alone.
const canvasColors = new Set(["#0f1117", "#0b1118"]);
const lightColors = new Map(Object.entries({
  ...LIGHT_SAFE_SERIES_COLORS,
  "#0f1117": "#f4f7fa",
  "#0b1118": "#f4f7fa",
  "#131a23": "#ffffff",
  "#1c2738": "#e7eef5",
  "#ecf0f5": "#172638",
  "#a6adb6": "#475a6b",
  "#8c98a4": "#516577",
  "#8a9099": "#516577",
  "rgba(15,17,23,0.78)": "rgba(255,255,255,0.92)",
  "rgba(100,158,245,0.28)": "rgba(29,101,181,0.32)",
  // Additional series in the native Studio categorical palette.
  "#e44273": "#c63563",
  "#3abdfa": "#007ba8",
  "#0d8e97": "#07777e",
  "#e2a811": "#936900",
  "#9b5ff4": "#7841c8",
  "#a9afda": "#666da3",
  "#d8580f": "#b9480b",
  "#f88ddc": "#b63796",
  "#159352": "#137c47",
  "#9abe2d": "#638100",
  "#6574f3": "#515ecf",
  "#ff9297": "#d04450",
  "#d14baf": "#ad378f",
  "#24c4c9": "#008184",
  "#bb6e04": "#a35e00",
  "#6ec641": "#41810e",
  "#777daf": "#646a9a",
  "#ff9755": "#bb520a",
  "#698c07": "#5d7905",
  "#c69fff": "#8754bc",
  "#16a34a": "#127c40",
  "#0891b2": "#067a96",
}));

function lightPaint(value) {
  if (typeof value !== "string") {return value;}
  return lightColors.get(value.toLowerCase()) ?? value;
}

function mapFields(object, original, map) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) =>
    [key, map(value, original?.[key], key)]));
}

// Only touch color slots. In particular, never walk SPL, input tokens, links,
// arbitrary strings, or Markdown looking for things that resemble colors.
function mapOptions(options, original, paint) {
  return mapFields(options, original, (value, before, key) => {
    if (key === "tableFormat" && value) {return mapOptions(value, before, paint);}
    if (key === "layers" && Array.isArray(value)) {
      return value.map((layer, i) => mapOptions(layer, before?.[i], paint));
    }
    if (key === "seriesColorsByField" && value && typeof value === "object") {
      return mapFields(value, before, paint);
    }
    if (/Colors?$/.test(key)) {
      return Array.isArray(value)
        ? value.map((color, i) => paint(color, before?.[i]))
        : paint(value, before);
    }
    return value;
  });
}

function mapPaints(definition, original, paint, presentation) {
  const mapItem = (item, before) => {
    if (!item) {return item;}
    const result = { ...item };
    if (item.options) {result.options = mapOptions(item.options, before?.options, paint);}
    if (item.context) {
      result.context = mapFields(item.context, before?.context, (ranges, prior, key) => {
        if (!/color/i.test(key) || !Array.isArray(ranges)) {return ranges;}
        return ranges.map((range, i) => (typeof range?.value === "string"
          ? { ...range, value: paint(range.value, prior?.[i]?.value) }
          : range));
      });
    }
    return result;
  };
  const layout = mapItem(definition.layout, original.layout);
  if (layout?.layoutDefinitions) {
    // Studio upgrades legacy single layouts when loading them into the editor.
    const previous = original.layout?.layoutDefinitions ?? { layout_1: original.layout };
    layout.layoutDefinitions = mapFields(layout.layoutDefinitions, previous, mapItem);
  }
  const result = { ...definition, layout };
  if (definition.visualizations) {
    result.visualizations = mapFields(definition.visualizations, original.visualizations, (item, previous) => {
      if (previous || !presentation) {return mapItem(item, previous);}
      // Studio regenerates both panel and data source IDs when duplicating.
      // Compare the binding slots with their IDs removed. Keep every other
      // property for comparison so a new panel with a similar color is safe.
      const comparable = (panel) => ({
        ...panel, dataSources: Object.keys(panel?.dataSources ?? {}).sort(),
      });
      const candidate = comparable(item);
      const match = Object.keys(presentation.visualizations ?? {}).find(
        (id) => isEqual(comparable(presentation.visualizations[id]), candidate),
      );
      return match ? mapItem(item, original.visualizations[match]) : item;
    });
  }
  return result;
}

const identity = (value) => value;

/** Translate the shipped palette for display only. Keep authored colors on
 * save, export and clone unless the user actually changed that paint. */
export function createStudioPresentation(source, scheme, viewName, app) {
  const layouts = Object.values(source?.layout?.layoutDefinitions ?? {});
  if (!layouts.length) {layouts.push(source?.layout);}
  if (scheme !== "light" || !hasPackagedStudioPalette(viewName, app) || !layouts.every((layout) =>
    canvasColors.has(layout?.options?.backgroundColor?.toLowerCase?.()))) {
    return { definition: source, authoredDefinition: identity };
  }
  const definition = mapPaints(source, source, lightPaint);
  return {
    definition,
    authoredDefinition: (edited) => mapPaints(edited, source, (color, original) =>
      (color === lightPaint(original) ? original : color), definition),
  };
}

// Studio mounts initialDefinition once. Keep that source across saves even
// after adding a tab or editing a canvas, while tracking the latest saved
// definition separately for dirty checks and source editing.
export function recordStudioSave(previous, definition, label, description) {
  return {
    ...previous,
    mountedData: previous.mountedData ?? previous.data,
    data: JSON.stringify(definition),
    label,
    description,
  };
}

// A Command Center carries the time selection into the original Studio view.
// It must never become the saved default just because someone opened that link.
export function withCommandCenterTime(presentation, params) {
  const { definition, authoredDefinition } = presentation;
  const entry = Object.entries(definition?.inputs ?? {}).find(([, input]) => input.options?.token === "time_tok");
  const earliest = params.get("form.time_tok.earliest");
  const latest = params.get("form.time_tok.latest");
  const safeTime = (value) => value && /^[a-z0-9@._:+\-*/ ]{1,128}$/i.test(value);
  if (!entry || !safeTime(earliest) || !safeTime(latest)) {return presentation;}
  const [id, input] = entry;
  const initial = [earliest, latest, "auto"].join(",");
  const withRange = (source, defaultValue) => {
    const current = source.inputs[id];
    const updated = { ...current, options: { ...current.options, defaultValue } };
    return { ...source, inputs: { ...source.inputs, [id]: updated } };
  };
  return {
    definition: withRange(definition, initial),
    authoredDefinition: (edited) => authoredDefinition(
      edited?.inputs?.[id]?.options?.defaultValue === initial
        ? withRange(edited, input.options.defaultValue) : edited,
    ),
  };
}
