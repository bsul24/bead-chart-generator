import { getChartLayoutError, type PatternLabelConstraints } from "./chart-layout";
import { getAvailableGroupWidth, minimumBeadGroupLabelFontSize, type ChartLayoutSettings } from "./chart-layout-settings";
import { getRequiredLabelSpace } from "./chart-typography";

type LayoutRecovery =
  | { kind: "suggestion"; settings: ChartLayoutSettings }
  | { kind: "conflict"; message: string };

export type ChartLayoutChoice = {
  preferred: ChartLayoutSettings;
  recovery?: LayoutRecovery;
};

export function resolveChartLayout(
  preferred: ChartLayoutSettings,
  constraints: PatternLabelConstraints,
  requested = preferred,
): ChartLayoutChoice {
  const error = getChartLayoutError(requested, constraints);
  if (!error) return { preferred: requested };

  for (let size = requested.groupLabelFontSize - 1; size >= minimumBeadGroupLabelFontSize; size--) {
    const settings = { ...requested, groupLabelFontSize: size };
    if (!getChartLayoutError(settings, constraints)) {
      return { preferred, recovery: { kind: "suggestion", settings } };
    }
  }

  const { widestLabel, labelGutter } = constraints;
  if (widestLabel) {
    // Try the preferred size first, keeping the other layout settings intact.
    for (let size = requested.groupLabelFontSize; size >= minimumBeadGroupLabelFontSize; size--) {
      const { width } = getRequiredLabelSpace(widestLabel.advance, size);
      const settings = {
        ...requested,
        groupWidth: Math.max(requested.groupWidth, width),
        groupLabelFontSize: size,
      };
      if (!getChartLayoutError(settings, constraints)) {
        return { preferred, recovery: { kind: "suggestion", settings } };
      }
    }

    const { width } = getRequiredLabelSpace(widestLabel.advance, minimumBeadGroupLabelFontSize);
    const available = getAvailableGroupWidth(requested.margin, labelGutter);
    if (width > available) {
      return {
        preferred,
        recovery: {
          kind: "conflict",
          message: `${widestLabel.label} in Crochet Row ${widestLabel.rowNumber} needs a Bead Group at least ${width} units wide at the minimum readable size. Reduce the outer margin to make room for wider Bead Groups.`,
        },
      };
    }
  }

  return { preferred, recovery: { kind: "conflict", message: error.message } };
}
