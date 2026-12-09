type PositionId = `${number}:${number}`;
type PositionRole = "bead" | "indicator-bead" | "skipped-stitch";

interface DesignSlot {
  readonly id: PositionId;
  readonly slotNumber: number;
  readonly role: PositionRole;
}

interface DesignRow {
  readonly rowNumber: number;
  readonly slots: readonly DesignSlot[];
}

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

const designRows: readonly DesignRow[] = Array.from(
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

// Rows and slots are one-based and ordered canonically. Stringing Order omits Skipped Stitches.
export const pilotPatternGeometry = {
  dimensions,
  designRows,
  firstRowMarkerId: "1:2" satisfies PositionId,
} as const;
