import { expect, test } from "vitest";
import { reconcileOutlines } from "./bead-group-outlines";
import { importPattern } from "./pattern-import";

function importRows(...rows: string[]) {
  const source = [
    "Download PDF", "Synthetic", "Design Info", `Height: ${rows.length} rows`, "Instructions",
    ...rows.flatMap((groups, index) => [`Section ${index + 1}`, groups]),
  ].join("\n");
  const { lastImport, error } = importPattern(source);
  if (!lastImport) throw new Error(error);
  return lastImport.pattern.rows;
}

test("keeps Outlines only on Crochet Rows with identical ordered instructions after re-import", () => {
  const previous = importRows("2A 2A", "3B 6C", "4D 7E", "1F", "9G");
  const corrected = importRows("2 A   2 A", "3B 6D", "7E 4D", "2F");
  const result = reconcileOutlines({
    "r1-g2": "#112233",
    "r2-g1": "#445566",
    "r3-g2": "#778899",
    "r5-g1": "#abcdef",
  }, previous, corrected);

  expect(result).toEqual({
    outlines: { "r1-g2": "#112233" },
    changedOutlinedRows: [2, 3],
  });
});
