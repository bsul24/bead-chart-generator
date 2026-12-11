import type { DesignSlot, NativePatternGeometry } from "../types/pattern";

const horizontalPitch = 16.55;
const phaseStep = 4.8;
const blockDrift = 2.1;
export const nativeBandPitch = 19.67 / horizontalPitch;
export const nativeWrappedPhase = phaseStep / horizontalPitch;

export type ProjectedSlot = DesignSlot & { x: number };

type DisplayRun = { designRow: number; firstColumn: number; slots: ProjectedSlot[] };
type DisplayBand = { index: number; runs: DisplayRun[]; slots: ProjectedSlot[] };

export function projectNativeDesign(geometry: NativePatternGeometry, cut = 0) {
  const width = geometry.dimensions.stitchesAround;
  const { terminalPlacement } = geometry;
  const byBand = new Map<number, { designRow: number; x: number; slots: readonly DesignSlot[] }[]>();

  function addRun(designRow: number, latticeRow: number, latticeSlot: number, slots: readonly DesignSlot[]) {
    if (!slots.length) return;
    const row = latticeRow - 1;
    const wrapped = latticeSlot <= cut;
    const band = row + Number(wrapped);
    const column = latticeSlot - 1 - cut;
    const phase = (phaseStep * (row % 3) - blockDrift * Math.floor(row / 3)) / horizontalPitch;
    const wrap = wrapped ? width + nativeWrappedPhase : 0;
    const run = { designRow, x: column + phase + wrap, slots };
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
      runs.push({ designRow, firstColumn: bandSlots.length, slots: projected });
      bandSlots.push(...projected);
    }
    bands.push({ index, runs, slots: bandSlots });
  }
  return { bands, minX, maxX };
}
