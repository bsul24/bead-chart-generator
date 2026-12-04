import type { StringingSection } from "./stringing-sections";

export const chartDimensions = {
  blocksPerLine: 13,
  blockWidth: 49,
  blockHeight: 33,
  blockRadius: 5,
  blockLabelPadding: 4,
  fontSize: 13,
  blockGap: 5,
  rowGap: 17,
  labelGutter: 67,
  padding: 6,
  firstLineTop: 29,
  startCueY: 13,
  minimumArrowSpan: 110,
  startLabelSpace: 66,
  arrowheadSize: 4,
  arrowStrokeWidth: 1.6,
  endCueOffset: 12,
  endCueHeight: 8,
  rowLabelGap: 8,
} as const;

export function layoutStringingChart(section: StringingSection) {
  const { blocksPerLine, blockWidth, blockHeight, blockGap, rowGap, labelGutter, padding, firstLineTop } =
    chartDimensions;
  const groupLeft = padding + labelGutter;
  let y = firstLineTop;
  let bottom = y;
  let lastGroupRight = groupLeft;
  let right = groupLeft + chartDimensions.minimumArrowSpan;

  const rows = section.rows.map((row) => {
    const lines = [];
    for (let start = 0; start < row.groups.length; start += blocksPerLine) {
      const groups = row.groups.slice(start, start + blocksPerLine).map((group, index) => ({
        group,
        x: groupLeft + index * (blockWidth + blockGap),
      }));
      lines.push({ y, groups });
      bottom = y + blockHeight;
      lastGroupRight = groupLeft + groups.length * (blockWidth + blockGap) - blockGap;
      right = Math.max(right, lastGroupRight);
      y += blockHeight + blockGap;
    }
    y += rowGap - blockGap;
    return { number: row.number, lines };
  });

  const endY = bottom + chartDimensions.endCueOffset;
  return {
    rows,
    width: right + padding,
    height: endY + chartDimensions.endCueHeight + padding,
    rowLabelX: groupLeft - chartDimensions.rowLabelGap,
    start: {
      x: groupLeft,
      y: chartDimensions.startCueY,
      arrowStartX: groupLeft + chartDimensions.startLabelSpace,
      arrowEndX: right,
    },
    end: { x: lastGroupRight, y: endY },
  };
}
