import { expect, test } from "vitest";
import { deriveNativeArtwork } from "./native-artwork";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  getPositionBeadLetter,
  paintNativePosition,
  setLinkedColorSwatch,
  setNativeSwatch,
} from "./native-pattern";
import { projectNativeDesign } from "./native-spatial-map";

test("a blank pilot Pattern owns explicit geometry and keeps canonical Stringing Order when the Seam Offset changes", () => {
  const blank = createPilotPattern("  Asymmetric motif  ");
  expect(blank.name).toBe("Asymmetric motif");
  expect(blank.geometry.dimensions).toEqual({
    stitchesAround: 95, designRowCount: 38, beadSize: "8/0", bottomDepth: 4,
  });
  expect(blank.geometry.firstRowMarkerId).toBe("1:2");
  const blankRows = deriveNativeArtwork(blank).rows.map(row => row.beads);
  expect(blankRows.flat()).toHaveLength(3564);
  expect(blankRows.flat().every(({ beadLetter }) => beadLetter === undefined)).toBe(true);

  const palette = setNativeSwatch(setNativeSwatch(blank, "A", "#123"), "B", "#abc");
  const first = paintNativePosition(palette, "1:1", "A");
  const marked = paintNativePosition(first, "1:2", "B");
  const painted = paintNativePosition(marked, "1:96", "B");

  const shifted = projectNativeDesign(painted.geometry, 2);
  const bandIds = (index: number) => shifted.bands[index].runs.flatMap(({ slots }) => slots.map(({ id }) => id));
  expect(bandIds(0).slice(0, 2)).toEqual(["1:3", "1:4"]);
  expect(bandIds(0).at(-1)).toBe("1:96");
  expect(bandIds(1).slice(-3)).toEqual(["2:95", "1:1", "1:2"]);
  expect(bandIds(2).slice(-2)).toEqual(["2:1", "2:2"]);
  const firstRow = deriveNativeArtwork(painted).rows[0].beads;
  expect(firstRow.slice(0, 3).map(({ id, beadLetter }) => [id, beadLetter]))
    .toEqual([["1:1", "A"], ["1:2", "B"], ["1:3", undefined]]);
  expect(firstRow.at(-1)).toMatchObject({ id: "1:96", beadLetter: "B" });
  expect(painted.geometry.firstRowMarkerId).toBe("1:2");
  expect(painted.geometry.designRows[0].slots.map(({ id }) => id)).toEqual(blank.geometry.designRows[0].slots.map(({ id }) => id));
});

test("painting the Terminal Bead links 108 physical beads while preserving their roles", () => {
  const palette = setNativeSwatch(setNativeSwatch(createPilotPattern("Terminal"), "A", "#fff"), "B", "#a00");
  const filled = fillNativePattern(palette, "A");
  const pattern = paintNativePosition(filled, "38:96", "B");
  const artwork = deriveNativeArtwork(pattern);
  expect(deriveNativeArtwork(palette).rows.at(-1)?.beads.at(-1)).toMatchObject({ id: "38:96", beadLetter: undefined });
  expect(artwork.rows.at(-1)?.beads.slice(-2)).toMatchObject([
    { id: "38:95", role: "indicator-bead", beadLetter: "B" },
    { id: "38:96", role: "bead", beadLetter: "B" },
  ]);
  expect(artwork.quantities).toEqual({ A: 3456, B: 108 });
  const colored = artwork.rows.flatMap(row => row.beads).filter(({ beadLetter }) => beadLetter === "B");
  expect(colored.filter(({ role }) => role === "indicator-bead")).toHaveLength(44);
  expect(artwork.rows.at(-1)?.beads.every(({ beadLetter }) => beadLetter === "B")).toBe(true);
  expect(pattern.geometry).toBe(filled.geometry);
  expect(deriveNativeArtwork(filled).quantities).toEqual({ A: 3564 });
  expect(deriveNativeArtwork(palette).quantities).toEqual({});
  const previewTerminal = projectNativeDesign(pattern.geometry).bands.at(-1)?.slots[0];
  expect(previewTerminal?.id).toBe("38:96");
  expect(previewTerminal && getPositionBeadLetter(pattern, previewTerminal)).toBe("B");
});

test("reference cuts preserve every position and put the Terminal Bead in its explicit lattice band", () => {
  const { geometry } = createPilotPattern("Seam");
  const byCut = new Map([
    [0, { topCount: 96, terminalBand: 38, terminalX: 94 + 2 / 3 }],
    [95, { topCount: 1, terminalBand: 39, terminalX: 95 }],
    [90, { topCount: 6, terminalBand: 38, terminalX: 4 + 2 / 3 }],
    [85, { topCount: 11, terminalBand: 38, terminalX: 9 + 2 / 3 }],
  ]);
  for (let cut = 0; cut <= 95; cut++) {
    const { bands } = projectNativeDesign(geometry, cut);
    const projected = bands.flatMap(({ index, runs }) => runs.flatMap(({ slots }) => slots.map((slot) => ({ ...slot, band: index }))));
    expect(new Set(projected.map(({ id }) => id)).size).toBe(3624);
    expect(new Set(projected.map(({ x, band }) => `${x.toFixed(5)}:${band}`)).size).toBe(3624);
    expect(projected.find(({ id }) => id === "35:35")?.role).toBe("skipped-stitch");
    for (const { index, runs } of bands) {
      expect(runs[0].slots[0].x % 1).toBeCloseTo((index % 3) / 3, 12);
      if (runs.length !== 2) continue;
      const gap = runs[1].slots[0].x - runs[0].slots.at(-1)!.x;
      expect(gap).toBeCloseTo(1, 2);
    }
    const reference = byCut.get(cut);
    if (!reference) continue;
    expect(bands[0].runs.flatMap(({ slots }) => slots)).toHaveLength(reference.topCount);
    const terminal = projected.find(({ id }) => id === "38:96");
    expect(terminal?.band).toBe(reference.terminalBand);
    expect(terminal?.x).toBeCloseTo(reference.terminalX, 3);
  }
});

test("painting and filling keep Skipped Stitches locked and share one Indicator Bead Swatch", () => {
  const palette = setNativeSwatch(setNativeSwatch(createPilotPattern("Taper"), "A", "#123"), "B", "#abc");
  expect(paintNativePosition(palette, "35:35", "A")).toBe(palette);
  expect(paintNativePosition(palette, "35:34", "C")).toBe(palette);
  const filled = fillNativePattern(palette, "A");
  const repainted = paintNativePosition(filled, "35:34", "B");
  const rows = deriveNativeArtwork(repainted).rows.map(row => row.beads);
  const indicators = rows.flat().filter(({ role }) => role === "indicator-bead");

  expect(indicators).toHaveLength(44);
  expect(indicators.every(({ beadLetter }) => beadLetter === "B")).toBe(true);
  expect(indicators.filter(({ id }) => id === "38:37")).toHaveLength(1);
  expect(rows[34].find(({ id }) => id === "35:33")?.beadLetter).toBe("A");
  expect(rows[34].some(({ id }) => id === "35:35")).toBe(false);
  const refilled = deriveNativeArtwork(fillNativePattern(repainted, "A")).rows.flatMap(row => row.beads);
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
  expect(fillConnectedArea(wrapped, "35:36", "C").indicatorBeadLetter).toBe("C");
  const besideTaper = fillConnectedArea(wrapped, "35:37", "C");
  expect(besideTaper.paint).toMatchObject({ "35:37": "C", "35:33": "B" });
  expect(besideTaper.paint["35:36"]).toBeUndefined();
  expect(besideTaper.indicatorBeadLetter).toBe("B");
});

test("connected fill follows spatial contacts at both Spiral Compensation transitions", () => {
  let pattern = setNativeSwatch(setNativeSwatch(setNativeSwatch(createPilotPattern("Compensated seam"), "A", "#fff"), "B", "#a00"), "C", "#00a");
  pattern = fillNativePattern(pattern, "A");
  for (const id of ["1:96", "2:95", "2:1", "3:1", "4:96"] as const) {
    pattern = paintNativePosition(pattern, id, "B");
  }

  for (const seed of ["1:96", "2:95"] as const) {
    expect(fillConnectedArea(pattern, seed, "C").paint).toMatchObject({ "1:96": "C", "2:95": "C", "2:1": "B" });
  }
  expect(fillConnectedArea(pattern, "4:96", "C").paint).toMatchObject({ "3:1": "C", "4:96": "C", "1:96": "B" });
});

test("connected fill colors the linked group without flooding from remote linked beads", () => {
  const base = setNativeSwatch(setNativeSwatch(setNativeSwatch(createPilotPattern("Linked fill"), "A", "#fff"), "B", "#a00"), "C", "#00a");
  const filled = fillNativePattern(base, "B");
  const legacy = {
    ...filled,
    paint: { ...filled.paint, "37:1": "A", "38:1": "A", "35:33": "A" },
  };
  const linked = fillConnectedArea(legacy, "38:96", "C");
  expect(deriveNativeArtwork(linked).quantities).toEqual({ A: 2, B: 3454, C: 108 });
  expect(linked.paint["37:1"]).toBe("A");
  expect(fillConnectedArea(legacy, "35:34", "C")).toEqual(linked);
  expect(fillConnectedArea(legacy, "38:1", "C")).toEqual(linked);

  const connected = fillConnectedArea(legacy, "37:1", "C");
  expect(deriveNativeArtwork(connected).quantities).toEqual({ A: 1, B: 3454, C: 109 });
  expect(connected.paint["35:33"]).toBe("A");
});

test("an explicit linked edit normalizes a mixed Pattern even when the Swatch matches the target", () => {
  const palette = setNativeSwatch(setNativeSwatch(createPilotPattern("Mixed"), "A", "#fff"), "B", "#a00");
  const uniform = fillNativePattern(palette, "A");
  const mixed = { ...uniform, paint: { ...uniform.paint, "38:1": "B" } };
  expect(paintNativePosition(mixed, "38:96", "A")).toEqual(uniform);
  expect(setLinkedColorSwatch(mixed, "A")).toEqual(uniform);
  expect(fillConnectedArea(mixed, "38:96", "A")).toEqual(uniform);
  expect(mixed.paint["38:1"]).toBe("B");
  expect(paintNativePosition(uniform, "38:96", "A")).toBe(uniform);
});

test("display spacing for an alternate Spiral Compensation phase leaves canonical fill contacts intact", () => {
  const base = setNativeSwatch(setNativeSwatch(createPilotPattern("Alternate phase"), "A", "#fff"), "B", "#a00");
  const designRows = [5, 6, 5, 6].map((width, index) => {
    const rowNumber = index + 1;
    const slots = Array.from({ length: width }, (_, column) => ({
      id: `${rowNumber}:${column + 1}` as const, slotNumber: column + 1, role: "bead" as const,
    }));
    return { rowNumber, slots };
  });
  const geometry = {
    dimensions: { stitchesAround: 5, designRowCount: 4, beadSize: "8/0", bottomDepth: 0 },
    designRows, firstRowMarkerId: "1:2" as const,
  };
  const shifted = projectNativeDesign(geometry, 2);
  const mixedBand = shifted.bands[1].slots;
  expect(mixedBand.map(({ id }) => id)).toEqual(["2:3", "2:4", "2:5", "2:6", "1:1", "1:2"]);
  expect(mixedBand[4].x - mixedBand[3].x).toBeCloseTo(1, 5);

  const pattern = { ...base, geometry, paint: { "1:1": "A", "2:1": "A", "2:2": "A" } };
  const filled = fillConnectedArea(pattern, "1:1", "B");
  // The other A bead is horizontally adjacent to 2:1, so use different paint
  // on 2:1 to isolate the apparent shifted contact with 2:2.
  expect(filled.paint).toEqual({ "1:1": "B", "2:1": "B", "2:2": "B" });
  const isolated = { ...pattern, paint: { "1:1": "A", "2:2": "A" } };
  expect(fillConnectedArea(isolated, "1:1", "B").paint).toEqual({ "1:1": "B", "2:2": "A" });
});

test("connected fill does not cross a color barrier when a legacy Pattern is one stitch around", () => {
  const base = setNativeSwatch(setNativeSwatch(setNativeSwatch(createPilotPattern("One stitch"), "A", "#fff"), "B", "#a00"), "C", "#00a");
  const geometry = {
    dimensions: { stitchesAround: 1, designRowCount: 3, beadSize: "8/0", bottomDepth: 0 },
    designRows: [1, 2, 3].map((rowNumber) => ({
      rowNumber, slots: [{ id: `${rowNumber}:1` as const, slotNumber: 1, role: "bead" as const }],
    })),
    firstRowMarkerId: "1:1" as const,
  };
  const pattern = { ...base, geometry, paint: { "1:1": "A", "2:1": "B", "3:1": "A" } };
  expect(fillConnectedArea(pattern, "1:1", "C").paint).toEqual({ "1:1": "C", "2:1": "B", "3:1": "A" });
});
