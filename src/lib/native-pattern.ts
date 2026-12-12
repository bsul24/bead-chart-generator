import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "../types/pattern";
import { nativeWrappedPhase, projectNativeDesign, type ProjectedSlot } from "./native-pattern-projection";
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

  const terminalId = pattern.geometry.terminalPlacement?.id;
  const neighbors = new Map<PositionId, Set<PositionId>>();
  const matchesSeed = (slot: DesignSlot) => slot.role === "bead" && pattern.paint[slot.id] === previous;
  function connect(from: DesignSlot, to: DesignSlot) {
    if (!matchesSeed(to)) return;
    if (!neighbors.has(from.id)) neighbors.set(from.id, new Set());
    if (!neighbors.has(to.id)) neighbors.set(to.id, new Set());
    neighbors.get(from.id)?.add(to.id);
    neighbors.get(to.id)?.add(from.id);
  }

  function connectRuns(
    from: readonly ProjectedSlot[], to: readonly ProjectedSlot[] | undefined,
    offset: number, [minDistance, maxDistance]: readonly [number, number],
  ) {
    if (!to) return;
    let firstCandidate = 0;
    for (const slot of from) {
      if (!matchesSeed(slot)) continue;
      const minX = slot.x + minDistance - offset;
      const maxX = slot.x + maxDistance - offset;
      while (to[firstCandidate]?.x <= minX) firstCandidate++;
      for (let candidate = firstCandidate; to[candidate]?.x < maxX; candidate++) {
        // A cut separates the unwrapped slot from the wrapped one.
        if (offset > 0 && to[candidate].slotNumber >= slot.slotNumber) continue;
        connect(slot, to[candidate]);
      }
    }
  }

  const { bands } = projectNativeDesign(pattern.geometry);
  // The measured Terminal Bead placement supplies its end contact in the normalized view.
  // The repeating seam join applies to the regular lattice.
  const regular = bands.map(({ slots }) => slots.filter(({ id }) => id !== terminalId));
  const wrapAdvance = pattern.geometry.dimensions.stitchesAround + nativeWrappedPhase;
  const staggeredContact = [-1 + 1e-6, 1 - 1e-6] as const;
  const sameBandContact = [0.995, 1.005] as const;
  for (const [index, { slots }] of bands.entries()) {
    for (let column = 1; column < slots.length; column++) {
      if (matchesSeed(slots[column - 1])) connect(slots[column - 1], slots[column]);
    }
    connectRuns(slots, bands[index + 1]?.slots, 0, staggeredContact);
    // A copy of the regular strip one band down and one circumference to the
    // right exposes the seam contacts before any editor fit adjustments.
    connectRuns(regular[index], regular[index - 2], wrapAdvance, staggeredContact);
    connectRuns(regular[index], regular[index - 1], wrapAdvance, sameBandContact);
    connectRuns(regular[index], regular[index], wrapAdvance, staggeredContact);
  }

  const visited = new Set([id]);
  const pending = [id];
  for (const position of pending) {
    for (const neighbor of neighbors.get(position) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      pending.push(neighbor);
    }
  }
  return paintNativePositions(pattern, visited, letter);
}
