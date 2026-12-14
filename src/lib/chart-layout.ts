import type { BeadGroup } from "../types/pattern";
import { formatBeadGroupLabel } from "./bead-group-label";
import {
  chartConfig,
  chartLayoutFields,
  defaultChartLayoutSettings,
  getGroupsPerLine,
  isChartLayoutFieldValue,
  type ChartLayoutSettings,
} from "./chart-layout-settings";
import { getLabelAdvance, getRequiredLabelSpace, getRowLabelWidth } from "./chart-typography";
import type { StringingSection } from "./stringing-sections";

type LabelConstraint = { label: string; rowNumber: number; advance: number };

export type PatternLabelConstraints = { widestLabel?: LabelConstraint; labelGutter: number };

function getLabelGutter(rows: readonly { number: number }[]) {
  const lastRow = rows.reduce((highest, row) => Math.max(highest, row.number), 0);
  return Math.max(chartConfig.labelGutter, Math.ceil(getRowLabelWidth(lastRow) + chartConfig.rowLabelGap));
}

export function getPatternLabelConstraints(
  rows: readonly { number: number; groups: readonly BeadGroup[] }[],
): PatternLabelConstraints {
  return getLabelConstraints(rows, group => {
    const ordinary = formatBeadGroupLabel(group);
    const indicator = formatBeadGroupLabel(group, group.color);
    return ordinary === indicator ? [ordinary] : [ordinary, indicator];
  });
}

type ChartRow<Group> = { number: number; groups: readonly Group[] };

export function getLabelConstraints<Group>(
  rows: readonly ChartRow<Group>[],
  labelsFor: (group: Group) => readonly string[],
): PatternLabelConstraints {
  let widestLabel: LabelConstraint | undefined;
  for (const row of rows) {
    for (const group of row.groups) {
      for (const label of labelsFor(group)) {
        const advance = getLabelAdvance(label);
        if (!widestLabel || advance > widestLabel.advance) {
          widestLabel = { label, rowNumber: row.number, advance };
        }
      }
    }
  }
  return { widestLabel, labelGutter: getLabelGutter(rows) };
}

type ChartLayoutError = {
  fields: readonly (keyof ChartLayoutSettings)[];
  message: string;
};

export function getChartLayoutError(
  settings: ChartLayoutSettings,
  { widestLabel, labelGutter }: PatternLabelConstraints,
): ChartLayoutError | undefined {
  for (const field of chartLayoutFields) {
    const { key, label, min, max } = field;
    if (!isChartLayoutFieldValue(settings[key], field)) {
      return { fields: [key], message: `${label} must be a whole number from ${min} to ${max}.` };
    }
  }

  const { rowGap, continuationGap, groupWidth, groupHeight, groupLabelFontSize } = settings;
  if (getGroupsPerLine(settings, labelGutter) < 1) {
    return {
      fields: ["groupWidth", "margin"],
      message: "Reduce the Bead Group width or outer margin so at least one whole Bead Group fits.",
    };
  }
  if (rowGap <= continuationGap) {
    return {
      fields: ["rowGap", "continuationGap"],
      message: "The Crochet Row gap must be greater than the continuation line gap.",
    };
  }

  const required = getRequiredLabelSpace(widestLabel?.advance ?? 0, groupLabelFontSize);
  if (groupHeight < required.height) {
    return {
      fields: ["groupHeight", "groupLabelFontSize"],
      message: `Reduce the label font size or increase the Bead Group height to at least ${required.height}.`,
    };
  }
  if (widestLabel && groupWidth < required.width) {
    return {
      fields: ["groupWidth", "groupLabelFontSize"],
      message: `Reduce the label font size or increase the Bead Group width to at least ${required.width} for ${widestLabel.label} in Crochet Row ${widestLabel.rowNumber}.`,
    };
  }
}

export function getPermittedLayoutRange(
  settings: ChartLayoutSettings,
  key: keyof ChartLayoutSettings,
  constraints: PatternLabelConstraints,
) {
  let min = settings[key];
  let max = settings[key];

  // Walk from the applied value so every integer a slider can select is valid.
  while (!getChartLayoutError({ ...settings, [key]: min - 1 }, constraints)) min--;
  while (!getChartLayoutError({ ...settings, [key]: max + 1 }, constraints)) max++;

  return { min, max };
}

export function getRecoveryLayoutRange(settings: ChartLayoutSettings, key: keyof ChartLayoutSettings, constraints: PatternLabelConstraints) {
  const field = chartLayoutFields.find(field => field.key === key);
  if (!field) return;
  for (let value = field.min; value <= field.max; value++) {
    const candidate = { ...settings, [key]: value };
    if (!getChartLayoutError(candidate, constraints)) return getPermittedLayoutRange(candidate, key, constraints);
  }
}

export function layoutStringingChart(
  section: StringingSection,
  settings: ChartLayoutSettings = defaultChartLayoutSettings,
  indicatorBeadLetter?: string,
  labelGutter = getLabelGutter(section.rows),
) {
  return layoutChartGroups(section, settings, labelGutter, group => formatBeadGroupLabel(group, indicatorBeadLetter));
}

export function layoutChartGroups<Group>(
  section: StringingSection<ChartRow<Group>>,
  settings: ChartLayoutSettings,
  labelGutter: number,
  labelFor: (group: Group) => string,
) {
  const { groupWidth, groupHeight, groupGap, continuationGap, rowGap, margin } = settings;
  const groupsPerLine = getGroupsPerLine(settings, labelGutter);
  if (groupsPerLine < 1) throw new RangeError("A whole Bead Group must fit in the Stringing Chart.");

  const groupLeft = margin + labelGutter;
  let y = margin + chartConfig.firstLineOffset;
  let bottom = y;
  let lastGroupRight = groupLeft;
  let right = groupLeft + chartConfig.minimumArrowSpan;

  const rows = section.rows.map((row) => {
    const lines = [];
    for (let start = 0; start < row.groups.length; start += groupsPerLine) {
      const groups = row.groups.slice(start, start + groupsPerLine).map((group, index) => ({
        group,
        label: labelFor(group),
        position: start + index + 1,
        x: groupLeft + index * (groupWidth + groupGap),
      }));
      lines.push({ y, groups });
      bottom = y + groupHeight;
      lastGroupRight = groupLeft + groups.length * (groupWidth + groupGap) - groupGap;
      right = Math.max(right, lastGroupRight);
      y += groupHeight + continuationGap;
    }
    y += rowGap - continuationGap;
    return { number: row.number, lines };
  });

  const endY = bottom + chartConfig.endCueOffset;
  return {
    rows,
    settings,
    width: chartConfig.width,
    height: endY + chartConfig.endCueHeight + margin,
    rowLabelX: groupLeft - chartConfig.rowLabelGap,
    start: {
      x: groupLeft,
      y: margin + chartConfig.startCueOffset,
      arrowStartX: groupLeft + chartConfig.startLabelSpace,
      arrowEndX: Math.min(right, chartConfig.width - margin - chartConfig.arrowStrokeWidth / 2),
    },
    end: { x: lastGroupRight, y: endY },
  };
}
