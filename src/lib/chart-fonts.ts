import { useEffect, useState } from "react";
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

export function useChartFonts() {
  const [chartFonts, setChartFonts] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let active = true;
    void loadChartFonts().then(
      () => { if (active) setChartFonts("ready"); },
      () => { if (active) setChartFonts("failed"); },
    );
    return () => { active = false; };
  }, []);
  return chartFonts;
}
