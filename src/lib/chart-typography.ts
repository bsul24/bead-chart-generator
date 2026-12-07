// Roboto Bold 700 at normal width, measured from the bundled face (2048 units/em).
// Chart text disables kerning so the shaped advances match this table.
const unitsPerEm = 2048;
const advances: Readonly<Record<string, number>> = {
  "(": 716, ")": 719,
  A: 1376, B: 1307, C: 1340, D: 1331, E: 1152, F: 1124, G: 1396, H: 1446, I: 599,
  J: 1144, K: 1302, L: 1108, M: 1793, N: 1445, O: 1412, P: 1320, Q: 1412, R: 1312,
  S: 1261, T: 1269, U: 1350, V: 1338, W: 1792, X: 1300, Y: 1268, Z: 1243,
};
const digitAdvance = 1175;
// K has the largest ink overhang (just over 14 units). Reserve it on both sides.
const overhang = 15;
const boldAscent = 1618;
const boldDescent = 457;
const regularAscent = 1536;
const regularDescent = 20;

export const chartTypography = {
  fontFamily: "ChartRoboto",
  beadGroupWeight: 700,
  fixedLabelWeight: 400,
  fixedLabelFontSize: 15,
  fixedLabelBaselineOffsetEm: (regularAscent - regularDescent) / (2 * unitsPerEm),
  beadGroupBaselineOffsetEm: (boldAscent - boldDescent) / (2 * unitsPerEm),
} as const;

export const beadGroupClearance = {
  maxOutlineInset: 2,
  horizontalTextGap: 2,
  verticalTextGap: 1,
} as const;

export function getRowLabelWidth(rowNumber: number) {
  // Roboto Regular advances for "Row " and each decimal digit.
  return (4477 + String(rowNumber).length * 1151) * chartTypography.fixedLabelFontSize / unitsPerEm;
}

export function getLabelAdvance(label: string) {
  return [...label].reduce((width, character) => width + (advances[character] ?? digitAdvance), 0);
}

export function getRequiredLabelSpace(advance: number, fontSize: number) {
  const { maxOutlineInset, horizontalTextGap, verticalTextGap } = beadGroupClearance;
  return {
    width: Math.ceil((advance + 2 * overhang) * fontSize / unitsPerEm)
      + 2 * (maxOutlineInset + horizontalTextGap),
    height: Math.ceil((boldAscent + boldDescent) * fontSize / unitsPerEm)
      + 2 * (maxOutlineInset + verticalTextGap),
  };
}
