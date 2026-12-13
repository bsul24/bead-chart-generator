import { renderToStaticMarkup } from "react-dom/server";
import type { NativePattern } from "../types/pattern";
import { NativeStringingChart } from "../NativeStringingChart";
import { expect, test } from "vitest";
import { deriveNativeArtwork, deriveSavedNativeArtwork } from "./native-artwork";
import { createPilotPattern, fillNativePattern, setNativeSwatch } from "./native-pattern";
import { deriveNativeStringingCharts } from "./native-stringing-charts";

const uniform = fillNativePattern(setNativeSwatch(setNativeSwatch(createPilotPattern("Pilot"), "A", "#123"), "B", "#123"), "A");
const mixed: NativePattern = { ...uniform, paint: { ...uniform.paint, "38:1": "B", "38:2": "B", "38:48": "B", "38:96": "B" } };

const cases = [
  { name: "uniform", pattern: uniform, row38Format: "combined", expected: ["(72)A"] },
  { name: "uniform", pattern: uniform, row38Format: "broken-out", expected: ["(31)A", "(4)IB", "(32)A", "(4)IB", "(1)A"] },
  { name: "mixed", pattern: mixed, row38Format: "combined", expected: ["(2)B", "(33)A", "(1)B", "(35)A", "(1)B"] },
  { name: "mixed", pattern: mixed, row38Format: "broken-out",
    expected: ["(2)B", "(29)A", "(4)IB", "(1)B", "(31)A", "(4)IB", "(1)B"] },
] as const;

test.each(cases)("$name $row38Format preserves saved Stringing Order, structural roles and Bead Letters",
  ({ pattern, row38Format, expected }) => {
    const settings = { ...pattern.artworkSettings, row38Format };
    const artwork = deriveSavedNativeArtwork({ pattern: { ...pattern, artworkSettings: settings }, revision: "1", version: 2 })!;
    const result = deriveNativeStringingCharts(artwork, settings);
    if (!result.ok) throw Error(result.error);
    const rows = result.charts.flatMap(chart => chart.layout.rows);
    expect(rows.slice(-10).map(row => row.number)).toEqual([38, 37, 36, 35, 34, 33, 32, 31, 30, 29]);
    const groups = (number: number) => rows.find(row => row.number === number)!.lines.flatMap(line => line.groups);
    const labels = (number: number) => groups(number).map(item => item.label);
    expect(labels(38)).toEqual(expected);
    expect(labels(35)).toContain("(2)A");
    for (const number of [35, 36, 37]) {
      expect(labels(number).filter(label => label.endsWith("IB"))).toEqual(Array(6).fill("(2)IB"));
    }
    for (const row of pattern.geometry.designRows) {
      const physical = row.slots.filter(slot => slot.role !== "skipped-stitch");
      expect(groups(row.rowNumber).flatMap(({ group }) => group.beads.map(bead =>
        [bead.id, bead.role, group.beadLetter]))).toEqual(physical.map(slot =>
        [slot.id, slot.role, slot.role === "indicator-bead" ? pattern.indicatorBeadLetter : pattern.paint[slot.id]]));
    }
  },
);

function chartsFor(pattern: NativePattern) {
  const result = deriveNativeStringingCharts(deriveNativeArtwork(pattern), pattern.artworkSettings);
  if (!result.ok) throw Error(result.error);
  return result.charts;
}

function svg(chart: ReturnType<typeof chartsFor>[number]) {
  return renderToStaticMarkup(<NativeStringingChart chart={chart} />);
}

test("only the saved First-Row Marker gets an outline, and hiding it restores ordinary merging", () => {
  const pattern = { ...uniform, geometry: { ...uniform.geometry, firstRowMarkerId: "1:4" as const } };
  const visible = chartsFor(pattern)[0];
  const groups = visible.layout.rows.at(-1)!.lines[0].groups;
  expect(groups.map(item => item.label)).toEqual(["(3)A", "(1)A", "(92)A"]);
  expect(groups[1].group.id).toBe("1:4");
  const outlined = svg(visible).match(/<g>.*?<\/g>/g)!.filter(group => group.includes("stroke="));
  expect(outlined).toHaveLength(1);
  expect(outlined[0]).toContain('stroke="#192d2a"');
  expect(outlined[0]).toContain('stroke="#fff"');
  expect(svg(visible)).toContain(`<rect x="${groups[1].x + 1}"`);
  const hidden = svg(chartsFor({ ...pattern, showFirstRowMarker: false })[0]);
  expect(hidden).toContain(">(96)A</text>");
  expect(hidden).not.toMatch(/<rect [^>]*stroke=/);
});

test("Partial charts keep missing ordinary, structural and Terminal Beads visible without inventing assignments", () => {
  const pattern = createPilotPattern("Blank");
  const charts = chartsFor(pattern);
  expect(charts[0].status).toBe("partial");
  const last = charts.at(-1)!;
  expect(svg(last)).toContain(">(72)</text>");
  expect(svg(last)).toContain("Unassigned");
  expect(svg(last)).toContain("Partial");
  const broken = chartsFor({ ...pattern, artworkSettings: { ...pattern.artworkSettings, row38Format: "broken-out" } });
  expect(svg(broken.at(-1)!)).toContain(">(4)IB</text>");
  expect(broken.flatMap(chart => chart.layout.rows.flatMap(row =>
    row.lines.flatMap(line => line.groups.flatMap(item => item.group.beads))))).toHaveLength(3564);
  expect(deriveSavedNativeArtwork({ pattern, version: 2, revision: "draft" })).toBeUndefined();
});

test("normal section boundaries split the taper and wrapping keeps each Bead Group Label in order", () => {
  const settings = uniform.artworkSettings;
  const unmerged = chartsFor({ ...uniform, artworkSettings: {
    ...settings, sectionSettings: { rowsPerSection: 7, mergeFinalPartialSection: false },
  } });
  expect(unmerged.at(-1)!.layout.rows.map(row => row.number)).toEqual([38, 37, 36]);
  expect(unmerged.at(-2)!.layout.rows[0].number).toBe(35);

  const wrapped = chartsFor({ ...uniform, artworkSettings: {
    ...settings, row38Format: "broken-out", sectionSettings: { rowsPerSection: 9, mergeFinalPartialSection: false },
    chartLayout: { ...settings.chartLayout, groupWidth: 160, groupHeight: 42, groupLabelFontSize: 20 },
  } }).at(-1)!;
  expect(wrapped.layout.rows.map(row => row.number)).toEqual([38, 37]);
  const [first, continuation] = wrapped.layout.rows[0].lines;
  expect(first.groups.map(item => item.label)).toEqual(["(31)A", "(4)IB", "(32)A", "(4)IB"]);
  expect(continuation.groups.map(item => item.label)).toEqual(["(1)A"]);
  expect(continuation.y - first.y).toBe(47);
  expect(wrapped.layout.rows[1].lines[0].y - continuation.y).toBe(59);
  const markup = svg(wrapped);
  expect(markup).toContain('font-size="20"');
  expect([...markup.matchAll(/>(\(\d+\)[A-Z]+)<\/text>/g)].map(match => match[1]))
    .toEqual(wrapped.layout.rows.flatMap(row => row.lines.flatMap(line => line.groups.map(item => item.label))));
});

test("actual IB labels need 44 units even when every ordinary label fits in 43", () => {
  const pattern = fillNativePattern(setNativeSwatch(uniform, "I", "#fed"), "I");
  const settings = pattern.artworkSettings;
  const chartLayout = { ...settings.chartLayout, groupWidth: 43 };
  expect(() => chartsFor({ ...pattern, artworkSettings: { ...settings, chartLayout } }))
    .toThrow("at least 44 for (2)IB in Crochet Row 35");
  const charts = chartsFor({ ...pattern, artworkSettings: {
    ...settings, chartLayout: { ...chartLayout, groupWidth: 44 },
  } });
  expect(svg(charts.at(-1)!)).toContain(">(2)IB</text>");
});

test("changing Row 38 format rechecks fit across a saved letter run spanning a corner", () => {
  const pattern = fillNativePattern(setNativeSwatch(uniform, "W", "#abc"), "A");
  const paint = { ...pattern.paint };
  for (let slot = 26; slot <= 31; slot++) paint[`38:${slot}`] = "W";
  const working = { ...pattern, paint, indicatorBeadLetter: "W" };
  expect(() => chartsFor(working)).toThrow("at least 52 for (10)W in Crochet Row 38");
  const settings = pattern.artworkSettings;
  const broken = chartsFor({ ...working, artworkSettings: { ...settings, row38Format: "broken-out" } });
  const markup = svg(broken.at(-1)!);
  expect(markup).toContain(">(6)W</text>");
  expect(markup).toContain(">(4)IB</text>");
  expect(markup).not.toContain(">(6)IB</text>");
  const wider = chartsFor({ ...working, artworkSettings: {
    ...settings, chartLayout: { ...settings.chartLayout, groupWidth: 52 },
  } });
  expect(svg(wider.at(-1)!)).toContain(">(10)W</text>");
});

test("mixed saved ordinary fills stay distinct from the single structural IB Swatch", () => {
  const pattern = setNativeSwatch(mixed, "B", "#fed");
  const last = chartsFor({ ...pattern, artworkSettings: { ...pattern.artworkSettings, row38Format: "broken-out" } }).at(-1)!;
  const groups = svg(last).match(/<g>.*?<\/g>/g)!;
  expect(groups[0]).toContain('fill="#ffeedd"');
  const indicators = groups.filter(group => group.includes("IB</text>"));
  expect(indicators).toHaveLength(20);
  for (const group of indicators) expect(group).toContain('fill="#112233"');
  expect(groups[6]).toContain('fill="#ffeedd"');
});
