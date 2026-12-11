import { expect, test } from "vitest";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  getNativeStringingRows,
  paintNativePosition,
  projectNativeRows,
  setNativeSwatch,
} from "./native-pattern";

test("a blank pilot Pattern owns explicit geometry and keeps canonical Stringing Order when the Seam Offset changes", () => {
  const blank = createPilotPattern("  Asymmetric motif  ");
  expect(blank.name).toBe("Asymmetric motif");
  expect(blank.geometry.dimensions).toEqual({
    stitchesAround: 95, designRowCount: 38, beadSize: "8/0", bottomDepth: 4,
  });
  expect(blank.geometry.firstRowMarkerId).toBe("1:2");
  const blankRows = getNativeStringingRows(blank);
  expect(blankRows.flat()).toHaveLength(3563);
  expect(blankRows.flat().every(({ beadLetter }) => beadLetter === undefined)).toBe(true);

  const palette = setNativeSwatch(setNativeSwatch(blank, "A", "#123"), "B", "#abc");
  const first = paintNativePosition(palette, "1:1", "A");
  const marked = paintNativePosition(first, "1:2", "B");
  const painted = paintNativePosition(marked, "1:96", "B");

  const shifted = projectNativeRows(painted.geometry, 2);
  expect(shifted[0].slots.slice(0, 2).map(({ id }) => id)).toEqual(["1:3", "1:4"]);
  expect(shifted[0].slots.slice(-3).map(({ id }) => id)).toEqual(["1:96", "1:1", "1:2"]);
  expect(shifted[1].slots.slice(-2).map(({ id }) => id)).toEqual(["2:1", "2:2"]);
  expect(getNativeStringingRows(painted)[0].slice(0, 3).map(({ id, beadLetter }) => [id, beadLetter]))
    .toEqual([["1:1", "A"], ["1:2", "B"], ["1:3", undefined]]);
  expect(getNativeStringingRows(painted)[0].at(-1)).toMatchObject({ id: "1:96", beadLetter: "B" });
  expect(painted.geometry.firstRowMarkerId).toBe("1:2");
  expect(painted.geometry.designRows[0].slots.map(({ id }) => id)).toEqual(blank.geometry.designRows[0].slots.map(({ id }) => id));
});

test("painting and filling keep Skipped Stitches locked and share one Indicator Bead Swatch", () => {
  const palette = setNativeSwatch(setNativeSwatch(createPilotPattern("Taper"), "A", "#123"), "B", "#abc");
  expect(paintNativePosition(palette, "35:35", "A")).toBe(palette);
  expect(paintNativePosition(palette, "35:34", "C")).toBe(palette);
  const filled = fillNativePattern(palette, "A");
  const repainted = paintNativePosition(filled, "35:34", "B");
  const rows = getNativeStringingRows(repainted);
  const indicators = rows.flat().filter(({ role }) => role === "indicator-bead");

  expect(indicators).toHaveLength(44);
  expect(indicators.every(({ beadLetter }) => beadLetter === "B")).toBe(true);
  expect(indicators.filter(({ id }) => id === "38:37")).toHaveLength(1);
  expect(rows[34].find(({ id }) => id === "35:33")?.beadLetter).toBe("A");
  expect(rows[34].some(({ id }) => id === "35:35")).toBe(false);
  const refilled = getNativeStringingRows(fillNativePattern(repainted, "A")).flat();
  expect(refilled.every(({ beadLetter }) => beadLetter === "A")).toBe(true);
  expect(refilled.filter(({ role }) => role === "indicator-bead")).toHaveLength(44);
});

test("connected fill crosses the seam and adjacent staggered rows, and respects color and role boundaries", () => {
  let pattern = setNativeSwatch(setNativeSwatch(setNativeSwatch(createPilotPattern("Fill"), "A", "#fff"), "B", "#a00"), "C", "#00a");
  pattern = fillNativePattern(pattern, "A");
  for (const id of ["1:1", "1:96", "2:1", "1:5", "35:33", "35:36", "35:37"] as const) {
    pattern = paintNativePosition(pattern, id, "B");
  }

  const wrapped = fillConnectedArea(pattern, "1:1", "C");
  expect(wrapped.paint).toMatchObject({ "1:1": "C", "1:96": "C", "2:1": "C", "1:5": "B" });
  expect(fillConnectedArea(wrapped, "35:35", "C")).toBe(wrapped);
  expect(fillConnectedArea(wrapped, "35:36", "C")).toBe(wrapped);
  const besideTaper = fillConnectedArea(wrapped, "35:37", "C");
  expect(besideTaper.paint).toMatchObject({ "35:37": "C", "35:33": "B" });
  expect(besideTaper.paint["35:36"]).toBeUndefined();
  expect(besideTaper.indicatorBeadLetter).toBe("B");
});

test("either end of a staggered connection across the compensation seam fills the same area", () => {
  let pattern = setNativeSwatch(setNativeSwatch(setNativeSwatch(createPilotPattern("Compensated seam"), "A", "#fff"), "B", "#a00"), "C", "#00a");
  pattern = fillNativePattern(pattern, "A");
  pattern = paintNativePosition(paintNativePosition(pattern, "1:96", "B"), "2:1", "B");

  for (const seed of ["1:96", "2:1"] as const) {
    expect(fillConnectedArea(pattern, seed, "C").paint).toMatchObject({ "1:96": "C", "2:1": "C" });
  }
});
