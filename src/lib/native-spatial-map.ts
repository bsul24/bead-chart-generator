import type { DesignSlot, NativePatternGeometry, PositionId } from "../types/pattern";

const horizontalPitch = 16.55;
const phaseStep = 4.8;
const blockDrift = 2.1;
export const nativeBandPitch = 19.67 / horizontalPitch;
const nativeWrappedPhase = phaseStep / horizontalPitch;

type ProjectedSlot = DesignSlot & { x: number };

type DisplayRun = { designRow: number; slots: ProjectedSlot[] };
type DisplayBand = { index: number; runs: DisplayRun[]; slots: ProjectedSlot[] };

function latticeX(row: number, slot: number) {
  const phase = (phaseStep * (row % 3) - blockDrift * Math.floor(row / 3)) / horizontalPitch;
  return slot - 1 + phase;
}

type ProjectedPosition = { bandIndex: number; column: number; slot: ProjectedSlot };

export function projectNativeDesign(geometry: NativePatternGeometry, cut = 0) {
  const width = geometry.dimensions.stitchesAround;
  const { terminalPlacement } = geometry;
  const byBand = new Map<number, { designRow: number; x: number; slots: readonly DesignSlot[] }[]>();

  function addRun(designRow: number, latticeRow: number, latticeSlot: number, slots: readonly DesignSlot[]) {
    if (!slots.length) return;
    const row = latticeRow - 1;
    const wrapped = latticeSlot <= cut;
    const band = row + Number(wrapped);
    const wrap = wrapped ? width + nativeWrappedPhase : 0;
    const run = { designRow, x: latticeX(row, latticeSlot) - cut + wrap, slots };
    const runs = byBand.get(band);
    if (runs) runs.push(run);
    else byBand.set(band, [run]);
  }

  for (const { rowNumber, slots } of geometry.designRows) {
    const terminal = slots.at(-1);
    const hasTerminal = terminalPlacement && terminal?.id === terminalPlacement.id;
    const regularSlots = hasTerminal ? slots.slice(0, -1) : slots;
    addRun(rowNumber, rowNumber, cut + 1, regularSlots.slice(cut));
    addRun(rowNumber, rowNumber, 1, regularSlots.slice(0, cut));
    if (hasTerminal) {
      addRun(rowNumber, terminalPlacement.latticeRow, terminalPlacement.latticeSlot, [terminal]);
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  const bands: DisplayBand[] = [];
  for (const [index, rawRuns] of [...byBand.entries()].sort(([a], [b]) => a - b)) {
    const runs: DisplayRun[] = [];
    const bandSlots: ProjectedSlot[] = [];
    for (const { designRow, x, slots } of rawRuns.sort((a, b) => a.x - b.x)) {
      // Older backups can have explicit compensation in other phases. Keep their
      // hit areas disjoint while retaining the measured pilot offsets within tolerance.
      const previous = bandSlots.at(-1);
      const end = previous ? previous.x + 1 : -Infinity;
      const start = x < end - 0.005 ? end : x;
      minX = Math.min(minX, start);
      maxX = Math.max(maxX, start + slots.length - 1);
      const projected = slots.map((slot, column) => ({ ...slot, x: start + column }));
      runs.push({ designRow, slots: projected });
      bandSlots.push(...projected);
    }
    bands.push({ index, runs, slots: bandSlots });
  }
  let byId: Map<PositionId, ProjectedPosition> | undefined;

  function getProjectedPosition(id: PositionId) {
    if (!byId) {
      byId = new Map();
      for (const [bandIndex, { slots }] of bands.entries()) {
        for (const [column, slot] of slots.entries()) {
          byId.set(slot.id, { bandIndex, column, slot });
        }
      }
    }
    return byId.get(id);
  }

  function getTarget(bandIndex: number, runIndex: number, column: number) {
    return bands[bandIndex]?.runs[runIndex]?.slots[column];
  }

  // Arrow keys follow displayed proximity, including across runs in a band.
  function getDisplayNeighbor(id: PositionId, key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown") {
    const from = getProjectedPosition(id);
    if (!from) return;
    const direction = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const { slots } = bands[from.bandIndex];
      for (let column = from.column + direction; slots[column]; column += direction) {
        if (slots[column].role !== "skipped-stitch") return slots[column].id;
      }
      return;
    }
    for (let index = from.bandIndex + direction; bands[index]; index += direction) {
      let closest: ProjectedSlot | undefined;
      let closestDistance = Infinity;
      for (const slot of bands[index].slots) {
        if (slot.role === "skipped-stitch") continue;
        const distance = Math.abs(slot.x - from.slot.x);
        if (distance >= closestDistance) continue;
        closest = slot;
        closestDistance = distance;
      }
      if (closest) return closest.id;
    }
  }

  return { bands, minX, maxX, getProjectedPosition, getTarget, getDisplayNeighbor };
}

type CanonicalPosition = { slot: DesignSlot; row: number; x: number; contacts: Set<CanonicalPosition> };
const canonicalPositions = new WeakMap<NativePatternGeometry, Map<PositionId, CanonicalPosition>>();

function buildCanonicalPositions(geometry: NativePatternGeometry) {
  const positions = new Map<PositionId, CanonicalPosition>();
  const { terminalPlacement } = geometry;
  const regular = geometry.designRows.map(({ rowNumber, slots }) => {
    const row: CanonicalPosition[] = [];
    for (const slot of slots) {
      if (slot.id === terminalPlacement?.id) continue;
      const position = { slot, row: rowNumber - 1, x: latticeX(rowNumber - 1, slot.slotNumber), contacts: new Set<CanonicalPosition>() };
      positions.set(slot.id, position);
      row.push(position);
    }
    return row;
  });

  function connect(from: CanonicalPosition, to: CanonicalPosition) {
    from.contacts.add(to);
    to.contacts.add(from);
  }

  function connectRuns(
    from: readonly CanonicalPosition[], to: typeof from | undefined,
    offset: number, [minDistance, maxDistance]: readonly [number, number],
  ) {
    if (!to) return;
    let firstCandidate = 0;
    for (const position of from) {
      const minX = position.x + minDistance - offset;
      const maxX = position.x + maxDistance - offset;
      while (to[firstCandidate]?.x <= minX) firstCandidate++;
      for (let candidate = firstCandidate; to[candidate]?.x < maxX; candidate++) {
        // A cut separates the unwrapped slot from the wrapped one.
        if (offset > 0 && to[candidate].slot.slotNumber >= position.slot.slotNumber) continue;
        connect(position, to[candidate]);
      }
    }
  }

  const wrapAdvance = geometry.dimensions.stitchesAround + nativeWrappedPhase;
  const staggeredContact = [-1 + 1e-6, 1 - 1e-6] as const;
  const sameBandContact = [0.995, 1.005] as const;
  for (const [index, row] of regular.entries()) {
    for (let column = 1; column < row.length; column++) connect(row[column - 1], row[column]);
    connectRuns(row, regular[index + 1], 0, staggeredContact);
    // Translate the regular strip one band down and one circumference right
    // in the canonical lattice, before display spacing is applied.
    connectRuns(row, regular[index - 2], wrapAdvance, staggeredContact);
    connectRuns(row, regular[index - 1], wrapAdvance, sameBandContact);
    connectRuns(row, row, wrapAdvance, staggeredContact);
  }

  const end = regular.at(-1)?.at(-1);
  const slot = geometry.designRows.at(-1)?.slots.at(-1);
  if (terminalPlacement && slot?.id === terminalPlacement.id) {
    // The Terminal Bead has one modeled end contact outside the regular strip.
    const terminal = { slot, row: terminalPlacement.latticeRow - 1, x: latticeX(terminalPlacement.latticeRow - 1, terminalPlacement.latticeSlot), contacts: new Set<CanonicalPosition>() };
    positions.set(slot.id, terminal);
    if (end) connect(terminal, end);
  }
  return positions;
}

function getCanonicalPosition(geometry: NativePatternGeometry, id: PositionId) {
  let positions = canonicalPositions.get(geometry);
  if (!positions) {
    positions = buildCanonicalPositions(geometry);
    canonicalPositions.set(geometry, positions);
  }
  return positions.get(id);
}

export function getCanonicalContacts(geometry: NativePatternGeometry, id: PositionId): readonly DesignSlot[] {
  const position = getCanonicalPosition(geometry, id);
  return position ? Array.from(position.contacts, ({ slot }) => slot) : [];
}

export type NativeMotifTranslation = { columns: number; bands: number };

export function snapNativeMotifTranslation(horizontal: number, bands: number): NativeMotifTranslation {
  return { columns: Math.round(horizontal - nativeWrappedPhase * bands), bands };
}

export function translateNativeMotif(
  geometry: NativePatternGeometry, source: ReadonlySet<PositionId>, { columns, bands }: NativeMotifTranslation,
) {
  const targets = new Map<PositionId, DesignSlot>();
  const byDestination = new Map<CanonicalPosition, CanonicalPosition>();
  const bySource = new Map<CanonicalPosition, CanonicalPosition>();
  const width = geometry.dimensions.stitchesAround;
  const finalRow = geometry.designRows.length - 1;
  let clipped = 0;
  let invalid = false;

  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(bands)) {
    return { targets, clipped, invalid: true, preservesShape: false };
  }
  for (const id of source) {
    const position = getCanonicalPosition(geometry, id);
    if (!position || position.slot.role !== "bead" || id === geometry.terminalPlacement?.id) {
      invalid = true;
      continue;
    }
    // Unroll the staggered lattice into integer coordinates. Each compensation
    // bead fills the extra column created where the spiral advances one band.
    const band = position.row + bands;
    const column = position.slot.slotNumber - 1 - Math.floor(position.row / 3) + columns;
    // A turn contributes one band and a full circumference in these coordinates.
    // Estimate the turn first, then correct for rounding the compensation phase.
    let turn = Math.floor((column + band / 3) / (width + 1 / 3));
    let row = band - turn;
    let slot = column - turn * width + Math.floor(row / 3);
    if (slot < 0) {
      turn--;
      row = band - turn;
      slot = column - turn * width + Math.floor(row / 3);
    }
    const primary = geometry.designRows[row]?.slots[slot];
    const target = primary?.id === geometry.terminalPlacement?.id ? undefined : primary;
    // Explicit geometry can put a compensation bead on either side of the
    // usual phase. Use it if it is the only target at this coordinate.
    const previousSlot = column - (turn - 1) * width + Math.floor((row + 1) / 3);
    const previous = geometry.designRows[row + 1]?.slots[previousSlot];
    const alternate = previous?.id === geometry.terminalPlacement?.id ? undefined : previous;
    if (alternate && target) {
      invalid = true;
      continue;
    }
    if (alternate) row++;
    if (row < 0 || row >= finalRow) {
      clipped++;
      continue;
    }
    const to = alternate ?? target;
    const destination = to && getCanonicalPosition(geometry, to.id);
    if (!destination || byDestination.has(destination)) {
      invalid = true;
      continue;
    }
    targets.set(id, destination.slot);
    bySource.set(position, destination);
    byDestination.set(destination, position);
  }

  function preservesContacts(mapping: ReadonlyMap<CanonicalPosition, CanonicalPosition>) {
    for (const [from, to] of mapping) {
      for (const neighbor of from.contacts) {
        const mapped = mapping.get(neighbor);
        if (mapped && !to.contacts.has(mapped)) return false;
      }
    }
    return true;
  }

  return { targets, clipped, invalid, preservesShape: preservesContacts(bySource) && preservesContacts(byDestination) };
}

export function getConnectedPositions(
  geometry: NativePatternGeometry, id: PositionId, includes: (slot: DesignSlot) => boolean,
): ReadonlySet<PositionId> {
  const seed = getCanonicalPosition(geometry, id);
  if (!seed || !includes(seed.slot)) return new Set();
  const selected = new Set([id]);
  const pending = [seed];
  for (const position of pending) {
    for (const neighbor of position.contacts) {
      if (selected.has(neighbor.slot.id) || !includes(neighbor.slot)) continue;
      selected.add(neighbor.slot.id);
      pending.push(neighbor);
    }
  }
  return selected;
}
