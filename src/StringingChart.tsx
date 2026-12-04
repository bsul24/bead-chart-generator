import { Fragment } from "react";
import { chartDimensions, layoutStringingChart } from "./lib/chart-layout";
import type { StringingSection } from "./lib/stringing-sections";

export default function StringingChart({ section }: { section: StringingSection }) {
  const { blockWidth, blockHeight, blockRadius, blockLabelPadding, fontSize, arrowheadSize, arrowStrokeWidth } =
    chartDimensions;
  const { rows, width, height, rowLabelX, start, end } = layoutStringingChart(section);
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
          fontFamily="Arial, sans-serif"
          fontSize={fontSize}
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
              <text x={rowLabelX} y={row.lines[0].y + blockHeight / 2} textAnchor="end">
                {`Row ${row.number}`}
              </text>
              {row.lines.map((line) => (
                <Fragment key={line.y}>
                  {line.groups.map(({ group, x }) => {
                    const label = `${group.count}${group.color}`;
                    const needsFitting = label.length > 5;
                    return (
                      <g key={group.id}>
                        <rect x={x} y={line.y} width={blockWidth} height={blockHeight} rx={blockRadius} fill="#dbe5df" />
                        <text
                          x={x + blockWidth / 2}
                          y={line.y + blockHeight / 2}
                          textAnchor="middle"
                          fontWeight={700}
                          textLength={needsFitting ? blockWidth - 2 * blockLabelPadding : undefined}
                          lengthAdjust={needsFitting ? "spacingAndGlyphs" : undefined}
                        >
                          {label}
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
