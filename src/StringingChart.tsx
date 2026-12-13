import { Fragment, useRef, type Ref } from "react";
import { describeBeadGroup } from "./lib/bead-group-label";
import type { BeadGroupOutlines } from "./lib/bead-group-outlines";
import { layoutStringingChart, type layoutChartGroups } from "./lib/chart-layout";
import { chartConfig, defaultChartLayoutSettings, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import { beadGroupClearance, chartTypography } from "./lib/chart-typography";
import type { StringingSection } from "./lib/stringing-sections";
import { getLabelColor, getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { Pattern } from "./types/pattern";

export default function StringingChart({
  section,
  settings = defaultChartLayoutSettings,
  labelGutter,
  colors,
  indicatorBeadLetter,
  outlines,
  selection,
  svgExport,
}: {
  section: StringingSection;
  settings?: ChartLayoutSettings;
  labelGutter?: number;
  colors: Pattern["colors"];
  indicatorBeadLetter?: string;
  outlines?: Readonly<BeadGroupOutlines>;
  svgExport?: {
    enabled: boolean;
    status?: "working" | { error: string };
    onDownload: (artwork: SVGSVGElement, sectionNumber: number) => void;
  };
  selection?: {
    groupId?: string;
    buttonRef?: Ref<HTMLButtonElement>;
    onSelect: (groupId: string, button: HTMLButtonElement, fromKeyboard: boolean) => void;
  };
}) {
  const layout = layoutStringingChart(section, settings, indicatorBeadLetter, labelGutter);
  const { rows } = layout;
  const { groupWidth, groupHeight } = settings;
  const { groupRadius } = chartConfig;
  const sectionLabel = `Stringing Section ${section.number}`;
  const artwork = useRef<SVGSVGElement>(null);
  const downloadState = svgExport?.status;

  return (
    <article className="chart-preview">
      <header className="chart-preview-heading">
        <h3>{sectionLabel}</h3>
        {svgExport && (
          <button
            type="button"
            aria-label={`Download SVG for ${sectionLabel}`}
            disabled={!svgExport.enabled || downloadState === "working"}
            onClick={() => {
              if (artwork.current) svgExport.onDownload(artwork.current, section.number);
            }}
          >
            {downloadState === "working" ? "Preparing SVG…" : "Download SVG"}
          </button>
        )}
      </header>
      {downloadState && downloadState !== "working" && (
        <p className="import-error" role="alert">Could not download the SVG for {sectionLabel}. {downloadState.error}</p>
      )}
      <div className="chart-scroll" tabIndex={0} role="region" aria-label={`Preview of ${sectionLabel}`}>
        <StringingChartSvg
          artwork={artwork}
          sectionNumber={section.number}
          sectionLabel={sectionLabel}
          layout={layout}
          appearance={group => ({ fill: getSwatch(colors[group.color]).fill, outline: outlines?.[group.id] })}
        />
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

export function StringingChartSvg<Group extends { id: string }>({
  artwork, sectionNumber, sectionLabel, layout, appearance,
}: {
  artwork?: Ref<SVGSVGElement>;
  sectionNumber: number;
  sectionLabel: string;
  layout: ReturnType<typeof layoutChartGroups<Group>>;
  appearance: (group: Group) => { fill?: string; outline?: string; marker?: boolean; unassigned?: boolean };
}) {
  const { groupWidth, groupHeight, groupLabelFontSize } = layout.settings;
  const { groupRadius, arrowheadSize, arrowStrokeWidth } = chartConfig;
  const outlineWidth = beadGroupClearance.maxOutlineInset;
  const outlineOffset = outlineWidth / 2;
  const { rows, width, height, rowLabelX, start, end } = layout;
  const arrowheadX = start.arrowEndX - arrowheadSize;
  const arrowhead = `M ${arrowheadX} ${start.y - arrowheadSize} L ${start.arrowEndX} ${start.y} L ${arrowheadX} ${start.y + arrowheadSize}`;
  const fixedBaselineOffset = chartTypography.fixedLabelBaselineOffsetEm * chartTypography.fixedLabelFontSize;

  return (
    <svg
      ref={artwork}
      data-section-number={sectionNumber}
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
                const { fill, outline, marker, unassigned } = appearance(group);
                const border = marker ? "#fff" : outline;
                return (
                  <g key={group.id}>
                    {unassigned && <title>Unassigned</title>}
                    <rect
                      x={x}
                      y={line.y}
                      width={groupWidth}
                      height={groupHeight}
                      rx={groupRadius}
                      fill={fill ?? previewPlaceholderFill}
                      stroke={marker ? "#192d2a" : unassigned ? "#52635d" : undefined}
                      strokeWidth={marker ? outlineWidth : undefined}
                      strokeDasharray={unassigned && !marker ? "3 2" : undefined}
                    />
                    {border && (
                      <rect
                        x={x + outlineOffset}
                        y={line.y + outlineOffset}
                        width={groupWidth - outlineWidth}
                        height={groupHeight - outlineWidth}
                        rx={groupRadius - outlineOffset}
                        fill="none"
                        stroke={border}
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
  );
}
