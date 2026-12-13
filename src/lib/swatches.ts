import type { Pattern, PatternRow } from "../types/pattern";
import { normalizeHexColor } from "./hex-color";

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

export function getSwatch(input?: string): SwatchState {
  const value = input?.trim();
  if (!value) return { status: "unassigned" };

  const fill = normalizeHexColor(value);
  return fill ? { status: "assigned", fill } : { status: "invalid" };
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

export function getLabelColor(fill: string): string {
  const [red, green, blue] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(fill.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  // Pick the higher-contrast text color for the assigned fill.
  return luminance > 0.179 ? "#000" : "#fff";
}
