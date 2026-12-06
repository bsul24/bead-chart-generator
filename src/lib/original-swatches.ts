import type { Pattern } from "../types/pattern";
import { normalizeSixDigitHex } from "./hex-color";

export const editColorsHeading = /^Edit\s+Colors$/i;
export const submitColors = /^Submit$/i;

type OriginalPalette =
  | { status: "absent" | "invalid" }
  | { status: "extracted"; colors: string[] };

// The modal is copied in the page preamble, before the Pattern heading.
// The Edit Colors button in the Shopping List is outside that preamble.
export function extractOriginalPalette(preamble: string[]): OriginalPalette {
  const originalHeading = /^Original$/i;
  const newHeading = /^New$/i;
  const start = preamble.findIndex((line) => editColorsHeading.test(line));
  if (start === -1) {
    const hasColumns = preamble.some((line) => originalHeading.test(line)) &&
      preamble.some((line) => newHeading.test(line));
    return { status: hasColumns ? "invalid" : "absent" };
  }

  const modal = preamble.slice(start + 1);
  const original = modal.findIndex((line) => originalHeading.test(line));
  const newColumn = modal.findIndex((line) => newHeading.test(line));
  const submit = modal.findIndex((line) => submitColors.test(line));
  if (
    original === -1 || newColumn <= original + 1 || submit <= newColumn ||
    modal.some((line, index) =>
      editColorsHeading.test(line) ||
      (index !== original && originalHeading.test(line)) ||
      (index !== newColumn && newHeading.test(line)) ||
      (index !== submit && submitColors.test(line)),
    )
  ) {
    return { status: "invalid" };
  }

  const colors = new Set<string>();
  for (const line of modal.slice(original + 1, newColumn)) {
    const hex = normalizeSixDigitHex(line);
    if (!hex || colors.has(hex)) return { status: "invalid" };
    colors.add(hex);
  }
  return { status: "extracted", colors: [...colors] };
}

export function verifyOriginalSwatches(
  extractedColors: readonly string[],
  shoppingListLetters: string[],
  beadLetters: string[],
): Pattern["colors"] | undefined {
  const rankedLetters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, extractedColors.length).split("");
  if (
    rankedLetters.length !== extractedColors.length ||
    rankedLetters.length === 0 ||
    ![shoppingListLetters, beadLetters].every((letters) =>
      letters.length === rankedLetters.length && rankedLetters.every((letter) => letters.includes(letter)),
    )
  ) {
    return undefined;
  }

  // The Stringer assigns Shopping List letters by sorted original hex key.
  const rankedColors = [...extractedColors].sort();
  return Object.fromEntries(rankedLetters.map((letter, index) => [letter, rankedColors[index]]));
}
