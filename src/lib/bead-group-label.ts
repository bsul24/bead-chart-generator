import type { BeadGroup } from "../types/pattern";

export function formatBeadGroupLabel(
  { count, color }: Pick<BeadGroup, "count" | "color">,
  indicatorBeadLetter?: string,
): string {
  const letter = color === indicatorBeadLetter && (count === 2 || count === 6) ? "IB" : color;
  return `(${count})${letter}`;
}

export function describeBeadGroup(rowNumber: number, position: number, label: string): string {
  return `Crochet Row ${rowNumber}, Bead Group ${position}, ${label}`;
}
