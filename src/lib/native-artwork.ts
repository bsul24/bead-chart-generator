import type { DesignSlot, NativePattern, PositionId } from "../types/pattern";
import type { SavedNativePattern } from "./native-pattern-library";
import { isLegacyPilotGeometry } from "./pilot-pattern-geometry";
import { getLinkedColorPositions, getPositionBeadLetter } from "./native-pattern";

export type NativeArtworkPosition = DesignSlot & {
  readonly latticeRow: number;
  readonly latticeSlot: number;
  readonly linked: boolean;
  readonly beadLetter: string | undefined;
  readonly fill: string | undefined;
};

type NativeBead = NativeArtworkPosition & { readonly role: "bead" | "indicator-bead" };

type NativeBeadGroup = {
  readonly role: NativeBead["role"];
  readonly beadLetter: string | undefined;
  readonly beads: readonly NativeBead[];
};

function groupBeads(beads: NativeBead[], markerId?: PositionId) {
  const groups: NativeBeadGroup[] = [];
  let start = 0;
  for (const [index, bead] of beads.entries()) {
    const next = beads[index + 1];
    // Indicator Beads belong together across a gap. Touching pairs
    // (Row 37) stay separate, while a shared border (Row 38) joins both gaps.
    if (next && bead.id !== markerId && next.id !== markerId &&
        bead.role === next.role && bead.beadLetter === next.beadLetter &&
        (bead.role === "bead" || next.slotNumber > bead.slotNumber + 1)) continue;

    groups.push({ role: bead.role, beadLetter: bead.beadLetter, beads: beads.slice(start, index + 1) });
    start = index + 1;
  }
  return groups;
}

export type NativeArtwork = Readonly<{
  name: string;
  dimensions: NativePattern["geometry"]["dimensions"];
  firstRowMarkerId: PositionId;
  showFirstRowMarker: boolean;
  rows: readonly {
    readonly rowNumber: number;
    readonly positions: readonly NativeArtworkPosition[];
    readonly beads: readonly NativeBead[];
    readonly groups: readonly NativeBeadGroup[];
  }[];
  quantities: Readonly<Record<string, number>>;
  missingPositionIds: readonly PositionId[];
  legacyPilot: boolean;
  status: "partial" | "complete";
}>;

export function deriveNativeArtwork(pattern: Omit<NativePattern, "artworkSettings">): NativeArtwork {
  const { geometry, showFirstRowMarker } = pattern;
  const { firstRowMarkerId } = geometry;
  const linked = getLinkedColorPositions(geometry);
  const missingPositionIds: PositionId[] = [];
  const quantities: Record<string, number> = {};
  const rows = geometry.designRows.map(({ rowNumber, slots }) => {
    const positions = slots.map(slot => {
      const terminal = geometry.terminalPlacement?.id === slot.id ? geometry.terminalPlacement : undefined;
      const beadLetter = getPositionBeadLetter(pattern, slot);
      const fill = beadLetter && pattern.swatches[beadLetter];
      return {
        ...slot, linked: linked.has(slot.id), beadLetter, fill,
        latticeRow: terminal?.latticeRow ?? rowNumber,
        latticeSlot: terminal?.latticeSlot ?? slot.slotNumber,
      };
    });
    const beads = positions.filter((position): position is NativeBead => position.role !== "skipped-stitch");
    for (const { id, beadLetter, fill } of beads) {
      if (beadLetter && fill) quantities[beadLetter] = (quantities[beadLetter] ?? 0) + 1;
      else missingPositionIds.push(id);
    }
    return { rowNumber, positions, beads, groups: groupBeads(beads, showFirstRowMarker ? firstRowMarkerId : undefined) };
  });
  const legacyPilot = isLegacyPilotGeometry(geometry);
  return {
    name: pattern.name, dimensions: geometry.dimensions, firstRowMarkerId, showFirstRowMarker,
    rows, quantities, missingPositionIds, legacyPilot,
    status: legacyPilot || missingPositionIds.length ? "partial" : "complete",
  };
}

export type SavedNativeArtwork = NativeArtwork & { readonly revision: string; readonly status: "complete" };

export function deriveSavedNativeArtwork(saved: SavedNativePattern): SavedNativeArtwork | undefined {
  const artwork = deriveNativeArtwork(saved.pattern);
  if (artwork.status === "partial") return undefined;
  return { ...artwork, status: artwork.status, revision: saved.revision };
}
