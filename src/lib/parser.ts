import type { BeadGroup } from "../types/pattern";

type ParseBeadResult =
  | { ok: true; group: BeadGroup }
  | { ok: false; error: string };

export function parseBeadGroup(
  groupStr: string,
  groupId: string,
): ParseBeadResult {
  const strippedStr = groupStr.replace(/\s+/g, "");
  const regex = /^(\d+)([A-Z])$/;
  const match = strippedStr.match(regex);
  if (!match) {
    return { ok: false, error: "Invalid bead group input" };
  }

  const beadNumber = Number(match[1]);
  if (!Number.isSafeInteger(beadNumber) || beadNumber <= 0) {
    return {
      ok: false,
      error: "Must be a safe positive number of beads in the group",
    };
  }
  const beadColor = match[2];
  return {
    ok: true,
    group: { id: groupId, count: beadNumber, color: beadColor },
  };
}
