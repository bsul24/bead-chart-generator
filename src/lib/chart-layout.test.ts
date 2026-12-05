import { expect, test } from "vitest";
import type { StringingSection } from "./stringing-sections";
import { getChartLayoutError, getPermittedLayoutRange, layoutStringingChart } from "./chart-layout";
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

test("fits Bead Group labels using the available width and keeps the complete long count readable", () => {
  const section: StringingSection = {
    number: 1,
    rows: [{
      number: 1,
      groups: [
        { id: "short", count: 6, color: "B" },
        { id: "indicator", count: 2, color: "B" },
        { id: "ordinary", count: 3, color: "B" },
        { id: "wide", count: 999, color: "W" },
        { id: "long", count: Number.MAX_SAFE_INTEGER, color: "W" },
      ],
    }],
  };
  const settings = { ...defaultChartLayoutSettings, groupWidth: 38, groupHeight: 45, groupLabelFontSize: 15 };
  const labels = layoutStringingChart(section, settings, "B").rows[0].lines[0].groups.map(({ label }) => label);

  expect(labels.slice(0, 4).map(({ lines }) => lines)).toEqual([["(6)IB"], ["(2)IB"], ["(3)B"], ["(999)", "W"]]);
  expect(labels[0].fontSize).toBeLessThan(15);
  const longest = labels[4];
  expect(longest.lines.length).toBeGreaterThan(1);
  expect(longest.lines.join("")).toBe("(9007199254740991)W");
  expect(longest.fontSize).toBeGreaterThanOrEqual(9);
  expect(longest.lines.length * longest.fontSize).toBeLessThanOrEqual(settings.groupHeight - 6);
});

test.each([
  [{ groupWidth: 650, margin: 40 }, /at least one whole Bead Group/i],
  [{ continuationGap: 17 }, /Crochet Row gap must be greater/i],
  [{ groupHeight: 24, groupLabelFontSize: 20 }, /label font size.*Group height/i],
  [{ groupWidth: 38, groupHeight: 33 }, /long count labels/i],
  [{ groupGap: 1 }, /horizontal group gap.*3/i],
  [{ groupHeight: NaN }, /whole number/i],
  [{ groupHeight: 33.5 }, /whole number/i],
] as const)("rejects unsafe Chart Layout Settings %j", (changes, message) => {
  expect(getChartLayoutError({ ...defaultChartLayoutSettings, ...changes })?.message).toMatch(message);
});

test("accepts defaults, an exact one-group fit at a large margin, and narrow groups with room for long labels", () => {
  expect(getChartLayoutError(defaultChartLayoutSettings)).toBeUndefined();
  expect(getChartLayoutError({ ...defaultChartLayoutSettings, groupWidth: 111, margin: 299 })).toBeUndefined();
  expect(getChartLayoutError({
    ...defaultChartLayoutSettings, groupWidth: 38, groupHeight: 45, groupLabelFontSize: 15,
  })).toBeUndefined();
});

test("offers the permitted bounds for all seven Chart Layout Settings at the defaults", () => {
  const settings = defaultChartLayoutSettings;
  expect(getPermittedLayoutRange(settings, "groupWidth")).toEqual({ min: 46, max: 697 });
  expect(getPermittedLayoutRange(settings, "groupHeight")).toEqual({ min: 33, max: 96 });
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize")).toEqual({ min: 10, max: 27 });
  expect(getPermittedLayoutRange(settings, "groupGap")).toEqual({ min: 3, max: 72 });
  expect(getPermittedLayoutRange(settings, "continuationGap")).toEqual({ min: 3, max: 16 });
  expect(getPermittedLayoutRange(settings, "rowGap")).toEqual({ min: 6, max: 96 });
  expect(getPermittedLayoutRange(settings, "margin")).toEqual({ min: 3, max: 299 });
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

  expect(getPermittedLayoutRange(settings, "groupWidth")).toEqual({ min: 62, max: 509 });
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize")).toEqual({ min: 10, max: 18 });
  expect(getPermittedLayoutRange(settings, "continuationGap")).toEqual({ min: 3, max: 21 });
  expect(getPermittedLayoutRange(settings, "rowGap")).toEqual({ min: 10, max: 96 });
  expect(getPermittedLayoutRange(settings, "margin")).toEqual({ min: 3, max: 129 });
  expect(getPermittedLayoutRange({ ...settings, groupWidth: 703, margin: 3 }, "margin"))
    .toEqual({ min: 3, max: 3 });
});

test("all integer positions in a tight slider range are valid and its neighbors are rejected", () => {
  const settings = { ...defaultChartLayoutSettings, groupWidth: 48, margin: 299 };
  const { min, max } = getPermittedLayoutRange(settings, "groupWidth");

  for (let groupWidth = min; groupWidth <= max; groupWidth++) {
    expect(getChartLayoutError({ ...settings, groupWidth })).toBeUndefined();
  }
  expect(getChartLayoutError({ ...settings, groupWidth: min - 1 })?.message).toMatch(/long count labels/i);
  expect(getChartLayoutError({ ...settings, groupWidth: max + 1 })?.message).toMatch(/one whole Bead Group/i);
});

test("allows narrow groups and large font settings together when the fitted labels have room", () => {
  const settings = {
    ...defaultChartLayoutSettings, groupWidth: 30, groupHeight: 60, groupLabelFontSize: 28,
  };
  expect(getChartLayoutError(settings)).toBeUndefined();
  expect(getPermittedLayoutRange(settings, "groupLabelFontSize")).toEqual({ min: 10, max: 28 });

  const section = sectionWithRowLengths(1);
  const chart = layoutStringingChart(section, settings, "A");
  const { group, label } = chart.rows[0].lines[0].groups[0];
  expect(group).toBe(section.rows[0].groups[0]);
  expect(label.lines.join("")).toBe("(2)IB");
  expect(label.fontSize).toBeGreaterThanOrEqual(9);
});
