import { expect, test } from "vitest";
import { projectNativeDesign } from "./native-spatial-map";
import { legacyPilotPatternGeometry } from "./pilot-pattern-geometry";
import { deriveNativeArtwork, deriveSavedNativeArtwork } from "./native-artwork";
import { createPilotPattern, fillNativePattern, paintNativePosition, setNativeSwatch } from "./native-pattern";

const palette = setNativeSwatch(setNativeSwatch(createPilotPattern("Taper"), "A", "#123"), "B", "#abc");
const filled = fillNativePattern(palette, "A");
const canonicalIds = filled.geometry.designRows.map(({ slots }) =>
  slots.filter(slot => slot.role !== "skipped-stitch").map(slot => slot.id),
);

test("Visual Preview positions and Stringing Order share the exact Design Rows and Terminal Bead", () => {
  const { rows, quantities, missingPositionIds } = deriveNativeArtwork(filled);
  expect(rows.map(row => row.positions.map(position => position.id)))
    .toEqual(filled.geometry.designRows.map(row => row.slots.map(slot => slot.id)));
  expect(rows.map(row => row.beads.map(bead => bead.id))).toEqual(canonicalIds);
  expect(rows.slice(-4).map(row => row.beads.length)).toEqual([89, 83, 78, 72]);
  const positions = rows.flatMap(row => row.positions);
  expect(positions.filter(position => position.role === "skipped-stitch")).toHaveLength(60);
  expect(positions.filter(position => position.linked)).toHaveLength(108);
  expect(positions.filter(position => position.role === "indicator-bead")).toHaveLength(44);
  expect(rows[37].beads[71]).toMatchObject({
    id: "38:96", role: "bead", linked: true, latticeRow: 39, latticeSlot: 95, beadLetter: "A", fill: "#112233",
  });
  expect(quantities).toEqual({ A: 3564 });
  expect(missingPositionIds).toEqual([]);
});

test("structural Bead Groups keep separate pairs and shared corners even with one Swatch", () => {
  const { rows } = deriveNativeArtwork(filled);
  expect(rows.map(row => row.groups.flatMap(group => group.beads.map(bead => bead.id))))
    .toEqual(canonicalIds);
  expect(rows[0].groups[1].beads.map(bead => bead.id)).toEqual(["1:2"]);
  expect(rows.slice(-4).map(row => row.groups.filter(group => group.role === "indicator-bead")
    .map(group => group.beads.map(bead => bead.slotNumber)))).toEqual([
    [[34, 36], [39, 41], [44, 46], [82, 84], [87, 89], [92, 94]],
    [[33, 36], [38, 41], [43, 46], [81, 84], [86, 89], [91, 94]],
    [[33, 37], [38, 42], [43, 47], [81, 85], [86, 90], [91, 95]],
    [[32, 37, 42, 47], [80, 85, 90, 95]],
  ]);
  expect(rows[37].groups.map(group => group.beads.length)).toEqual([31, 4, 32, 4, 1]);
});

test("First-Row Marker visibility isolates the saved identity without losing it when hidden", () => {
  const pattern = { ...filled, geometry: { ...filled.geometry, firstRowMarkerId: "1:4" as const } };
  const visible = deriveNativeArtwork(pattern);
  const hidden = deriveNativeArtwork({ ...pattern, showFirstRowMarker: false });
  expect(visible.rows[0].groups.map(group => group.beads.length)).toEqual([3, 1, 92]);
  expect(visible.rows[0].groups[1].beads[0].id).toBe("1:4");
  expect(hidden.rows[0].groups.map(group => group.beads.length)).toEqual([96]);
  expect(hidden.firstRowMarkerId).toBe("1:4");
  expect(hidden.showFirstRowMarker).toBe(false);
  expect(hidden.quantities).toEqual(visible.quantities);
});

test("Partial Stringing Quantities identify every missing color and prevent final derivation", () => {
  const unfinished = { ...palette, paint: { "1:1": "B", "38:1": "A" } };
  const artwork = deriveNativeArtwork(unfinished);
  const expected = canonicalIds.flat().filter(id => !Object.hasOwn(unfinished.paint, id));
  expect(artwork.missingPositionIds).toEqual(expected);
  expect(artwork.status).toBe("partial");
  expect(artwork.quantities).toEqual({ A: 1, B: 1 });
  expect(deriveSavedNativeArtwork({ pattern: unfinished, revision: "draft", version: 2 })).toBeUndefined();
});

test("the known legacy pilot and its upgraded copy with an unassigned Terminal Bead stay Partial", () => {
  const legacy = fillNativePattern({ ...palette, geometry: legacyPilotPatternGeometry }, "A");
  const upgraded = { ...legacy, geometry: filled.geometry };
  expect(deriveNativeArtwork(legacy)).toMatchObject({
    status: "partial", legacyPilot: true, missingPositionIds: [], quantities: { A: 3563 },
  });
  expect(deriveNativeArtwork(upgraded)).toMatchObject({
    status: "partial", legacyPilot: false, missingPositionIds: ["38:96"], quantities: { A: 3563 },
  });
  expect(deriveSavedNativeArtwork({ pattern: legacy, revision: "original", version: 1 })).toBeUndefined();
  expect(deriveSavedNativeArtwork({ pattern: upgraded, revision: "copy", version: 2 })).toBeUndefined();
});

test("mixed saved assignments survive Seam Offset and only a linked repaint unifies their Bead Letters", () => {
  const mixed = {
    ...setNativeSwatch(filled, "C", "#abc"),
    indicatorBeadLetter: "B",
    paint: { ...filled.paint, "1:1": "B", "38:1": "B", "38:2": "C", "38:96": "C" },
  };
  const preview = deriveNativeArtwork(mixed);
  expect(preview.status).toBe("complete");
  expect(preview).not.toHaveProperty("revision");
  const saved = deriveSavedNativeArtwork({ pattern: mixed, revision: "mixed", version: 2 });
  expect(saved).toEqual({ ...preview, revision: "mixed" });
  const last = preview.rows[37];
  expect(last.groups.flatMap(group => group.beads.map(bead => [bead.id, group.beadLetter])))
    .toEqual(last.beads.map(bead => [bead.id, bead.beadLetter]));
  expect(last.groups.map(group => [group.beadLetter, group.beads.length])).toEqual([
    ["B", 1], ["C", 1], ["A", 29], ["B", 4], ["A", 32], ["B", 4], ["C", 1],
  ]);
  expect(last.beads.slice(-2).map(({ id, beadLetter, fill }) => [id, beadLetter, fill])).toEqual([
    ["38:95", "B", "#aabbcc"], ["38:96", "C", "#aabbcc"],
  ]);
  expect(preview.quantities).toEqual({ A: 3516, B: 46, C: 2 });
  const shifted = projectNativeDesign(mixed.geometry, 94);
  expect(shifted.bands[0].slots[0].id).toBe("1:95");
  expect(deriveNativeArtwork(mixed)).toEqual(preview);

  const repainted = deriveNativeArtwork(paintNativePosition(mixed, "38:96", "C"));
  expect(repainted.quantities).toEqual({ A: 3455, B: 1, C: 108 });
  expect(repainted.rows.flatMap(row => row.beads).filter(bead => bead.beadLetter === "C").map(bead => bead.id))
    .toEqual(preview.rows.flatMap(row => row.beads).filter(bead => bead.linked).map(bead => bead.id));
  expect(saved?.quantities).toEqual({ A: 3516, B: 46, C: 2 });

  const paint: Partial<typeof mixed.paint> = { ...mixed.paint };
  delete paint["38:96"];
  const incomplete = deriveNativeArtwork({ ...mixed, paint });
  expect(incomplete.missingPositionIds).toEqual(["38:96"]);
  expect(incomplete.quantities).toEqual({ A: 3516, B: 46, C: 1 });
});
