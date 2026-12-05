import { formatBeadGroupLabel } from "./bead-group-label";
import {
  chartConfig,
  chartLayoutFields,
  defaultChartLayoutSettings,
  getGroupsPerLine,
  type ChartLayoutSettings,
} from "./chart-layout-settings";
import type { StringingSection } from "./stringing-sections";

// Conservative Arial bold advances in ems keep fitting independent of the browser.
function labelCharacterWidth(character: string) {
  if (/^[0-9]$/.test(character)) return 0.625;
  return character === "I" || character === "(" || character === ")" ? 0.375 : 0.98;
}

function groupLabelWidth(label: string) {
  return [...label].reduce((width, character) => width + labelCharacterWidth(character), 0);
}

function fitGroupLabel(label: string, { groupWidth, groupLabelFontSize }: ChartLayoutSettings) {
  const innerWidth = groupWidth - 2 * chartConfig.groupLabelPadding;
  const fontSize = Math.min(groupLabelFontSize, Math.floor(innerWidth / groupLabelWidth(label)));
  const minimum = chartConfig.minimumFittedFontSize;
  if (fontSize >= minimum) return { fontSize, lines: [label] };

  const lines: string[] = [];
  let line = "";
  let width = 0;
  for (const character of label) {
    const advance = labelCharacterWidth(character) * minimum;
    if (line && width + advance > innerWidth) {
      lines.push(line);
      line = "";
      width = 0;
    }
    line += character;
    width += advance;
  }
  lines.push(line);
  return { fontSize: minimum, lines };
}

type ChartLayoutError = {
  fields: readonly (keyof ChartLayoutSettings)[];
  message: string;
};

// Validate against the widest ordinary label and both Indicator Bead Group labels.
// Applied settings remain valid when the Pattern or the designation changes.
const layoutValidationLabels = [
  formatBeadGroupLabel({ count: Number.MAX_SAFE_INTEGER, color: "W" }),
  ...[2, 6].map((count) => formatBeadGroupLabel({ count, color: "A" }, "A")),
];

export function getChartLayoutError(settings: ChartLayoutSettings): ChartLayoutError | undefined {
  for (const { key, label, min, max } of chartLayoutFields) {
    const value = settings[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      return { fields: [key], message: `${label} must be a whole number from ${min} to ${max}.` };
    }
  }

  const { rowGap, continuationGap, groupHeight, groupLabelFontSize } = settings;
  if (getGroupsPerLine(settings) < 1) {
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

  // Leave room for up to 2 units of inset Outline and keep text clear of the border.
  const labelHeight = groupHeight - 2 * chartConfig.groupLabelVerticalPadding;
  if (groupLabelFontSize > labelHeight) {
    return {
      fields: ["groupHeight", "groupLabelFontSize"],
      message: "Reduce the label font size or increase the Bead Group height so labels fit.",
    };
  }
  if (layoutValidationLabels.some((label) => {
    const fitted = fitGroupLabel(label, settings);
    return fitted.lines.length * fitted.fontSize > labelHeight;
  })) {
    return {
      fields: ["groupWidth", "groupHeight"],
      message: "Increase the Bead Group width or height to make room for long count labels.",
    };
  }
}

export function getPermittedLayoutRange(settings: ChartLayoutSettings, key: keyof ChartLayoutSettings) {
  let min = settings[key];
  let max = settings[key];

  // Walk from the applied value so every integer a slider can select is valid.
  while (!getChartLayoutError({ ...settings, [key]: min - 1 })) min--;
  while (!getChartLayoutError({ ...settings, [key]: max + 1 })) max++;

  return { min, max };
}

export function layoutStringingChart(
  section: StringingSection,
  settings: ChartLayoutSettings = defaultChartLayoutSettings,
  indicatorBeadLetter?: string,
) {
  const { groupWidth, groupHeight, groupGap, continuationGap, rowGap, margin } = settings;
  const groupsPerLine = getGroupsPerLine(settings);
  if (groupsPerLine < 1) throw new RangeError("A whole Bead Group must fit in the Stringing Chart.");

  const groupLeft = margin + chartConfig.labelGutter;
  let y = margin + chartConfig.firstLineOffset;
  let bottom = y;
  let lastGroupRight = groupLeft;
  let right = groupLeft + chartConfig.minimumArrowSpan;

  const rows = section.rows.map((row) => {
    const lines = [];
    for (let start = 0; start < row.groups.length; start += groupsPerLine) {
      const groups = row.groups.slice(start, start + groupsPerLine).map((group, index) => ({
        group,
        label: fitGroupLabel(formatBeadGroupLabel(group, indicatorBeadLetter), settings),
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
