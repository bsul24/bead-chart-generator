import type { BeadGroupOutlines } from "./bead-group-outlines";
import { getPatternLabelConstraints } from "./chart-layout";
import { resolveChartLayout, type ChartLayoutChoice } from "./chart-layout-recovery";
import {
  chartLayoutFields, defaultChartLayoutSettings, isChartLayoutFieldValue, type ChartLayoutSettings,
} from "./chart-layout-settings";
import { normalizeHexColor } from "./hex-color";
import { parsePattern } from "./parser";
import type { PatternImportState } from "./pattern-import";
import { getRowsPerSectionError, type SectionSettings } from "./stringing-sections";
import { getBeadLetters } from "./swatches";

const draftKey = "bead-chart-generator:draft";
const draftVersion = 1;

export type WorkspaceDraft = PatternImportState & {
  source: string;
  outlines: BeadGroupOutlines;
  layout: ChartLayoutChoice;
  grouping: SectionSettings;
};

function orderByKey(values: Readonly<Partial<Record<string, string>>>) {
  return Object.fromEntries(Object.keys(values).sort().map((key) => [key, values[key]]));
}

export function serializeDraft({ source, error, lastImport, outlines, layout, grouping }: WorkspaceDraft): string {
  // Reconciliation can rebuild the same customizations in a different order.
  return JSON.stringify({
    version: draftVersion,
    source,
    rejected: Boolean(error),
    accepted: lastImport && {
      source: lastImport.source,
      swatches: orderByKey(lastImport.pattern.colors),
      outlines: orderByKey(outlines),
      indicatorBeadLetter: lastImport.indicatorBeadLetter,
    },
    grouping,
    layout: Object.fromEntries(chartLayoutFields.map(({ key }) => [key, layout.preferred[key]])),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringMap(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === "string");
}

function isLayout(value: unknown): value is ChartLayoutSettings {
  return isRecord(value) && chartLayoutFields.every((field) => isChartLayoutFieldValue(value[field.key], field));
}

function restoreAcceptedImport(value: unknown): Pick<WorkspaceDraft, "lastImport" | "outlines"> {
  if (value === undefined) return { outlines: {} };
  if (!isRecord(value) || typeof value.source !== "string" ||
      !isStringMap(value.swatches) || !isStringMap(value.outlines)) {
    throw new Error("Invalid saved import.");
  }

  const { source, swatches, indicatorBeadLetter } = value;
  const result = parsePattern(source);
  if (!result.ok) throw new Error("The saved Pattern could not be imported.");

  const { pattern, swatchWarning } = result;
  const letters = new Set(getBeadLetters(pattern.rows));
  if (Object.keys(swatches).some((letter) => !letters.has(letter)) ||
      (indicatorBeadLetter !== undefined &&
        (typeof indicatorBeadLetter !== "string" || !letters.has(indicatorBeadLetter)))) {
    throw new Error("Invalid saved Bead Letter.");
  }

  const groupIds = new Set(pattern.rows.flatMap((row) => row.groups.map(({ id }) => id)));
  const outlines: BeadGroupOutlines = {};
  for (const [id, input] of Object.entries(value.outlines)) {
    const color = normalizeHexColor(input);
    if (!groupIds.has(id) || !color) throw new Error("Invalid saved Outline.");
    outlines[id] = color;
  }

  return {
    lastImport: { source, pattern: { ...pattern, colors: swatches }, swatchWarning, indicatorBeadLetter },
    outlines,
  };
}

export function restoreDraft(serialized: string): WorkspaceDraft {
  const saved: unknown = JSON.parse(serialized);
  if (!isRecord(saved) || saved.version !== draftVersion ||
      typeof saved.source !== "string" || typeof saved.rejected !== "boolean") {
    throw new Error("Invalid saved draft.");
  }

  const { source, rejected, grouping } = saved;
  if (!isRecord(grouping) || typeof grouping.rowsPerSection !== "number" ||
      getRowsPerSectionError(grouping.rowsPerSection) || typeof grouping.mergeFinalPartialSection !== "boolean") {
    throw new Error("Invalid saved grouping preferences.");
  }

  const preferred = saved.layout === undefined ? defaultChartLayoutSettings : saved.layout;
  if (!isLayout(preferred)) throw new Error("Invalid saved layout preferences.");

  const { lastImport, outlines } = restoreAcceptedImport(saved.accepted);
  const attempted = rejected ? parsePattern(source) : undefined;
  return {
    source,
    error: attempted?.ok === false ? attempted.error : undefined,
    lastImport,
    outlines,
    grouping: { rowsPerSection: grouping.rowsPerSection, mergeFinalPartialSection: grouping.mergeFinalPartialSection },
    layout: lastImport
      ? resolveChartLayout(preferred, getPatternLabelConstraints(lastImport.pattern.rows))
      : { preferred },
  };
}

export function readDraft(): { draft?: WorkspaceDraft; blocked: boolean } {
  try {
    const saved = window.localStorage.getItem(draftKey);
    return { draft: saved === null ? undefined : restoreDraft(saved), blocked: false };
  } catch {
    return { blocked: true };
  }
}

export function writeDraft(serialized: string): boolean {
  try {
    window.localStorage.setItem(draftKey, serialized);
    return true;
  } catch {
    return false;
  }
}
