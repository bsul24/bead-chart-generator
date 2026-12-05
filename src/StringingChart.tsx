import { Fragment } from "react";
import { layoutStringingChart } from "./lib/chart-layout";
import { chartConfig, defaultChartLayoutSettings, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import type { StringingSection } from "./lib/stringing-sections";

export default function StringingChart({
  section,
  settings = defaultChartLayoutSettings,
}: {
  section: StringingSection;
  settings?: ChartLayoutSettings;
}) {
  const { groupWidth, groupHeight } = settings;
  const { groupRadius, fixedLabelFontSize, arrowheadSize, arrowStrokeWidth } = chartConfig;
  const { rows, width, height, rowLabelX, start, end } = layoutStringingChart(section, settings);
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
                  {line.groups.map(({ group, label, x }) => (
                    <g key={group.id}>
                      <rect x={x} y={line.y} width={groupWidth} height={groupHeight} rx={groupRadius} fill="#dbe5df" />
                      <text
                        x={x + groupWidth / 2}
                        y={line.y + groupHeight / 2}
                        textAnchor="middle"
                        fontSize={label.fontSize}
                        fontWeight={700}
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
                  ))}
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
