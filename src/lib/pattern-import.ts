import type { Pattern } from "../types/pattern";
import { parsePattern } from "./parser";
import { getBeadLetters, reconcileSwatches } from "./swatches";

type ImportedPattern = { source: string; pattern: Pattern; swatchWarning?: string };

export type PatternImportState = { lastImport?: ImportedPattern; error?: string };

export function importPattern(source: string, lastImport?: ImportedPattern): PatternImportState {
  const result = parsePattern(source);
  if (!result.ok) return { lastImport, error: result.error };

  const { pattern, swatchWarning } = result;
  const colors = reconcileSwatches(getBeadLetters(pattern.rows), lastImport?.pattern.colors ?? {}, pattern.colors);
  return { lastImport: { source, pattern: { ...pattern, colors }, swatchWarning } };
}
