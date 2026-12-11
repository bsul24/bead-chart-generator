import type { DesignRow, DesignSlot, NativePatternGeometry } from "../types/pattern";

const dimensions = {
  stitchesAround: 95,
  designRowCount: 38,
  beadSize: "8/0",
  bottomDepth: 4,
} as const;

const skippedStitchesByRow: Readonly<Partial<Record<number, readonly number[]>>> = {
  35: [35, 40, 45, 83, 88, 93],
  36: [34, 35, 39, 40, 44, 45, 82, 83, 87, 88, 92, 93],
  37: [34, 35, 36, 39, 40, 41, 44, 45, 46, 82, 83, 84, 87, 88, 89, 92, 93, 94],
  38: [33, 34, 35, 36, 38, 39, 40, 41, 43, 44, 45, 46, 81, 82, 83, 84, 86, 87, 88, 89, 91, 92, 93, 94],
};

const regularRows: readonly DesignRow[] = Array.from(
  { length: dimensions.designRowCount },
  (_, rowIndex): DesignRow => {
    const rowNumber = rowIndex + 1;
    const hasSpiralCompensation = rowIndex % 3 === 0;
    const slotCount = dimensions.stitchesAround + (hasSpiralCompensation ? 1 : 0);
    const skipped = new Set(skippedStitchesByRow[rowNumber]);
    const slots = Array.from({ length: slotCount }, (_, slotIndex): DesignSlot => {
      const slotNumber = slotIndex + 1;
      const bordersGap = skipped.has(slotNumber - 1) || skipped.has(slotNumber + 1);
      const beadRole = bordersGap ? "indicator-bead" : "bead";
      const role = skipped.has(slotNumber) ? "skipped-stitch" : beadRole;
      return { id: `${rowNumber}:${slotNumber}`, slotNumber, role };
    });
    return { rowNumber, slots };
  },
);

const firstRowMarkerId = "1:2";
const terminalPlacement = { id: "38:96", latticeRow: 39, latticeSlot: 95 } as const;
const finalRow = regularRows[dimensions.designRowCount - 1];
const terminal: DesignSlot = { id: terminalPlacement.id, slotNumber: 96, role: "bead" };
const designRows: readonly DesignRow[] = [
  ...regularRows.slice(0, -1),
  { ...finalRow, slots: [...finalRow.slots, terminal] },
];

export const legacyPilotPatternGeometry = {
  dimensions,
  designRows: regularRows,
  firstRowMarkerId,
} as const satisfies NativePatternGeometry;

// Rows and slots are one-based and ordered canonically. Stringing Order omits Skipped Stitches.
export const pilotPatternGeometry = {
  ...legacyPilotPatternGeometry,
  designRows,
  terminalPlacement,
} as const satisfies NativePatternGeometry;

export function isLegacyPilotGeometry(geometry: NativePatternGeometry) {
  const saved = geometry.dimensions;
  return !geometry.terminalPlacement && geometry.firstRowMarkerId === firstRowMarkerId &&
    saved.stitchesAround === dimensions.stitchesAround && saved.designRowCount === dimensions.designRowCount &&
    saved.beadSize === dimensions.beadSize && saved.bottomDepth === dimensions.bottomDepth &&
    geometry.designRows.length === regularRows.length &&
    geometry.designRows.every(({ rowNumber, slots }, index) => {
      const expected = regularRows[index];
      return rowNumber === expected.rowNumber && slots.length === expected.slots.length &&
        slots.every(({ id, slotNumber, role }, column) => {
          const original = expected.slots[column];
          return id === original.id && slotNumber === original.slotNumber && role === original.role;
        });
    });
}
