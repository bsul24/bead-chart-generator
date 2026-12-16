import type { NativePattern, NativePatternGeometry, PositionId, TerminalPlacement } from "../types/pattern";
import { createDefaultNativeArtworkSettings, readNativeArtworkSettings } from "./native-artwork-settings";
import { nativeBeadLetters } from "./native-pattern";
import { isLegacyPilotGeometry, pilotPatternGeometry } from "./pilot-pattern-geometry";

const libraryKey = "bead-chart-generator:native-library";
const backupFormat = "bead-chart-generator:native-pattern";
type FormatVersion = 1 | 2;

export type SavedNativePattern = { revision: string; version: FormatVersion; pattern: NativePattern };

export class NativePatternConflict extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isName(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim();
}

function nameKey(name: string) {
  return name.toLowerCase();
}

export function findSavedNativePattern(library: readonly SavedNativePattern[], name: string) {
  return library.find(({ pattern }) => nameKey(pattern.name) === nameKey(name));
}

function readGeometry(value: unknown, version: FormatVersion): NativePatternGeometry {
  const error = new Error("The Pattern geometry is invalid.");
  if (!isRecord(value) || !isRecord(value.dimensions) || !Array.isArray(value.designRows)) throw error;
  const { stitchesAround, designRowCount, beadSize, bottomDepth } = value.dimensions;
  if (!isPositiveInteger(stitchesAround) || !isPositiveInteger(designRowCount) ||
      typeof beadSize !== "string" || !beadSize.trim() || typeof bottomDepth !== "number" ||
      !Number.isSafeInteger(bottomDepth) || bottomDepth < 0 || bottomDepth > designRowCount ||
      value.designRows.length !== designRowCount) throw error;

  let terminalPlacement: TerminalPlacement | undefined;
  if (version === 2) {
    const terminal = value.terminalPlacement;
    const id = `${designRowCount}:${stitchesAround + 1}` as const;
    if (!isRecord(terminal) || terminal.id !== id ||
        terminal.latticeRow !== designRowCount + 1 || terminal.latticeSlot !== stitchesAround) throw error;
    terminalPlacement = { id, latticeRow: terminal.latticeRow, latticeSlot: terminal.latticeSlot };
  } else if (Object.hasOwn(value, "terminalPlacement")) {
    throw error;
  }

  const designRows = value.designRows.map((row: unknown, rowIndex) => {
    const rowNumber = rowIndex + 1;
    if (!isRecord(row) || row.rowNumber !== rowNumber || !Array.isArray(row.slots) ||
        (row.slots.length !== stitchesAround && row.slots.length !== stitchesAround + 1)) throw error;
    const slots = row.slots.map((slot: unknown, slotIndex) => {
      const slotNumber = slotIndex + 1;
      const id = `${rowNumber}:${slotNumber}` as const;
      if (!isRecord(slot) || slot.id !== id || slot.slotNumber !== slotNumber ||
          (slot.role !== "bead" && slot.role !== "indicator-bead" && slot.role !== "skipped-stitch")) throw error;
      return { id, slotNumber, role: slot.role } as const;
    });
    if (slots.every(({ role }) => role === "skipped-stitch")) throw error;
    return { rowNumber, slots };
  });

  const marker = designRows[0].slots.find(({ id, role }) => id === value.firstRowMarkerId && role !== "skipped-stitch");
  if (!marker) throw error;
  if (terminalPlacement) {
    const terminal = designRows.at(-1)?.slots.at(-1);
    if (terminal?.id !== terminalPlacement.id || terminal.role !== "bead" || marker.id === terminal.id) throw error;
  }
  const geometry = { dimensions: { stitchesAround, designRowCount, beadSize, bottomDepth }, designRows, firstRowMarkerId: marker.id };
  return terminalPlacement ? { ...geometry, terminalPlacement } : geometry;
}

function readPattern(value: unknown, version: FormatVersion): NativePattern {
  if (!isRecord(value) || !isName(value.name) || typeof value.showFirstRowMarker !== "boolean" ||
      !isRecord(value.swatches) || !isRecord(value.paint)) throw new Error("The Pattern data is invalid.");

  const geometry = readGeometry(value.geometry, version);
  const swatches: Record<string, string> = {};
  for (const [index, letter] of Object.keys(value.swatches).sort().entries()) {
    const fill = value.swatches[letter];
    if (letter !== nativeBeadLetters[index] || typeof fill !== "string" || !/^#[0-9a-f]{6}$/.test(fill)) {
      throw new Error("The Pattern has an invalid Swatch.");
    }
    swatches[letter] = fill;
  }
  const indicatorBeadLetter = value.indicatorBeadLetter;
  if (indicatorBeadLetter !== undefined &&
      (typeof indicatorBeadLetter !== "string" || !Object.hasOwn(swatches, indicatorBeadLetter))) {
    throw new Error("The Indicator Bead Swatch is invalid.");
  }

  const paint: Partial<Record<PositionId, string>> = {};
  const assignments = new Map(Object.entries(value.paint));
  for (const { slots } of geometry.designRows) {
    for (const { id, role } of slots) {
      if (role !== "bead" || !assignments.has(id)) continue;
      const letter = assignments.get(id);
      if (typeof letter !== "string" || !Object.hasOwn(swatches, letter)) throw new Error("A bead color is invalid.");
      paint[id] = letter;
      assignments.delete(id);
    }
  }
  if (assignments.size) throw new Error("The Pattern assigns colors to invalid positions.");

  const artworkSettings = Object.hasOwn(value, "artworkSettings")
    ? readNativeArtworkSettings(value.artworkSettings)
    : createDefaultNativeArtworkSettings();
  return { name: value.name, geometry, swatches, paint, indicatorBeadLetter, showFirstRowMarker: value.showFirstRowMarker, artworkSettings };
}

function readLibrary(): { version: FormatVersion; patterns: SavedNativePattern[] } {
  const raw = window.localStorage.getItem(libraryKey);
  if (raw === null) return { version: 1, patterns: [] };
  const saved: unknown = JSON.parse(raw);
  if (!isRecord(saved) || (saved.version !== 1 && saved.version !== 2) || !Array.isArray(saved.patterns)) {
    throw new Error("The saved Pattern library could not be read.");
  }

  const names = new Set<string>();
  const patterns = saved.patterns.map((entry: unknown): SavedNativePattern => {
    if (!isRecord(entry) || !isName(entry.revision)) throw new Error("The saved Pattern revision is invalid.");
    const version = saved.version === 1 ? 1 : entry.version;
    if (version !== 1 && version !== 2) throw new Error("A saved Pattern version is unsupported.");
    const pattern = readPattern(entry.pattern, version);
    const key = nameKey(pattern.name);
    if (names.has(key)) throw new Error("The Pattern library contains duplicate names.");
    names.add(key);
    return { revision: entry.revision, version, pattern };
  });
  return { version: saved.version, patterns };
}

export function readNativeLibrary(): SavedNativePattern[] {
  return readLibrary().patterns;
}

export function listenForNativeLibraryChanges(onChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === libraryKey || event.key === null) onChange();
  }
  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

export class NativeLibraryReadError extends Error {}

type SaveOptions = { replace: SavedNativePattern; verifyOnly: true; copy?: false } | { replace?: SavedNativePattern; copy?: false } | { copy: true; upgradeFrom?: SavedNativePattern };

export function saveNativePattern(pattern: NativePattern, options: SaveOptions = {}) {
  // Web Storage writes a single value atomically. Hold the lock across the read and write as well.
  return navigator.locks.request(libraryKey, () => {
    let contents;
    try {
      contents = readLibrary();
    } catch (error) {
      throw new NativeLibraryReadError(String(error), { cause: error });
    }
    const { version, patterns: library } = contents;
    if (options.copy && options.upgradeFrom) {
      const source = findSavedNativePattern(library, options.upgradeFrom.pattern.name);
      if (source?.revision !== options.upgradeFrom.revision || source.version !== 1 ||
          !isLegacyPilotGeometry(source.pattern.geometry) || !isLegacyPilotGeometry(pattern.geometry)) {
        throw new NativePatternConflict("The legacy Pattern changed. Open the current saved revision to upgrade it.");
      }
      pattern = { ...pattern, name: `${source.pattern.name} (upgraded)`, geometry: pilotPatternGeometry };
    }
    if (options.copy) {
      const originalName = pattern.name;
      for (let suffix = 2; findSavedNativePattern(library, pattern.name); suffix++) {
        pattern = { ...pattern, name: `${originalName} (${suffix})` };
      }
    }
    const current = findSavedNativePattern(library, pattern.name);
    const replace = options.copy ? undefined : options.replace;
    if (current?.revision !== replace?.revision) {
      throw new NativePatternConflict("A saved Pattern with this name changed or already exists.");
    }

    if ("verifyOnly" in options) return { patterns: library, saved: options.replace };

    const artworkSettings = readNativeArtworkSettings(pattern.artworkSettings);
    const saved: SavedNativePattern = {
      revision: crypto.randomUUID(),
      version: pattern.geometry.terminalPlacement ? 2 : 1,
      pattern: { ...pattern, artworkSettings },
    };
    const patterns = current ? library.map((entry) => entry === current ? saved : entry) : [...library, saved];
    const updated = version === 2 || saved.version === 2
      ? { version: 2, patterns }
      : { version: 1, patterns: patterns.map(({ revision, pattern }) => ({ revision, pattern })) };
    window.localStorage.setItem(libraryKey, JSON.stringify(updated));
    return { patterns, saved };
  });
}

export function serializeNativeBackup({ pattern, version }: SavedNativePattern): string {
  return JSON.stringify({ format: backupFormat, version, pattern });
}

export function parseNativeBackup(contents: string): NativePattern {
  let saved: unknown;
  try {
    saved = JSON.parse(contents);
  } catch {
    throw new Error("The file could not be read as JSON.");
  }
  if (!isRecord(saved) || saved.format !== backupFormat) throw new Error("This file is not an editable Pattern backup.");
  if (saved.version !== 1 && saved.version !== 2) throw new Error("This backup version is unsupported.");
  return readPattern(saved.pattern, saved.version);
}
