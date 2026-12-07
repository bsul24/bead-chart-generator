import regular from "../assets/fonts/Roboto-Regular.woff2?inline";
import bold from "../assets/fonts/Roboto-Bold.woff2?inline";
import { chartTypography } from "./chart-typography";

const chartFaces = [
  { weight: chartTypography.fixedLabelWeight, source: regular },
  { weight: chartTypography.beadGroupWeight, source: bold },
];

let fontLoad: Promise<void> | undefined;

export function loadChartFonts() {
  fontLoad ??= Promise.all(chartFaces.map(({ weight, source }) =>
    new FontFace(chartTypography.fontFamily, `url("${source}")`, { weight: String(weight) }).load(),
  )).then((faces) => {
    for (const face of faces) document.fonts.add(face);
  });
  return fontLoad;
}

export function getChartFontCss() {
  return chartFaces.map(({ weight, source }) =>
    `@font-face { font-family: "${chartTypography.fontFamily}"; font-weight: ${weight}; src: url("${source}") format("woff2"); }`,
  ).join("\n");
}
