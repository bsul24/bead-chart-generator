import { expect, test } from "vitest";
import { getBeadLetters, getSwatch, reconcileSwatches } from "./swatches";

test("keeps valid edits, seeds unassigned or invalid Swatches, and drops removed Swatches", () => {
  const previous = { A: "#BaD", B: "invalid", C: "", E: "#555555" };
  const original = { A: "#111111", B: "#222222", C: "#333333", D: "#444444" };
  expect(reconcileSwatches(["A", "B", "C", "D"], previous, original)).toEqual({
    A: "#bbaadd",
    B: "#222222",
    C: "#333333",
    D: "#444444",
  });
});

test("returns unique Bead Letters in alphabetical order across Crochet Rows", () => {
  expect(getBeadLetters([
    { number: 1, groups: [
      { id: "r1-g1", count: 1, color: "C" },
      { id: "r1-g2", count: 2, color: "C" },
      { id: "r1-g3", count: 3, color: "A" },
    ] },
    { number: 2, groups: [
      { id: "r2-g1", count: 4, color: "B" },
      { id: "r2-g2", count: 5, color: "A" },
    ] },
  ])).toEqual(["A", "B", "C"]);
});

test("distinguishes a missing or invalid Swatch from an assignment matching the preview placeholder", () => {
  expect(getSwatch().status).toBe("unassigned");
  expect(getSwatch("  ").status).toBe("unassigned");
  expect(getSwatch("#ba").status).toBe("invalid");
  expect(getSwatch("#dbe5df80").status).toBe("invalid");
  expect(getSwatch("red").status).toBe("invalid");
  expect(getSwatch("#1580BZ").status).toBe("invalid");
  expect(getSwatch(" DBE5DF ")).toEqual({ status: "assigned", fill: "#dbe5df" });
});

test("expands shorthand hex to a normalized six-digit fill", () => {
  expect(getSwatch("#BaD")).toEqual({ status: "assigned", fill: "#bbaadd" });
});
