import type { Pattern } from "../types/pattern";
import { parsePattern } from "./parser";
import { getBeadLetters, reconcileSwatches } from "./swatches";

type ImportedPattern = {
  source: string;
  pattern: Pattern;
  swatchWarning?: string;
  indicatorBeadLetter?: string;
};

export type PatternImportState = { lastImport?: ImportedPattern; error?: string };

export function importPattern(source: string, lastImport?: ImportedPattern): PatternImportState {
  const result = parsePattern(source);
  if (!result.ok) return { lastImport, error: result.error };

  const { pattern, swatchWarning } = result;
  const letters = getBeadLetters(pattern.rows);
  const colors = reconcileSwatches(letters, lastImport?.pattern.colors ?? {}, pattern.colors);
  const previousLetter = lastImport?.indicatorBeadLetter;
  const indicatorBeadLetter = previousLetter && letters.includes(previousLetter) ? previousLetter : undefined;
  return { lastImport: { source, pattern: { ...pattern, colors }, swatchWarning, indicatorBeadLetter } };
}
