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
