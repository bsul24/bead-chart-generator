import { expect, test } from "vitest";

import { pilotPatternGeometry } from "./pilot-pattern-geometry";

test("preserves the traced Skipped Stitch slots and structural Indicator Beads", () => {
  const { dimensions, designRows } = pilotPatternGeometry;
  expect(dimensions).toEqual({
    stitchesAround: 95,
    designRowCount: 38,
    beadSize: "8/0",
    bottomDepth: 4,
  });

  expect(designRows.flatMap(({ rowNumber, slots }) => {
    const skipped = slots.filter((slot) => slot.role === "skipped-stitch");
    return skipped.length > 0 ? [[rowNumber, skipped.map((slot) => slot.slotNumber)]] : [];
  })).toEqual([
    [35, [35, 40, 45, 83, 88, 93]],
    [36, [34, 35, 39, 40, 44, 45, 82, 83, 87, 88, 92, 93]],
    [37, [34, 35, 36, 39, 40, 41, 44, 45, 46, 82, 83, 84, 87, 88, 89, 92, 93, 94]],
    [38, [33, 34, 35, 36, 38, 39, 40, 41, 43, 44, 45, 46, 81, 82, 83, 84, 86, 87, 88, 89, 91, 92, 93, 94]],
  ]);

  expect(designRows.flatMap(({ rowNumber, slots }) => {
    const indicators = slots.filter((slot) => slot.role === "indicator-bead");
    return indicators.length > 0 ? [[rowNumber, indicators.map((slot) => slot.slotNumber)]] : [];
  })).toEqual([
    [35, [34, 36, 39, 41, 44, 46, 82, 84, 87, 89, 92, 94]],
    [36, [33, 36, 38, 41, 43, 46, 81, 84, 86, 89, 91, 94]],
    [37, [33, 37, 38, 42, 43, 47, 81, 85, 86, 90, 91, 95]],
    [38, [32, 37, 42, 47, 80, 85, 90, 95]],
  ]);
});

test("retains canonical Design Row and slot identities through Spiral Compensation", () => {
  const { designRows } = pilotPatternGeometry;
  expect(designRows).toHaveLength(38);
  const regularRows = designRows.map((row) => ({
    ...row,
    slots: row.slots.filter(({ id }) => id !== "38:96"),
  }));
  expect(regularRows.filter(({ slots }) => slots.length === 96).map(({ rowNumber }) => rowNumber))
    .toEqual([1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37]);
  expect(designRows[37].slots.at(-1)).toEqual({ id: "38:96", slotNumber: 96, role: "bead" });
  expect(pilotPatternGeometry).toMatchObject({ terminalPlacement: { id: "38:96", latticeRow: 39, latticeSlot: 95 } });

  for (const [rowIndex, row] of designRows.entries()) {
    const rowNumber = rowIndex + 1;
    expect(row.rowNumber).toBe(rowNumber);
    expect([95, 96]).toContain(row.slots.length);
    expect(row.slots.map(({ id, slotNumber }) => [id, slotNumber])).toEqual(
      Array.from({ length: row.slots.length }, (_, slotIndex) => {
        const slotNumber = slotIndex + 1;
        return [`${rowNumber}:${slotNumber}`, slotNumber];
      }),
    );
  }
});

test("strings an asymmetric assignment in canonical order and identifies the First-Row Marker", () => {
  const syntheticPaint: Record<string, string> = {
    "1:1": "A", "1:2": "C", "1:3": "B", "1:96": "D",
    "2:1": "F", "2:95": "E",
    "35:34": "F", "35:35": "Z", "35:36": "G", "35:82": "H", "35:83": "Z", "35:84": "J", "35:95": "K",
    "36:33": "E", "36:34": "Z", "36:36": "F", "36:81": "G", "36:82": "Z", "36:84": "H", "36:95": "J",
    "37:33": "J", "37:34": "Z", "37:37": "K", "37:81": "L", "37:82": "Z", "37:85": "M", "37:96": "N",
    "38:32": "P", "38:37": "Q", "38:42": "R", "38:47": "S", "38:80": "T", "38:85": "U", "38:90": "V", "38:95": "W", "38:96": "Y",
  };
  const { designRows, firstRowMarkerId } = pilotPatternGeometry;
  const stringingRows = designRows.map(({ slots }) => slots.filter((slot) => slot.role !== "skipped-stitch"));
  const sequence = stringingRows.map((slots) => slots.map(({ id }) => syntheticPaint[id] ?? "X").join(""));

  expect(sequence.map((row) => row.length)).toEqual([
    96, 95, 95, 96, 95, 95, 96, 95, 95, 96, 95, 95,
    96, 95, 95, 96, 95, 95, 96, 95, 95, 96, 95, 95,
    96, 95, 95, 96, 95, 95, 96, 95, 95, 96, 89, 83, 78, 72,
  ]);
  expect(sequence.join("")).toHaveLength(3564);

  expect(sequence[0]).toBe(`ACB${"X".repeat(92)}D`);
  expect(sequence[1]).toBe(`F${"X".repeat(93)}E`);
  expect(sequence.slice(-4)).toEqual([
    `${"X".repeat(33)}FG${"X".repeat(43)}HJ${"X".repeat(8)}K`,
    `${"X".repeat(32)}EF${"X".repeat(40)}GH${"X".repeat(6)}J`,
    `${"X".repeat(32)}JK${"X".repeat(37)}LM${"X".repeat(4)}N`,
    `${"X".repeat(31)}PQRS${"X".repeat(32)}TUVWY`,
  ]);
  expect(firstRowMarkerId).toBe("1:2");
  expect(stringingRows[0][1]).toMatchObject({ id: firstRowMarkerId, role: "bead" });
  expect(syntheticPaint[firstRowMarkerId]).toBe("C");
});
