import type { Pattern } from "../types/pattern";

type ShoppingListDiscrepancy = {
  letter: string;
  shoppingListTotal: number;
  instructionTotal: bigint;
};

export function findShoppingListDiscrepancies(pattern: Pattern): ShoppingListDiscrepancy[] {
  if (!pattern.shoppingList) return [];

  const instructionTotals = new Map<string, bigint>();
  for (const row of pattern.rows) {
    for (const { color: letter, count } of row.groups) {
      instructionTotals.set(letter, (instructionTotals.get(letter) ?? 0n) + BigInt(count));
    }
  }

  const discrepancies: ShoppingListDiscrepancy[] = [];
  for (const [letter, shoppingListTotal] of Object.entries(pattern.shoppingList)) {
    const instructionTotal = instructionTotals.get(letter) ?? 0n;
    if (instructionTotal !== BigInt(shoppingListTotal)) {
      discrepancies.push({ letter, shoppingListTotal, instructionTotal });
    }
  }
  return discrepancies;
}
