import { expect, test } from "vitest";
import type { PatternRow } from "../types/pattern";
import { deriveStringingSections } from "./stringing-sections";

function crochetRows(height: number): PatternRow[] {
  return Array.from({ length: height }, (_, index) => {
    const number = index + 1;
    return {
      number,
      groups: [
        { id: `r${number}-g1`, count: 2, color: "A" },
        { id: `r${number}-g2`, count: 2, color: "A" },
        { id: `r${number}-g3`, count: 3, color: "B" },
      ],
    };
  });
}

test("defaults to seven Crochet Rows and merges the final partial Stringing Section", () => {
  const rows = crochetRows(38);
  const originalRows = structuredClone(rows);
  const result = deriveStringingSections(rows);

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.sections.map(({ number, rows }) => [number, rows.map((row) => row.number)])).toEqual([
    [1, [7, 6, 5, 4, 3, 2, 1]],
    [2, [14, 13, 12, 11, 10, 9, 8]],
    [3, [21, 20, 19, 18, 17, 16, 15]],
    [4, [28, 27, 26, 25, 24, 23, 22]],
    [5, [38, 37, 36, 35, 34, 33, 32, 31, 30, 29]],
  ]);
  for (const row of result.sections.flatMap((section) => section.rows)) {
    expect(row.groups).toEqual(originalRows[row.number - 1].groups);
  }
  expect(rows).toEqual(originalRows);
});

test("keeps the final partial Stringing Section separate when merging is off", () => {
  const result = deriveStringingSections(crochetRows(38), {
    rowsPerSection: 7,
    mergeFinalPartialSection: false,
  });

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.sections.map((section) => section.rows.length)).toEqual([7, 7, 7, 7, 7, 3]);
  expect(result.sections.at(-1)?.rows.map((row) => row.number)).toEqual([38, 37, 36]);
});

test.each([
  [14, 7, [7, 7]],
  [7, 7, [7]],
  [3, 7, [3]],
  [3, Number.MAX_SAFE_INTEGER + 1, [3]],
  [3, 1, [1, 1, 1]],
])("groups %i Crochet Rows at %i per Stringing Section", (height, rowsPerSection, sizes) => {
  const result = deriveStringingSections(crochetRows(height), {
    rowsPerSection,
    mergeFinalPartialSection: true,
  });

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.sections.map((section) => section.rows.length)).toEqual(sizes);
});

test("rejects invalid settings for Crochet Rows per Stringing Section with correction guidance", () => {
  for (const rowsPerSection of [2.5, 0, -1, NaN, Infinity]) {
    expect(deriveStringingSections(crochetRows(3), {
      rowsPerSection,
      mergeFinalPartialSection: true,
    })).toEqual({ ok: false, error: expect.stringMatching(/enter a positive whole number/i) });
  }
});
