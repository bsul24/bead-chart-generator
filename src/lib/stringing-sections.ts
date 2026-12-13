import type { BeadGroup, PatternRow } from "../types/pattern";

type CrochetRow = Readonly<Omit<PatternRow, "groups">> & {
  readonly groups: readonly Readonly<BeadGroup>[];
};

export type StringingSection<Row = CrochetRow> = {
  readonly number: number;
  readonly rows: readonly Row[];
};

export type SectionSettings = {
  rowsPerSection: number;
  mergeFinalPartialSection: boolean;
};

export const defaultSectionSettings: Readonly<SectionSettings> = {
  rowsPerSection: 7,
  mergeFinalPartialSection: true,
};

type SectionResult<Row> =
  | { ok: true; sections: StringingSection<Row>[] }
  | { ok: false; error: string };

export function getRowsPerSectionError(value: number): string | undefined {
  if (!Number.isInteger(value) || value < 1) {
    return "Enter a positive whole number for Crochet Rows per Stringing Section, such as 7.";
  }
}

export function deriveStringingSections<Row>(
  rows: readonly Row[],
  settings: Readonly<SectionSettings> = defaultSectionSettings,
): SectionResult<Row> {
  const size = settings.rowsPerSection;
  const error = getRowsPerSectionError(size);
  if (error) return { ok: false, error };

  const sections: StringingSection<Row>[] = [];

  for (let start = 0; start < rows.length;) {
    let end = start + size;
    const remaining = rows.length - end;
    if (settings.mergeFinalPartialSection && remaining > 0 && remaining < size) {
      end = rows.length;
    }
    sections.push({ number: sections.length + 1, rows: rows.slice(start, end).reverse() });
    start = end;
  }

  return { ok: true, sections };
}
