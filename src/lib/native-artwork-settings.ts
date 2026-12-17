import { getChartLayoutError } from "./chart-layout";
import { chartConfig, chartLayoutFields, defaultChartLayoutSettings, type ChartLayoutSettings } from "./chart-layout-settings";
import { defaultSectionSettings, getRowsPerSectionError, type SectionSettings } from "./stringing-sections";

export type NativeArtworkSettings = Readonly<{
  visualPreview: Readonly<{
    beadWidth: number;
    beadHeight: number;
    showColumnRulers: boolean;
  }>;
  row38Format: "combined" | "broken-out";
  chartLayout: ChartLayoutSettings;
  sectionSettings: Readonly<SectionSettings>;
}>;

// Round-four C in docs/prototypes/native-artwork-45.md.
const columnPitch = 10;
const rowPitch = 11;
const stagger = columnPitch / 3;
export const visualPreviewLayout = { columnPitch, rowPitch, stagger, rotation: 31.2, radius: 0.75 } as const;
export const defaultBeadFace = { beadWidth: 8.43364, beadHeight: 12.74252 } as const;
const angle = visualPreviewLayout.rotation * Math.PI / 180;
const cos = Math.cos(angle);
const sin = Math.sin(angle);

export function createDefaultNativeArtworkSettings(): NativeArtworkSettings {
  return {
    visualPreview: { ...defaultBeadFace, showColumnRulers: true },
    row38Format: "combined",
    chartLayout: { ...defaultChartLayoutSettings },
    sectionSettings: { ...defaultSectionSettings },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function invalidVisualPreviewDimension(width: number, height: number) {
  if (!(width >= 8 && width < columnPitch * cos)) return "beadWidth";
  // An overlapping width projection limits how tall the face can be.
  // If even the shortest face would overlap, the width must come down.
  let heightLimit = 15;
  for (const dx of [-2 * stagger, stagger]) {
    if (Math.abs(dx * cos + rowPitch * sin) <= width) {
      heightLimit = Math.min(heightLimit, rowPitch * cos - dx * sin);
    }
  }
  if (heightLimit <= 10) return "beadWidth";
  if (!(height >= 10 && height < heightLimit)) return "beadHeight";
}

export function readVisualPreviewSettings(visualPreview: unknown): NativeArtworkSettings["visualPreview"] {
  if (!isRecord(visualPreview)) throw new Error("The Pattern artwork settings need Visual Preview settings.");
  const { beadWidth, beadHeight, showColumnRulers } = visualPreview;
  if (typeof beadWidth !== "number" || typeof beadHeight !== "number" ||
      invalidVisualPreviewDimension(beadWidth, beadHeight) || typeof showColumnRulers !== "boolean") {
    throw new Error("The Pattern artwork settings have invalid Visual Preview dimensions or rulers.");
  }
  return { beadWidth, beadHeight, showColumnRulers };
}

export function readNativeArtworkSettings(value: unknown): NativeArtworkSettings {
  if (!isRecord(value)) throw new Error("The Pattern artwork settings are invalid.");
  const { row38Format, chartLayout, sectionSettings } = value;
  const visualPreview = readVisualPreviewSettings(value.visualPreview);
  if (row38Format !== "combined" && row38Format !== "broken-out") {
    throw new Error("The Pattern artwork settings have an invalid Row 38 format.");
  }
  if (!isRecord(chartLayout)) throw new Error("The Pattern artwork settings need Chart Layout Settings.");
  const layout = Object.fromEntries(chartLayoutFields.map(({ key }) => [key, chartLayout[key]])) as ChartLayoutSettings;
  // Native Bead Group label fit depends on the renderer's Row 38 format and groups.
  if (getChartLayoutError(layout, { labelGutter: chartConfig.labelGutter })) {
    throw new Error("The Pattern artwork settings have invalid Chart Layout Settings.");
  }
  if (!isRecord(sectionSettings) || typeof sectionSettings.rowsPerSection !== "number" ||
      getRowsPerSectionError(sectionSettings.rowsPerSection) || typeof sectionSettings.mergeFinalPartialSection !== "boolean") {
    throw new Error("The Pattern artwork settings have invalid Stringing Section settings.");
  }
  return {
    visualPreview,
    row38Format,
    chartLayout: layout,
    sectionSettings: {
      rowsPerSection: sectionSettings.rowsPerSection,
      mergeFinalPartialSection: sectionSettings.mergeFinalPartialSection,
    },
  };
}

export function sameNativeArtworkSettings(a: NativeArtworkSettings, b: NativeArtworkSettings) {
  return a === b || (
    a.visualPreview.beadWidth === b.visualPreview.beadWidth &&
    a.visualPreview.beadHeight === b.visualPreview.beadHeight &&
    a.visualPreview.showColumnRulers === b.visualPreview.showColumnRulers &&
    a.row38Format === b.row38Format &&
    a.sectionSettings.rowsPerSection === b.sectionSettings.rowsPerSection &&
    a.sectionSettings.mergeFinalPartialSection === b.sectionSettings.mergeFinalPartialSection &&
    chartLayoutFields.every(({ key }) => a.chartLayout[key] === b.chartLayout[key])
  );
}
