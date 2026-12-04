import { expect, test } from "vitest";
import type { StringingSection } from "./stringing-sections";
import { layoutStringingChart } from "./chart-layout";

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

test("sizes a short Stringing Chart to its contents while leaving room for the reading cues", () => {
  const short = layoutStringingChart(sectionWithRowLengths(1));
  const wide = layoutStringingChart(sectionWithRowLengths(13));

  expect(short.start.x).toBe(wide.start.x);
  expect(short.start.arrowEndX).toBeGreaterThan(short.start.x + 85);
  expect(short.width).toBeLessThan(wide.width);
});
