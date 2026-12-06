import type { PatternRow } from "../types/pattern";

export type BeadGroupOutlines = Partial<Record<string, string>>;

export function reconcileOutlines(
  previousOutlines: Readonly<BeadGroupOutlines>,
  previousRows: readonly PatternRow[],
  nextRows: readonly PatternRow[],
) {
  const outlines: BeadGroupOutlines = {};
  const changedOutlinedRows: number[] = [];
  const nextByNumber = new Map(nextRows.map((row) => [row.number, row]));

  for (const row of previousRows) {
    const outlinedGroups = row.groups.filter(({ id }) => previousOutlines[id]);
    const next = nextByNumber.get(row.number);
    if (!next || !outlinedGroups.length) continue;

    // Group IDs encode position, so a complete row must match before they can be reused.
    const unchanged = next.groups.length === row.groups.length && row.groups.every(({ count, color }, index) =>
      count === next.groups[index].count && color === next.groups[index].color);
    if (!unchanged) {
      changedOutlinedRows.push(row.number);
      continue;
    }

    for (const { id } of outlinedGroups) outlines[id] = previousOutlines[id];
  }

  return { outlines, changedOutlinedRows };
}
