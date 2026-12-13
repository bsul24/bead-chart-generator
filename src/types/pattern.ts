import type { NativeArtworkSettings } from "../lib/native-artwork-settings";

export type BeadGroup = {
  id: string;
  count: number;
  color: string;
};

export type PatternRow = {
  number: number;
  groups: BeadGroup[];
};

export type PatternMetadata = {
  width?: number;
  height: number;
  beadSize?: string;
  bottomIncluded?: boolean;
  bottomHeight?: number;
};

export type Pattern = {
  name: string;
  metadata: PatternMetadata;
  rows: PatternRow[];
  // Editable hex input by Bead Letter. Only validated values are assigned fills.
  colors: Partial<Record<string, string>>;
  shoppingList?: Record<string, number>;
};

export type PositionId = `${number}:${number}`;

export type DesignSlot = {
  readonly id: PositionId;
  readonly slotNumber: number;
  readonly role: "bead" | "indicator-bead" | "skipped-stitch";
};

export type DesignRow = {
  readonly rowNumber: number;
  readonly slots: readonly DesignSlot[];
};

export type TerminalPlacement = {
  readonly id: PositionId;
  readonly latticeRow: number;
  readonly latticeSlot: number;
};

export type NativePatternGeometry = {
  readonly dimensions: {
    readonly stitchesAround: number;
    readonly designRowCount: number;
    readonly beadSize: string;
    readonly bottomDepth: number;
  };
  readonly designRows: readonly DesignRow[];
  readonly firstRowMarkerId: PositionId;
  readonly terminalPlacement?: TerminalPlacement;
};

export type NativePattern = {
  readonly name: string;
  readonly geometry: NativePatternGeometry;
  readonly swatches: Readonly<Partial<Record<string, string>>>;
  readonly paint: Readonly<Partial<Record<PositionId, string>>>;
  readonly indicatorBeadLetter?: string;
  readonly showFirstRowMarker: boolean;
  readonly artworkSettings: NativeArtworkSettings;
};
