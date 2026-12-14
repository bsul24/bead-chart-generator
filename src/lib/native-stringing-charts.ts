import { getChartLayoutError, getLabelConstraints, layoutChartGroups } from "./chart-layout";
import type { NativeArtwork } from "./native-artwork";
import type { NativeArtworkSettings } from "./native-artwork-settings";
import { deriveStringingSections } from "./stringing-sections";

type ArtworkRow = NativeArtwork["rows"][number];

function chartGroups(row: ArtworkRow, format: NativeArtworkSettings["row38Format"]) {
  const combined = row.rowNumber === 38 && format === "combined";
  const groups = [];
  for (let start = 0; start < row.groups.length;) {
    const first = row.groups[start];
    let end = start + 1;
    while (combined && end < row.groups.length && row.groups[end].beadLetter === first.beadLetter) end++;
    const beads = end === start + 1 ? first.beads : row.groups.slice(start, end).flatMap(group => group.beads);
    const suffix = !combined && first.role === "indicator-bead" ? "IB" : first.beadLetter ?? "";
    groups.push({
      id: beads[0].id, beads, beadLetter: first.beadLetter, fill: beads[0].fill,
      label: `(${beads.length})${suffix}`,
    });
    start = end;
  }
  return groups;
}

export function prepareNativeStringingCharts(artwork: NativeArtwork, format: NativeArtworkSettings["row38Format"]) {
  const rows = artwork.rows.map(row => ({ number: row.rowNumber, groups: chartGroups(row, format) }));
  return {
    rows,
    constraints: getLabelConstraints(rows, group => [group.label]),
    status: artwork.status,
    markerId: artwork.showFirstRowMarker ? artwork.firstRowMarkerId : undefined,
  };
}

export function deriveNativeStringingCharts(artwork: NativeArtwork, settings: NativeArtworkSettings) {
  return layoutNativeStringingCharts(prepareNativeStringingCharts(artwork, settings.row38Format), settings);
}

export function layoutNativeStringingCharts(
  { rows, constraints, status, markerId }: ReturnType<typeof prepareNativeStringingCharts>,
  settings: Pick<NativeArtworkSettings, "sectionSettings" | "chartLayout">,
) {
  const sections = deriveStringingSections(rows, settings.sectionSettings);
  if (!sections.ok) return { ...sections, field: "rowsPerSection" } as const;

  const error = getChartLayoutError(settings.chartLayout, constraints);
  if (error) return { ok: false, error: error.message, field: error.fields[0] } as const;

  const charts = sections.sections.map(section => ({
    number: section.number,
    status,
    markerId,
    layout: layoutChartGroups(section, settings.chartLayout, constraints.labelGutter, group => group.label),
  }));
  return { ok: true, charts } as const;
}

export type NativeStringingChartData = Extract<ReturnType<typeof deriveNativeStringingCharts>, { ok: true }>["charts"][number];
