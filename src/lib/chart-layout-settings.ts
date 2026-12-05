export type ChartLayoutSettings = Readonly<{
  groupWidth: number;
  groupHeight: number;
  groupLabelFontSize: number;
  groupGap: number;
  continuationGap: number;
  rowGap: number;
  margin: number;
}>;

export const defaultChartLayoutSettings: ChartLayoutSettings = {
  groupWidth: 49,
  groupHeight: 33,
  groupLabelFontSize: 13,
  groupGap: 5,
  continuationGap: 5,
  rowGap: 17,
  margin: 6,
};

export const chartConfig = {
  width: 776,
  groupRadius: 5,
  groupLabelPadding: 4,
  groupLabelVerticalPadding: 3,
  minimumFittedFontSize: 9,
  fontFamily: "Arial, sans-serif",
  fixedLabelFontSize: 13,
  labelGutter: 67,
  rowLabelGap: 8,
  firstLineOffset: 23,
  startCueOffset: 7,
  minimumArrowSpan: 110,
  startLabelSpace: 66,
  arrowheadSize: 4,
  arrowStrokeWidth: 1.6,
  endCueOffset: 12,
  endCueHeight: 8,
} as const;

export function getGroupsPerLine({ groupWidth, groupGap, margin }: ChartLayoutSettings) {
  const availableWidth = chartConfig.width - 2 * margin - chartConfig.labelGutter;
  return Math.floor((availableWidth + groupGap) / (groupWidth + groupGap));
}

export const chartLayoutFields = [
  { key: "groupWidth", label: "Bead Group width", min: 30, max: 703 },
  { key: "groupHeight", label: "Bead Group height", min: 18, max: 96 },
  { key: "groupLabelFontSize", label: "Bead Group label font size", min: 10, max: 28 },
  { key: "groupGap", label: "Horizontal group gap", min: 3, max: 72 },
  { key: "continuationGap", label: "Continuation line gap", min: 3, max: 72 },
  { key: "rowGap", label: "Crochet Row gap", min: 4, max: 96 },
  { key: "margin", label: "Outer margin", min: 3, max: 299 },
] as const satisfies readonly { key: keyof ChartLayoutSettings; label: string; min: number; max: number }[];
