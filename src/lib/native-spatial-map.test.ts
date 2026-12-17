import { expect, test } from "vitest";
import { createPilotPattern, findNativeMotif } from "./native-pattern";
import { getCanonicalContacts, projectNativeDesign, snapNativeMotifTranslation } from "./native-spatial-map";

test("a multicolored motif follows canonical contacts across the seam and Spiral Compensation", () => {
  const pattern = {
    ...createPilotPattern("Seam motif"),
    swatches: { A: "#abc", B: "#a00", C: "#00a" },
    paint: { "1:1": "B", "1:96": "C", "2:95": "B", "2:1": "A", "3:1": "B", "4:96": "C" },
  };
  const background = new Set(["A"]);
  expect(findNativeMotif(pattern, "1:1", background)).toEqual(new Set(["1:1", "1:96", "2:95"]));
  expect(findNativeMotif(pattern, "4:96", background)).toEqual(new Set(["4:96", "3:1"]));
  expect(findNativeMotif(pattern, "1:96", new Set(["A", "C"]))).toEqual(new Set());
  expect(findNativeMotif(pattern, "1:96", background)).toEqual(new Set(["1:1", "1:96", "2:95"]));
});

test("projected targets retain their Position IDs through a Seam Offset", () => {
  const { geometry } = createPilotPattern("Targets");
  const shifted = projectNativeDesign(geometry, 2);
  expect(shifted.getProjectedPosition("1:1")).toMatchObject({ bandIndex: 1, slot: { id: "1:1" } });
  expect(shifted.bands[1].runs[1].slots[0].id).toBe("1:1");
  expect(shifted.bands[1].runs[0].slots[92].id).toBe("2:95");
  expect(shifted.bands[1].runs[0].slots).toHaveLength(93);
});

test("motif detection excludes background, Unassigned positions, Skipped Stitches, and the Linked Color Group", () => {
  const pattern = {
    ...createPilotPattern("Taper"),
    swatches: { A: "#abc", B: "#a00", C: "#00a" },
    indicatorBeadLetter: "B",
    paint: { "35:32": "A", "35:33": "B", "35:37": "C", "37:1": "B", "38:1": "C", "38:96": "B" },
  };
  const background = new Set(["A"]);
  expect(findNativeMotif(pattern, "35:33", background)).toEqual(new Set(["35:33"]));
  expect(findNativeMotif(pattern, "35:37", background)).toEqual(new Set(["35:37"]));
  expect(findNativeMotif(pattern, "37:1", background)).toEqual(new Set(["37:1"]));
  for (const id of ["35:31", "35:32", "35:34", "35:35", "38:1", "38:96"] as const) {
    expect(findNativeMotif(pattern, id, background)).toEqual(new Set());
  }
});

test("the Terminal Bead has its modeled end contact even when the projection puts other beads nearby", () => {
  const { geometry } = createPilotPattern("Terminal contact");
  const shifted = projectNativeDesign(geometry, 2);
  expect(shifted.getDisplayNeighbor("38:96", "ArrowRight")).toBe("38:1");
  expect(getCanonicalContacts(geometry, "38:96").map(({ id }) => id)).toEqual(["38:95"]);
  expect(getCanonicalContacts(geometry, "38:95").map(({ id }) => id)).toContain("38:96");
});

test("a motif snaps to the face under its translated center including tips and distant phase resets", () => {
  expect(snapNativeMotifTranslation(9.57, 3 - 0.28 / 1.1)).toEqual({ columns: 8, bands: 3 });
  expect(snapNativeMotifTranslation(8.95, 3 + 0.66 / 1.1)).toEqual({ columns: 8, bands: 3 });
  expect(snapNativeMotifTranslation(0, 33)).toEqual({ columns: -11, bands: 33 });
});
