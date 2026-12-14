import { memo } from "react";
import type { NativeStringingChartData } from "./lib/native-stringing-charts";
import { StringingChartSvg } from "./StringingChart";

export const NativeStringingChart = memo(function NativeStringingChart({ chart }: { chart: NativeStringingChartData }) {
  const prefix = chart.status === "partial" ? "Partial " : "";
  return (
    <StringingChartSvg
      sectionNumber={chart.number}
      sectionLabel={`${prefix}Stringing Section ${chart.number}`}
      layout={chart.layout}
      appearance={({ id, fill }) => ({
        fill,
        unassigned: !fill,
        marker: id === chart.markerId,
      })}
    />
  );
});
