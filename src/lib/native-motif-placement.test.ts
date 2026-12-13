import { expect, test } from "vitest";
import { createPilotPattern } from "./native-pattern";
import { applyNativeMotifPlacement, validateNativeMotifPlacement } from "./native-motif-placement";
import { commitNativeEdit, createNativeEditingSession, redoNativeEdit, undoNativeEdit } from "./native-editing-session";
import type { PositionId } from "../types/pattern";

const base = {
  ...createPilotPattern("Placement"),
  swatches: { A: "#abc", B: "#a00", C: "#00a" },
};

test("an overlapping move snapshots colors, restores only vacated sources, and undoes exactly", () => {
  const pattern = { ...base, paint: { "2:10": "B", "2:11": "C", "2:12": "A" } };
  const selection = new Set<PositionId>(["2:10", "2:11"]);
  const preview = validateNativeMotifPlacement(pattern, selection, { columns: 1, bands: 0 }, "move", "A");
  expect(preview.status).toBe("valid");
  expect(preview.overwrites).toEqual(new Set(["2:11", "2:12"]));
  const start = createNativeEditingSession(1, pattern);
  const moved = commitNativeEdit(start, (current) => applyNativeMotifPlacement(current, preview) ?? current);
  expect(moved.pattern.paint).toEqual({ "2:10": "A", "2:11": "B", "2:12": "C" });
  expect(moved.pattern.geometry).toBe(pattern.geometry);
  const undone = undoNativeEdit(moved);
  expect(undone.pattern).toBe(pattern);
  expect(redoNativeEdit(undone).pattern).toBe(moved.pattern);
});

test("one-band movement preserves an asymmetric multicolored group across compensation", () => {
  const paint = { "3:20": "B", "3:21": "C", "4:20": "C", "4:21": "B", "3:40": "B" };
  const pattern = { ...base, paint };
  const placement = validateNativeMotifPlacement(pattern, new Set(Object.keys(paint) as PositionId[]),
    { columns: 0, bands: 1 }, "move");
  expect(placement.status).toBe("valid");
  expect(applyNativeMotifPlacement(pattern, placement)?.paint).toEqual({
    "4:21": "B", "4:22": "C", "5:20": "C", "5:21": "B", "4:41": "B",
  });
});

test("an asymmetric motif moves through the spiral join and a seam-spanning motif can move off it", () => {
  const crossing = { ...base, paint: { "4:94": "B", "4:95": "C", "5:94": "B" } };
  const landing = validateNativeMotifPlacement(crossing, new Set(["4:94", "4:95", "5:94"]),
    { columns: 3, bands: 0 }, "move");
  expect(landing.status).toBe("valid");
  expect(applyNativeMotifPlacement(crossing, landing)?.paint).toEqual({ "3:1": "B", "3:2": "C", "4:2": "B" });

  const spanning = { ...base, paint: { "1:1": "B", "1:96": "C", "2:95": "B" } };
  const inward = validateNativeMotifPlacement(spanning, new Set(["1:1", "1:96", "2:95"]),
    { columns: -3, bands: 0 }, "move");
  expect(inward.status).toBe("valid");
  expect(applyNativeMotifPlacement(spanning, inward)?.paint).toEqual({ "2:93": "B", "1:93": "C", "2:92": "B" });
});

test("a partial move clips at canonical boundaries and preserves exact final-row and Terminal Bead paint", () => {
  const pattern = {
    ...base, indicatorBeadLetter: "A",
    paint: { "36:10": "B", "37:11": "C", "38:11": "A", "38:95": "B", "38:96": "C" },
  };
  const selection = new Set<PositionId>(["36:10", "37:11"]);
  const preview = validateNativeMotifPlacement(pattern, selection, { columns: 0, bands: 1 }, "move");
  expect(preview.status).toBe("valid");
  expect(preview.clipped).toBe(1);
  const start = createNativeEditingSession(1, pattern);
  const moved = commitNativeEdit(start, (current) => applyNativeMotifPlacement(current, preview) ?? current);
  expect(moved.pattern.paint).toEqual({ "37:11": "B", "38:11": "A", "38:95": "B", "38:96": "C" });
  expect(moved.pattern.indicatorBeadLetter).toBe("A");
  const undo = undoNativeEdit(moved);
  expect(undo.pattern.paint).toEqual(pattern.paint);
  expect(redoNativeEdit(undo).pattern.paint).toEqual(moved.pattern.paint);

  const fullyClipped = validateNativeMotifPlacement(pattern, selection, { columns: 0, bands: 4 }, "duplicate");
  expect(fullyClipped.status).toBe("clipped");
  expect(commitNativeEdit(undo, (current) => applyNativeMotifPlacement(current, fullyClipped) ?? current)).toBe(undo);
});

test("internal Skipped Stitches, Linked Color Group targets, and duplicate source overlaps reject atomically", () => {
  const pattern = { ...base, paint: { "35:29": "B", "35:30": "C", "35:31": "A" } };
  const selection = new Set<PositionId>(["35:29", "35:30"]);
  for (const [columns, mode, reason] of [
    [5, "move", /Skipped Stitch/],
    [4, "move", /Linked Color Group/],
    [1, "duplicate", /overlaps its source/],
  ] as const) {
    const blocked = validateNativeMotifPlacement(pattern, selection, { columns, bands: 0 }, mode);
    expect(blocked).toMatchObject({ status: "blocked", reason: expect.stringMatching(reason) });
    expect(applyNativeMotifPlacement(pattern, blocked)).toBeUndefined();
  }
});

test("duplication overwrites other assignments, clips at the top, and preserves Redo through no-ops", () => {
  const pattern = { ...base, paint: { "1:10": "C", "2:10": "B", "1:15": "A" } };
  const selection = new Set<PositionId>(["1:10", "2:10"]);
  const placement = validateNativeMotifPlacement(pattern, selection, { columns: 5, bands: -1 }, "duplicate");
  expect(placement.status).toBe("valid");
  expect(placement.clipped).toBe(1);
  expect(placement.overwrites).toEqual(new Set(["1:15"]));
  const start = createNativeEditingSession(1, pattern);
  const copied = commitNativeEdit(start, (current) => applyNativeMotifPlacement(current, placement) ?? current);
  expect(copied.pattern.paint).toEqual({ ...pattern.paint, "1:15": "B" });
  const undo = undoNativeEdit(copied);
  expect(undo.pattern).toBe(pattern);
  expect(redoNativeEdit(undo).pattern).toBe(copied.pattern);
  const noOp = validateNativeMotifPlacement(pattern, selection, { columns: 0, bands: 0 }, "move");
  expect(commitNativeEdit(undo, (current) => applyNativeMotifPlacement(current, noOp) ?? current)).toBe(undo);
  expect(commitNativeEdit(undo, (current) => applyNativeMotifPlacement(current, placement) ?? current).redo).toBeUndefined();
  expect(applyNativeMotifPlacement(copied.pattern, placement)).toBeUndefined();
});

test("ambiguous destinations in explicit alternate compensation geometry reject atomically", () => {
  const geometry = {
    ...base.geometry, terminalPlacement: undefined,
    dimensions: { ...base.geometry.dimensions, stitchesAround: 5, designRowCount: 4, bottomDepth: 0 },
    designRows: [5, 6, 5, 6].map((width, index) => ({
      rowNumber: index + 1,
      slots: Array.from({ length: width }, (_, column) => ({
        id: `${index + 1}:${column + 1}` as const, slotNumber: column + 1, role: "bead" as const,
      })),
    })),
  };
  const pattern = { ...base, geometry, paint: { "2:4": "C", "2:5": "B" } };
  const placement = validateNativeMotifPlacement(pattern, new Set(["2:4", "2:5"]), { columns: 1, bands: 0 }, "move");
  expect(placement).toMatchObject({ status: "blocked", reason: expect.stringMatching(/unique position/) });
  expect(applyNativeMotifPlacement(pattern, placement)).toBeUndefined();
});
