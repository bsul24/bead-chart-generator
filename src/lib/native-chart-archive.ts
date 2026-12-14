import { createElement } from "react";
import { NativeStringingChart } from "../NativeStringingChart";
import { captureChartSvgArchive } from "./chart-downloads";
import { SvgExportError } from "./file-download";
import type { NativeStringingChartData } from "./native-stringing-charts";

async function renderChart(chart: NativeStringingChartData, signal?: AbortSignal) {
  try {
    const { renderToStaticMarkup } = await import("react-dom/server");
    signal?.throwIfAborted();
    const template = document.createElement("template");
    template.innerHTML = renderToStaticMarkup(createElement(NativeStringingChart, { chart }));
    return template.content.firstElementChild as SVGSVGElement;
  } catch (cause) {
    throw new SvgExportError("The browser could not render the Stringing Chart.", { cause });
  }
}

export function captureNativeChartArchive(charts: readonly NativeStringingChartData[], patternName: string) {
  return captureChartSvgArchive(charts, patternName, chart => signal => renderChart(chart, signal));
}
