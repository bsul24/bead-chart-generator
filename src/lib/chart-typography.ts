// Conservative advances for Arial Bold and its metric-compatible Liberation Sans fallback.
// Hundredths of an em keep integer control boundaries stable.
const advances = {
  "(": 35, ")": 35,
  A: 74, B: 74, C: 74, D: 74, E: 69, F: 63, G: 80, H: 74, I: 29,
  J: 57, K: 74, L: 63, M: 85, N: 74, O: 80, P: 69, Q: 80, R: 74,
  S: 69, T: 63, U: 74, V: 69, W: 97, X: 69, Y: 69, Z: 63,
} as const;

// Ink envelope relative to the alphabetic baseline, in ems.
const labelAscent = 0.76;
const labelDescent = 0.24;

export const chartTypography = {
  fontFamily: "Arial, sans-serif",
  beadGroupWeight: 700,
  fixedLabelFontSize: 13,
  beadGroupHeightEm: labelAscent + labelDescent,
  beadGroupBaselineOffsetEm: (labelAscent - labelDescent) / 2,
} as const;

export const beadGroupClearance = {
  maxOutlineInset: 2,
  horizontalTextGap: 2,
  verticalTextGap: 1,
} as const;

export function getLabelAdvance(label: string) {
  // The formatter emits uppercase letters, parentheses, and decimal digits.
  return [...label].reduce((width, character) => width + (advances[character as keyof typeof advances] ?? 57), 0);
}

export function getRequiredLabelSpace(advance: number, fontSize: number) {
  const { maxOutlineInset, horizontalTextGap, verticalTextGap } = beadGroupClearance;
  return {
    width: Math.ceil(advance * fontSize / 100) + 2 * (maxOutlineInset + horizontalTextGap),
    height: Math.ceil(chartTypography.beadGroupHeightEm * fontSize) + 2 * (maxOutlineInset + verticalTextGap),
  };
}
