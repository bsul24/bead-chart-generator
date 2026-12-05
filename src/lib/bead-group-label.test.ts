import { expect, test } from "vitest";
import { formatBeadGroupLabel } from "./bead-group-label";

test.each([
  [12, "C", undefined, "(12)C"],
  [2, "D", undefined, "(2)D"],
  [2, "D", "D", "(2)IB"],
  [6, "D", "D", "(6)IB"],
  [3, "D", "D", "(3)D"],
  [6, "B", "D", "(6)B"],
  [Number.MAX_SAFE_INTEGER, "W", "W", "(9007199254740991)W"],
])("formats count %i, letter %s, designation %s as %s", (count, color, designation, label) => {
  expect(formatBeadGroupLabel({ count, color }, designation)).toBe(label);
});
