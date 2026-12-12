import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "../types/pattern";
import { getConnectedPositions } from "./native-spatial-map";
import { pilotPatternGeometry } from "./pilot-pattern-geometry";
import { getSwatch } from "./swatches";

export const nativeBeadLetters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const linkedColorByGeometry = new WeakMap<NativePatternGeometry, ReadonlyMap<PositionId, DesignSlot>>();

export function getLinkedColorPositions(geometry: NativePatternGeometry): ReadonlyMap<PositionId, DesignSlot> {
  const cached = linkedColorByGeometry.get(geometry);
  if (cached) return cached;
  const linked = new Map<PositionId, DesignSlot>();
  const finalRow = geometry.designRows.at(-1);
  for (const row of geometry.designRows) {
    for (const slot of row.slots) {
      if (slot.role === "indicator-bead" || (row === finalRow && slot.role === "bead")) {
        linked.set(slot.id, slot);
      }
    }
  }
  linkedColorByGeometry.set(geometry, linked);
  return linked;
}

export function createPilotPattern(name: string): NativePattern {
  return { name: name.trim(), geometry: pilotPatternGeometry, swatches: {}, paint: {}, showFirstRowMarker: true };
}

export function setNativeSwatch(pattern: NativePattern, letter: string, input: string): NativePattern {
  const { fill } = getSwatch(input);
  if (!fill || (letter.length !== 1 || !nativeBeadLetters.includes(letter)) || pattern.swatches[letter] === fill) return pattern;
  return { ...pattern, swatches: { ...pattern.swatches, [letter]: fill } };
}

export function setLinkedColorSwatch(pattern: NativePattern, letter: string): NativePattern {
  return applyNativePaint(pattern, [], letter, true);
}

export function getPositionBeadLetter(pattern: NativePattern, slot: DesignSlot): string | undefined {
  if (slot.role === "skipped-stitch") return undefined;
  return slot.role === "indicator-bead" ? pattern.indicatorBeadLetter : pattern.paint[slot.id];
}

export function getLinkedColor(pattern: NativePattern) {
  const slots = getLinkedColorPositions(pattern.geometry);
  const first = slots.values().next().value;
  const letter = first && getPositionBeadLetter(pattern, first);
  const mixed = [...slots.values()].some((slot) => getPositionBeadLetter(pattern, slot) !== letter);
  return { letter, mixed };
}

function findPosition(geometry: NativePatternGeometry, id: PositionId) {
  const [rowNumber] = id.split(":");
  return geometry.designRows.find((row) => row.rowNumber === Number(rowNumber))?.slots.find((slot) => slot.id === id);
}

export function paintNativePosition(pattern: NativePattern, id: PositionId, letter: string): NativePattern {
  return paintNativePositions(pattern, [id], letter);
}

export function paintNativePositions(pattern: NativePattern, ids: Iterable<PositionId>, letter: string): NativePattern {
  return applyNativePaint(pattern, ids, letter);
}

function applyNativePaint(pattern: NativePattern, ids: Iterable<PositionId>, letter: string, paintLinked = false): NativePattern {
  if (!Object.hasOwn(pattern.swatches, letter)) return pattern;
  const linked = getLinkedColorPositions(pattern.geometry);
  let paint: Partial<Record<PositionId, string>> | undefined;
  let indicatorBeadLetter = pattern.indicatorBeadLetter;
  function assign(id: PositionId) {
    if (pattern.paint[id] === letter) return;
    paint ??= { ...pattern.paint };
    paint[id] = letter;
  }
  for (const id of ids) {
    if (linked.has(id)) paintLinked = true;
    else if (findPosition(pattern.geometry, id)?.role === "bead") assign(id);
  }
  if (paintLinked) {
    for (const slot of linked.values()) {
      if (slot.role === "indicator-bead") indicatorBeadLetter = letter;
      else assign(slot.id);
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

export function getNativeStringingQuantities(pattern: NativePattern) {
  const quantities: Record<string, number> = {};
  for (const row of getNativeStringingRows(pattern)) {
    for (const { beadLetter } of row) {
      if (beadLetter) quantities[beadLetter] = (quantities[beadLetter] ?? 0) + 1;
    }
  }
  return quantities;
}

export function fillConnectedArea(pattern: NativePattern, id: PositionId, letter: string): NativePattern {
  if (!Object.hasOwn(pattern.swatches, letter)) return pattern;
  if (getLinkedColorPositions(pattern.geometry).has(id)) return setLinkedColorSwatch(pattern, letter);
  const previous = pattern.paint[id];
  if (findPosition(pattern.geometry, id)?.role !== "bead" || previous === letter) return pattern;

  const connected = getConnectedPositions(pattern.geometry, id, (slot) =>
    slot.role === "bead" && pattern.paint[slot.id] === previous,
  );
  return paintNativePositions(pattern, connected, letter);
}

export function findNativeMotif(pattern: NativePattern, id: PositionId, background: ReadonlySet<string>) {
  const linked = getLinkedColorPositions(pattern.geometry);
  return getConnectedPositions(pattern.geometry, id, (slot) => {
    const letter = getPositionBeadLetter(pattern, slot);
    return slot.role === "bead" && !linked.has(slot.id) && letter !== undefined && !background.has(letter);
  });
}
