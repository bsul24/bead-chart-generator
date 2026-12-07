import { Fragment, useRef, useState, type Ref } from "react";
import { describeBeadGroup } from "./lib/bead-group-label";
import type { BeadGroupOutlines } from "./lib/bead-group-outlines";
import { layoutStringingChart } from "./lib/chart-layout";
import { chartConfig, defaultChartLayoutSettings, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import { ChartPngError, downloadChartPng } from "./lib/chart-png";
import { beadGroupClearance, chartTypography } from "./lib/chart-typography";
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
  labelGutter,
  colors,
  indicatorBeadLetter,
  outlines,
  selection,
  pngExport,
}: {
  section: StringingSection;
  settings?: ChartLayoutSettings;
  labelGutter?: number;
  colors: Pattern["colors"];
  indicatorBeadLetter?: string;
  outlines?: Readonly<BeadGroupOutlines>;
  pngExport?: { patternName: string; enabled: boolean };
  selection?: {
    groupId?: string;
    buttonRef?: Ref<HTMLButtonElement>;
    onSelect: (groupId: string, button: HTMLButtonElement, fromKeyboard: boolean) => void;
  };
}) {
  const { groupWidth, groupHeight, groupLabelFontSize } = settings;
  const { groupRadius, arrowheadSize, arrowStrokeWidth } = chartConfig;
  const outlineWidth = beadGroupClearance.maxOutlineInset;
  const outlineOffset = outlineWidth / 2;
  const { rows, width, height, rowLabelX, start, end } = layoutStringingChart(section, settings, indicatorBeadLetter, labelGutter);
  const arrowheadX = start.arrowEndX - arrowheadSize;
  const arrowhead = `M ${arrowheadX} ${start.y - arrowheadSize} L ${start.arrowEndX} ${start.y} L ${arrowheadX} ${start.y + arrowheadSize}`;
  const fixedBaselineOffset = chartTypography.fixedLabelBaselineOffsetEm * chartTypography.fixedLabelFontSize;
  const sectionLabel = `Stringing Section ${section.number}`;
  const artwork = useRef<SVGSVGElement>(null);
  const [downloadState, setDownloadState] = useState<"working" | { error: string }>();

  async function download() {
    if (!artwork.current || !pngExport?.enabled || downloadState === "working") return;
    setDownloadState("working");
    try {
      await downloadChartPng(artwork.current, pngExport.patternName, section.number);
      setDownloadState(undefined);
    } catch (error) {
      setDownloadState({ error: error instanceof ChartPngError ? error.message : "Try downloading again." });
    }
  }

  return (
    <article className="chart-preview">
      <header className="chart-preview-heading">
        <h3>{sectionLabel}</h3>
        {pngExport && (
          <button
            type="button"
            aria-label={`Download PNG for ${sectionLabel}`}
            disabled={!pngExport.enabled || downloadState === "working"}
            onClick={download}
          >
            {downloadState === "working" ? "Preparing PNG…" : "Download PNG"}
          </button>
        )}
      </header>
      {downloadState && downloadState !== "working" && (
        <p className="import-error" role="alert">Could not download the PNG for {sectionLabel}. {downloadState.error}</p>
      )}
      <div className="chart-scroll" tabIndex={0} role="region" aria-label={`Preview of ${sectionLabel}`}>
        <svg
          ref={artwork}
          data-section-number={section.number}
          xmlns="http://www.w3.org/2000/svg"
          role="group"
          aria-label={sectionLabel}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          fontFamily={chartTypography.fontFamily}
          fontSize={chartTypography.fixedLabelFontSize}
          fill="#192d2a"
          dominantBaseline="alphabetic"
          fontWeight={chartTypography.fixedLabelWeight}
          textRendering="geometricPrecision"
          style={{ fontKerning: "none" }}
        >
          <text x={start.x} y={start.y + fixedBaselineOffset}>Start here</text>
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
              <text x={rowLabelX} y={row.lines[0].y + groupHeight / 2 + fixedBaselineOffset} textAnchor="end">
                {`Row ${row.number}`}
              </text>
              {row.lines.map((line) => (
                <Fragment key={line.y}>
                  {line.groups.map(({ group, label, x }) => {
                    const { fill } = getSwatch(colors[group.color]);
                    const outline = outlines?.[group.id];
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
                        {outline && (
                          <rect
                            x={x + outlineOffset}
                            y={line.y + outlineOffset}
                            width={groupWidth - outlineWidth}
                            height={groupHeight - outlineWidth}
                            rx={groupRadius - outlineOffset}
                            fill="none"
                            stroke={outline}
                            strokeWidth={outlineWidth}
                          />
                        )}
                        <text
                          x={x + groupWidth / 2}
                          y={line.y + groupHeight / 2 + chartTypography.beadGroupBaselineOffsetEm * groupLabelFontSize}
                          textAnchor="middle"
                          fontSize={groupLabelFontSize}
                          fontWeight={chartTypography.beadGroupWeight}
                          fill={fill ? getLabelColor(fill) : undefined}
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
          <text x={end.x} y={end.y + fixedBaselineOffset} textAnchor="end">End here</text>
        </svg>
        {selection && rows.flatMap((row) => row.lines.flatMap((line) => line.groups.map(
          ({ group, label, position, x }) => (
            <button
              key={group.id}
              ref={selection.groupId === group.id ? selection.buttonRef : undefined}
              type="button"
              className="bead-group-select"
              aria-label={describeBeadGroup(row.number, position, label)}
              aria-pressed={selection.groupId === group.id}
              style={{ left: x, top: line.y, width: groupWidth, height: groupHeight, borderRadius: groupRadius }}
              onClick={(event) => selection.onSelect(group.id, event.currentTarget, event.detail === 0)}
            >
              {selection.groupId === group.id && <span className="bead-group-selection-marker" aria-hidden="true" />}
            </button>
          ),
        )))}
      </div>
    </article>
  );
}
