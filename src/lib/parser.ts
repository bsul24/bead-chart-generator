import type { BeadGroup, PatternRow } from "../types/pattern";

type ParseBeadResult =
  | { ok: true; group: BeadGroup }
  | { ok: false; error: string };

type ParseRowResult =
  | { ok: true; row: PatternRow }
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

export function parsePatternRow(
  groupStrings: string[],
  rowNumber: number,
): ParseRowResult {
  if (!groupStrings) {
    return {
      ok: false,
      error: "Row must contain a safe positive number of groups",
    };
  }
  const parsedGroups: BeadGroup[] = [];
  for (let i = 0; i < groupStrings.length; i++) {
    const id = `r${rowNumber}-g${i + 1}`;
    const parsedGroup = parseBeadGroup(groupStrings[i], id);

    if (!parsedGroup.ok) {
      return {
        ok: false,
        error: `Failed to parse group ${i + 1} in row ${rowNumber}: ${parsedGroup.error}`,
      };
    }

    parsedGroups.push(parsedGroup.group);
  }

  const row = { number: rowNumber, groups: parsedGroups };
  return { ok: true, row };
}
