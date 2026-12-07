import { expect, test } from "vitest";
import type { StringingSection } from "./stringing-sections";
import { getChartLayoutError, getPermittedLayoutRange, getPatternLabelConstraints, layoutStringingChart } from "./chart-layout";
import { defaultChartLayoutSettings } from "./chart-layout-settings";

function sectionWithRowLengths(...lengths: number[]): StringingSection {
  return {
    number: 1,
    rows: lengths.map((length, index) => {
      const number = lengths.length - index;
      return {
        number,
        groups: Array.from({ length }, (_, position) => ({
          id: `r${number}-g${position + 1}`,
          count: 2,
          color: "A",
        })),
      };
    }),
  };
}

test("wraps whole Bead Groups after 13 blocks without changing their order or identity", () => {
  const section = sectionWithRowLengths(13, 28);
  const layout = layoutStringingChart(section);

  expect(layout.rows.map((row) => row.lines.map((line) => line.groups.length)))
    .toEqual([[13], [13, 13, 2]]);
  expect(layout.rows[1].lines[0].groups.at(-1)?.group.id).toBe("r1-g13");
  expect(layout.rows[1].lines[1].groups[0].group.id).toBe("r1-g14");
  expect(layout.rows[1].lines.flatMap((line) => line.groups.map(({ group }) => group)))
    .toEqual(section.rows[1].groups);
  expect(layout.rows[1].lines[1].groups[0].x).toBe(layout.rows[1].lines[0].groups[0].x);
});

test("distinguishes continuation lines and places reading cues around the Stringing Chart", () => {
  const layout = layoutStringingChart(sectionWithRowLengths(14, 2));
  const [higher, lower] = layout.rows;
  const [first, continued] = higher.lines;
  const [last] = lower.lines;

  expect(layout.rows.map((row) => row.number)).toEqual([2, 1]);
  expect(continued.y - first.y).toBeLessThan(last.y - continued.y);
  expect(layout.start.x).toBe(first.groups[0].x);
  expect(layout.start.y).toBeLessThan(first.y);
  expect(layout.start.arrowEndX).toBeGreaterThan(first.groups[11].x);
  expect(layout.end.x).toBeGreaterThan(last.groups[1].x);
  expect(layout.end.x).toBeLessThan(last.groups[1].x + 50);
  expect(layout.end.y).toBeGreaterThan(last.y + 33);
  expect(layout.height).toBeGreaterThan(layout.end.y);
  expect(layout.width).toBeGreaterThan(layout.start.arrowEndX);
});

test("keeps a fixed width and content-driven height for short and wrapped Stringing Charts", () => {
  const short = layoutStringingChart(sectionWithRowLengths(1));
  const wrapped = layoutStringingChart(sectionWithRowLengths(14));

  expect(short.start.x).toBe(wrapped.start.x);
  expect(short.start.arrowEndX).toBeGreaterThan(short.start.x + 85);
  expect(short.width).toBe(776);
  expect(wrapped.width).toBe(short.width);
  expect(wrapped.height).toBeGreaterThan(short.height);
});

test("reflows whole Bead Groups and positions lines and cues using the shared settings", () => {
  const section = sectionWithRowLengths(18, 1);
  const settings = {
    groupWidth: 60,
    groupHeight: 40,
    groupLabelFontSize: 15,
    groupGap: 12,
    continuationGap: 9,
    rowGap: 22,
    margin: 30,
  };
  const layout = layoutStringingChart(section, settings);
  const [[first, continued], [last]] = layout.rows.map((row) => row.lines);

  expect([first.groups.length, continued.groups.length, last.groups.length]).toEqual([9, 9, 1]);
  expect(first.groups[0].x).toBe(97);
  expect(first.groups[1].x).toBe(169);
  expect(continued.groups[0].group).toBe(section.rows[0].groups[9]);
  expect(continued.y - first.y).toBe(49);
  expect(last.y - continued.y).toBe(62);
  expect(layout.start.y).toBe(37);
  expect(layout.end.x).toBe(157);
  expect(layout.height - layout.end.y).toBe(38);
  expect(layout.width).toBe(776);
});

test.each([
  ["groupWidth", 50],
  ["groupGap", 6],
  ["margin", 7],
] as const)("rewraps an exact-fit line when %s increases by one unit", (field, value) => {
  const layout = layoutStringingChart(sectionWithRowLengths(13), { ...defaultChartLayoutSettings, [field]: value });
  expect(layout.rows[0].lines.map((line) => line.groups.length)).toEqual([12, 1]);
});

test("lays out full single-line labels when wider Bead Groups reflow a Crochet Row", () => {
  const [row] = sectionWithRowLengths(6).rows;
  const section: StringingSection = {
    number: 1,
    rows: [{ ...row, groups: [{ id: "long", count: Number.MAX_SAFE_INTEGER, color: "W" }, ...row.groups.slice(1)] }],
  };
  const settings = { ...defaultChartLayoutSettings, groupWidth: 160 };
  const chart = layoutStringingChart(section, settings, "A");

  expect(chart.rows[0].lines.map(({ groups }) => groups.length)).toEqual([4, 2]);
  expect(chart.rows[0].lines.flatMap(({ groups }) => groups.map(({ label }) => label))).toEqual([
    "(9007199254740991)W", "(2)IB", "(2)IB", "(2)IB", "(2)IB", "(2)IB",
  ]);
});

const constraints = getPatternLabelConstraints(sectionWithRowLengths(1).rows);

test.each([
  [{ groupWidth: 650, margin: 40 }, /at least one whole Bead Group/i],
  [{ continuationGap: 17 }, /Crochet Row gap must be greater/i],
  [{ groupHeight: 24, groupLabelFontSize: 20 }, /label font size.*Group height/i],
  [{ groupGap: 1 }, /horizontal group gap.*3/i],
  [{ groupHeight: NaN }, /whole number/i],
  [{ groupHeight: 33.5 }, /whole number/i],
] as const)("rejects unsafe Chart Layout Settings %j", (changes, message) => {
  expect(getChartLayoutError({ ...defaultChartLayoutSettings, ...changes }, constraints)?.message).toMatch(message);
});

test("accepts defaults, an exact one-group fit at a large margin, and the minimum width for a possible Indicator Bead Label", () => {
  expect(getChartLayoutError(defaultChartLayoutSettings, constraints)).toBeUndefined();
  expect(getChartLayoutError({ ...defaultChartLayoutSettings, groupWidth: 111, margin: 299 }, constraints)).toBeUndefined();
  expect(getChartLayoutError({
    ...defaultChartLayoutSettings, groupWidth: 44,
  }, constraints)).toBeUndefined();
});

test("offers the permitted bounds for all seven Chart Layout Settings at the defaults", () => {
  const settings = defaultChartLayoutSettings;
  expect(getPermittedLayoutRange(settings, "groupWidth", constraints)).toEqual({ min: 44, max: 697 });
  expect(getPermittedLayoutRange(settings, "groupHeight", constraints)).toEqual({ min: 23, max: 96 });
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize", constraints)).toEqual({ min: 10, max: 18 });
  expect(getPermittedLayoutRange(settings, "groupGap", constraints)).toEqual({ min: 3, max: 72 });
  expect(getPermittedLayoutRange(settings, "continuationGap", constraints)).toEqual({ min: 3, max: 16 });
  expect(getPermittedLayoutRange(settings, "rowGap", constraints)).toEqual({ min: 6, max: 96 });
  expect(getPermittedLayoutRange(settings, "margin", constraints)).toEqual({ min: 3, max: 299 });
});

test("updates dependent slider bounds using the other applied settings", () => {
  const settings = {
    ...defaultChartLayoutSettings,
    groupWidth: 450,
    groupHeight: 24,
    groupLabelFontSize: 16,
    continuationGap: 9,
    rowGap: 22,
    margin: 100,
  };

  expect(getPermittedLayoutRange(settings, "groupWidth", constraints)).toEqual({ min: 44, max: 509 });
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize", constraints)).toEqual({ min: 10, max: 17 });
  expect(getPermittedLayoutRange(settings, "continuationGap", constraints)).toEqual({ min: 3, max: 21 });
  expect(getPermittedLayoutRange(settings, "rowGap", constraints)).toEqual({ min: 10, max: 96 });
  expect(getPermittedLayoutRange(settings, "margin", constraints)).toEqual({ min: 3, max: 129 });
  expect(getPermittedLayoutRange({ ...settings, groupWidth: 703, margin: 3 }, "margin", constraints))
    .toEqual({ min: 3, max: 3 });
});

test("all integer positions in a tight slider range are valid and its neighbors are rejected", () => {
  const settings = { ...defaultChartLayoutSettings, groupWidth: 48, margin: 299 };
  const { min, max } = getPermittedLayoutRange(settings, "groupWidth", constraints);

  for (let groupWidth = min; groupWidth <= max; groupWidth++) {
    expect(getChartLayoutError({ ...settings, groupWidth }, constraints)).toBeUndefined();
  }
  expect(getChartLayoutError({ ...settings, groupWidth: min - 1 }, constraints)?.message).toMatch(/increase the Bead Group width/i);
  expect(getChartLayoutError({ ...settings, groupWidth: max + 1 }, constraints)?.message).toMatch(/one whole Bead Group/i);
});


test("reserves width for a possible Indicator Bead Label in a later Stringing Section", () => {
  const earlier = { number: 1, groups: [{ id: "short", count: 3, color: "I" }] };
  const later = { number: 2, groups: [{ id: "indicator", count: 6, color: "I" }] };
  const settings = { ...defaultChartLayoutSettings, groupWidth: 36, groupLabelFontSize: 13 };

  expect(getPermittedLayoutRange(settings, "groupLabelFontSize", getPatternLabelConstraints([earlier])))
    .toEqual({ min: 10, max: 17 });
  const constraints = getPatternLabelConstraints([earlier, later]);
  expect(getChartLayoutError(settings, constraints)?.message).toMatch(/\(6\)IB.*Crochet Row 2/);
  expect(getPermittedLayoutRange({ ...settings, groupWidth: 37 }, "groupLabelFontSize", constraints))
    .toEqual({ min: 10, max: 13 });
});

test("enforces the Outline clearance at the width and height boundaries of a uniform label", () => {
  const settings = { ...defaultChartLayoutSettings, groupWidth: 48, groupHeight: 25, groupLabelFontSize: 18 };

  expect(getChartLayoutError(settings, constraints)).toBeUndefined();
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize", constraints)).toEqual({ min: 10, max: 18 });
  expect(getChartLayoutError({ ...settings, groupWidth: 47 }, constraints)?.fields).toEqual([
    "groupWidth", "groupLabelFontSize",
  ]);
  expect(getChartLayoutError({ ...settings, groupHeight: 24 }, constraints)?.fields).toEqual([
    "groupHeight", "groupLabelFontSize",
  ]);
});

test("reserves a wider row-label gutter only when the Pattern has four-digit Crochet Rows", () => {
  const section = sectionWithRowLengths(13);
  const longSection = { ...section, rows: [{ ...section.rows[0], number: 1000 }] };
  const { labelGutter } = getPatternLabelConstraints(longSection.rows);
  const shortened = layoutStringingChart(section, defaultChartLayoutSettings, undefined, labelGutter);
  const long = layoutStringingChart(longSection);

  expect(long.rowLabelX).toBe(73);
  expect(shortened.rowLabelX).toBe(long.rowLabelX);
  expect(long.rows[0].lines.map(({ groups }) => groups.length)).toEqual([12, 1]);
  expect(getPermittedLayoutRange(defaultChartLayoutSettings, "groupWidth", getPatternLabelConstraints(longSection.rows)).max)
    .toBe(689);
});
