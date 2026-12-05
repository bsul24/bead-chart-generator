import { Fragment } from "react";
import { layoutStringingChart } from "./lib/chart-layout";
import { chartConfig, defaultChartLayoutSettings, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import type { StringingSection } from "./lib/stringing-sections";
import { getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { Pattern } from "./types/pattern";

function getLabelColor(fill: string): string {
  const [red, green, blue] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(fill.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  // Pick the higher-contrast text color for the assigned fill.
  return luminance > 0.179 ? "#000" : "#fff";
}

export default function StringingChart({
  section,
  settings = defaultChartLayoutSettings,
  colors,
  indicatorBeadLetter,
}: {
  section: StringingSection;
  settings?: ChartLayoutSettings;
  colors: Pattern["colors"];
  indicatorBeadLetter?: string;
}) {
  const { groupWidth, groupHeight } = settings;
  const { groupRadius, fixedLabelFontSize, arrowheadSize, arrowStrokeWidth } = chartConfig;
  const { rows, width, height, rowLabelX, start, end } = layoutStringingChart(section, settings, indicatorBeadLetter);
  const arrowheadX = start.arrowEndX - arrowheadSize;
  const arrowhead = `M ${arrowheadX} ${start.y - arrowheadSize} L ${start.arrowEndX} ${start.y} L ${arrowheadX} ${start.y + arrowheadSize}`;
  const sectionLabel = `Stringing Section ${section.number}`;

  return (
    <article className="chart-preview">
      <h3>{sectionLabel}</h3>
      <div className="chart-scroll" tabIndex={0} role="region" aria-label={`Preview of ${sectionLabel}`}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          role="group"
          aria-label={sectionLabel}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          fontFamily={chartConfig.fontFamily}
          fontSize={fixedLabelFontSize}
          fill="#192d2a"
          dominantBaseline="central"
        >
          <text x={start.x} y={start.y}>Start here</text>
          <path
            d={`M ${start.arrowStartX} ${start.y} H ${start.arrowEndX} ${arrowhead}`}
            stroke="#192d2a"
            strokeWidth={arrowStrokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {rows.map((row) => (
            <Fragment key={row.number}>
              <text x={rowLabelX} y={row.lines[0].y + groupHeight / 2} textAnchor="end">
                {`Row ${row.number}`}
              </text>
              {row.lines.map((line) => (
                <Fragment key={line.y}>
                  {line.groups.map(({ group, label, x }) => {
                    const { fill } = getSwatch(colors[group.color]);
                    return (
                      <g key={group.id}>
                        <rect
                          x={x}
                          y={line.y}
                          width={groupWidth}
                          height={groupHeight}
                          rx={groupRadius}
                          fill={fill ?? previewPlaceholderFill}
                        />
                        <text
                          x={x + groupWidth / 2}
                          y={line.y + groupHeight / 2}
                          textAnchor="middle"
                          fontSize={label.fontSize}
                          fontWeight={700}
                          fill={fill ? getLabelColor(fill) : undefined}
                        >
                          {label.lines.length === 1 ? label.lines[0] : label.lines.map((part, index) => (
                            <tspan
                              key={index}
                              x={x + groupWidth / 2}
                              y={line.y + groupHeight / 2 + (index - (label.lines.length - 1) / 2) * label.fontSize}
                            >
                              {part}
                            </tspan>
                          ))}
                        </text>
                      </g>
                    );
                  })}
                </Fragment>
              ))}
            </Fragment>
          ))}
          <text x={end.x} y={end.y} textAnchor="end">End here</text>
        </svg>
      </div>
    </article>
  );
}
