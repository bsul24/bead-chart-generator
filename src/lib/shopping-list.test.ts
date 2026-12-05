import { expect, test } from "vitest";
import { parsePattern } from "./parser";
import { findShoppingListDiscrepancies } from "./shopping-list";

function importPattern(shoppingList = "") {
  const result = parsePattern(`Sample Pattern
    Design Info
    Height: 2 rows
    ${shoppingList}
    Instructions
    Section 1
    2A 2A 3B
    Section 2
    6A 4B 1C`);
  if (!result.ok) throw new Error(result.error);
  return result.pattern;
}

test("compares supplied totals with original Bead Letters and counts across Crochet Rows", () => {
  const pattern = importPattern(`Shopping List
    A 11 beads
    B 5 beads
    C 1 bead`);

  expect(findShoppingListDiscrepancies(pattern)).toEqual([
    { letter: "A", shoppingListTotal: 11, instructionTotal: 10n },
    { letter: "B", shoppingListTotal: 5, instructionTotal: 7n },
  ]);
});

test("reports no discrepancies when source shopping-list totals are absent", () => {
  expect(findShoppingListDiscrepancies(importPattern())).toEqual([]);
});

test("compares only supplied totals, counting zero beads for a letter absent from the instructions", () => {
  const pattern = importPattern(`Shopping List
    D 3 beads
    E 0 beads`);

  expect(findShoppingListDiscrepancies(pattern)).toEqual([
    { letter: "D", shoppingListTotal: 3, instructionTotal: 0n },
  ]);
});
