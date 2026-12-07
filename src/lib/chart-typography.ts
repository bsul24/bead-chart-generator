import glyphData from "./chart-glyphs.generated.json";

type ChartGlyph = { advance: number; path: string };
type ChartFace = { unitsPerEm: number; glyphs: Readonly<Partial<Record<string, ChartGlyph>>> };

export const chartGlyphFaces: Readonly<Record<400 | 700, ChartFace>> = glyphData;
const regular = chartGlyphFaces[400];
const bold = chartGlyphFaces[700];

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
  fixedLabelBaselineOffsetEm: (regularAscent - regularDescent) / (2 * regular.unitsPerEm),
  beadGroupBaselineOffsetEm: (boldAscent - boldDescent) / (2 * bold.unitsPerEm),
} as const;

export const beadGroupClearance = {
  maxOutlineInset: 2,
  horizontalTextGap: 2,
  verticalTextGap: 1,
} as const;

export function getRowLabelWidth(rowNumber: number) {
  const advance = [...`Row ${rowNumber}`].reduce((total, character) =>
    total + (regular.glyphs[character]?.advance ?? 0), 0);
  return advance * chartTypography.fixedLabelFontSize / regular.unitsPerEm;
}

export function getLabelAdvance(label: string) {
  const digitAdvance = glyphData[700].glyphs["0"].advance;
  return [...label].reduce((width, character) => width + (bold.glyphs[character]?.advance ?? digitAdvance), 0);
}

export function getRequiredLabelSpace(advance: number, fontSize: number) {
  const { maxOutlineInset, horizontalTextGap, verticalTextGap } = beadGroupClearance;
  return {
    width: Math.ceil((advance + 2 * overhang) * fontSize / bold.unitsPerEm)
      + 2 * (maxOutlineInset + horizontalTextGap),
    height: Math.ceil((boldAscent + boldDescent) * fontSize / bold.unitsPerEm)
      + 2 * (maxOutlineInset + verticalTextGap),
  };
}
