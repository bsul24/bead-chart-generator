import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "../types/pattern";
import { pilotPatternGeometry } from "./pilot-pattern-geometry";
import { getSwatch } from "./swatches";

export const nativeBeadLetters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function createPilotPattern(name: string): NativePattern {
  return { name: name.trim(), geometry: pilotPatternGeometry, swatches: {}, paint: {}, showFirstRowMarker: true };
}

export function setNativeSwatch(pattern: NativePattern, letter: string, input: string): NativePattern {
  const { fill } = getSwatch(input);
  if (!fill || (letter.length !== 1 || !nativeBeadLetters.includes(letter)) || pattern.swatches[letter] === fill) return pattern;
  return { ...pattern, swatches: { ...pattern.swatches, [letter]: fill } };
}

export function setIndicatorBeadSwatch(pattern: NativePattern, letter: string): NativePattern {
  if (!Object.hasOwn(pattern.swatches, letter) || pattern.indicatorBeadLetter === letter) return pattern;
  return { ...pattern, indicatorBeadLetter: letter };
}

export function getPositionBeadLetter(pattern: NativePattern, slot: DesignSlot): string | undefined {
  if (slot.role === "skipped-stitch") return undefined;
  return slot.role === "indicator-bead" ? pattern.indicatorBeadLetter : pattern.paint[slot.id];
}

function findPosition(geometry: NativePatternGeometry, id: PositionId) {
  const [rowNumber] = id.split(":");
  return geometry.designRows.find((row) => row.rowNumber === Number(rowNumber))?.slots.find((slot) => slot.id === id);
}

export function paintNativePosition(pattern: NativePattern, id: PositionId, letter: string): NativePattern {
  return paintNativePositions(pattern, [id], letter);
}

export function paintNativePositions(pattern: NativePattern, ids: Iterable<PositionId>, letter: string): NativePattern {
  if (!Object.hasOwn(pattern.swatches, letter)) return pattern;
  let paint: Partial<Record<PositionId, string>> | undefined;
  let indicatorBeadLetter = pattern.indicatorBeadLetter;
  for (const id of ids) {
    const slot = findPosition(pattern.geometry, id);
    if (slot?.role === "indicator-bead") {
      indicatorBeadLetter = letter;
    } else if (slot?.role === "bead" && pattern.paint[id] !== letter) {
      paint ??= { ...pattern.paint };
      paint[id] = letter;
    }
  }
  if (!paint && indicatorBeadLetter === pattern.indicatorBeadLetter) return pattern;
  return { ...pattern, paint: paint ?? pattern.paint, indicatorBeadLetter };
}

export function fillNativePattern(pattern: NativePattern, letter: string): NativePattern {
  if (!Object.hasOwn(pattern.swatches, letter)) return pattern;
  const paint: Partial<Record<PositionId, string>> = {};
  for (const row of pattern.geometry.designRows) {
    for (const slot of row.slots) {
      if (slot.role === "bead") paint[slot.id] = letter;
    }
  }
  return { ...pattern, paint, indicatorBeadLetter: letter };
}

export function getNativeStringingRows(pattern: NativePattern) {
  return pattern.geometry.designRows.map(({ slots }) => slots.flatMap((slot) =>
    slot.role === "skipped-stitch" ? [] : [{ ...slot, beadLetter: getPositionBeadLetter(pattern, slot) }],
  ));
}

// The verified default row origins, expressed as fractions of the horizontal pitch.
function rowStagger(rowIndex: number) {
  return (1.09 * (rowIndex % 3) - 0.49 * Math.floor(rowIndex / 3)) / 3.886;
}

export function fillConnectedArea(pattern: NativePattern, id: PositionId, letter: string): NativePattern {
  const previous = pattern.paint[id];
  if (findPosition(pattern.geometry, id)?.role !== "bead" || !Object.hasOwn(pattern.swatches, letter) || previous === letter) return pattern;

  const { designRows } = pattern.geometry;
  const neighbors = new Map<PositionId, PositionId[]>();
  const matchesSeed = (slot: DesignSlot) => slot.role === "bead" && pattern.paint[slot.id] === previous;
  function connect(from: PositionId, to: DesignSlot) {
    if (!matchesSeed(to)) return;
    if (!neighbors.has(from)) neighbors.set(from, []);
    if (!neighbors.has(to.id)) neighbors.set(to.id, []);
    neighbors.get(from)?.push(to.id);
    neighbors.get(to.id)?.push(from);
  }

  for (const [rowIndex, { slots }] of designRows.entries()) {
    const nextRow = designRows[rowIndex + 1]?.slots;
    const stagger = Math.floor(rowStagger(rowIndex) - rowStagger(rowIndex + 1));
    for (const [column, slot] of slots.entries()) {
      if (!matchesSeed(slot)) continue;
      connect(slot.id, slots[(column + 1) % slots.length]);

      // Add both directions of each edge, including at a 95/96-slot seam.
      if (nextRow) {
        const leftColumn = column + stagger + nextRow.length;
        connect(slot.id, nextRow[leftColumn % nextRow.length]);
        connect(slot.id, nextRow[(leftColumn + 1) % nextRow.length]);
      }
    }
  }

  const paint: Partial<Record<PositionId, string>> = { ...pattern.paint, [id]: letter };
  const pending = [id];
  for (const position of pending) {
    for (const neighbor of neighbors.get(position) ?? []) {
      if (paint[neighbor] === letter) continue;
      paint[neighbor] = letter;
      pending.push(neighbor);
    }
  }
  return { ...pattern, paint };
}

export function projectNativeRows(geometry: NativePatternGeometry, seamOffset: number) {
  const slotsAcross = Math.max(...geometry.designRows.map(({ slots }) => slots.length));
  return geometry.designRows.map((row, rowIndex) => {
    const offset = seamOffset % row.slots.length;
    const wrapColumn = row.slots.length - offset;
    const wrapGap = slotsAcross - row.slots.length;
    const slots = [...row.slots.slice(offset), ...row.slots.slice(0, offset)].map((slot, column) => ({
      ...slot,
      // Keep wrapped slots aligned across rows with and without Spiral Compensation.
      viewColumn: column < wrapColumn ? column : column + wrapGap,
    }));
    return {
      ...row,
      slots,
      stagger: rowStagger(rowIndex),
    };
  });
}
