import type { Pattern, PatternRow } from "../types/pattern";

export const previewPlaceholderFill = "#dbe5df";

export function getBeadLetters(rows: PatternRow[]): string[] {
  const letters = new Set<string>();
  for (const row of rows) {
    for (const group of row.groups) letters.add(group.color);
  }
  return [...letters].sort();
}

type SwatchState =
  | { status: "unassigned" | "invalid"; fill?: never }
  | { status: "assigned"; fill: string };

export function normalizeSixDigitHex(input: string): string | undefined {
  const hex = input.trim().toLowerCase().match(/^#?([0-9a-f]{6})$/)?.[1];
  return hex && `#${hex}`;
}

export function getSwatch(input?: string): SwatchState {
  const value = input?.trim().toLowerCase();
  if (!value) return { status: "unassigned" };

  const fullHex = normalizeSixDigitHex(value);
  if (fullHex) return { status: "assigned", fill: fullHex };

  const shortHex = value.match(/^#([0-9a-f]{3})$/)?.[1];
  if (shortHex) {
    const expanded = Array.from(shortHex, (digit) => digit.repeat(2)).join("");
    return { status: "assigned", fill: `#${expanded}` };
  }

  return { status: "invalid" };
}

export function reconcileSwatches(
  letters: string[],
  previous: Pattern["colors"],
  original: Pattern["colors"],
): Pattern["colors"] {
  const colors: Pattern["colors"] = {};
  for (const letter of letters) {
    const fill = getSwatch(previous[letter]).fill ?? original[letter];
    if (fill) colors[letter] = fill;
  }
  return colors;
}
