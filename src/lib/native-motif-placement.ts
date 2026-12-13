import type { NativePattern, PositionId } from "../types/pattern";
import { getLinkedColorPositions } from "./native-pattern";
import { translateNativeMotif, type NativeMotifTranslation } from "./native-spatial-map";

type Assignments = ReadonlyMap<PositionId, string | undefined>;
type Footprint = {
  landed: ReadonlyMap<PositionId, string>;
  overwrites: ReadonlySet<PositionId>;
  clipped: number;
};

export type NativeMotifPlacement = Footprint & (
  | { status: "valid"; source: NativePattern; changes: Assignments }
  | { status: "clipped" }
  | { status: "blocked"; reason: string }
);

export function validateNativeMotifPlacement(
  pattern: NativePattern, selection: ReadonlySet<PositionId>, translation: NativeMotifTranslation,
  mode: "move" | "duplicate", restoreWith?: string,
): NativeMotifPlacement {
  const { geometry, paint } = pattern;
  const linked = getLinkedColorPositions(geometry);
  const { targets, clipped, invalid, preservesShape } = translateNativeMotif(geometry, selection, translation);
  const landed = new Map<PositionId, string>();
  const overwrites = new Set<PositionId>();
  const footprint = { landed, overwrites, clipped };
  let reason = invalid ? "The drag cannot map each bead to a unique position." : "";
  for (const id of selection) {
    if (paint[id] === undefined || linked.has(id)) {
      reason ||= "Select ordinary assigned beads before placing a motif.";
      break;
    }
  }
  if (mode === "move" && restoreWith !== undefined && !Object.hasOwn(pattern.swatches, restoreWith)) {
    reason ||= "Choose a background Bead Letter or Unassigned.";
  }
  let hitsSkip = false;
  let hitsLinked = false;
  let overlapsSource = false;
  for (const [source, target] of targets) {
    const letter = paint[source];
    if (letter === undefined) continue;
    landed.set(target.id, letter);
    if (target.role === "skipped-stitch") hitsSkip = true;
    else if (linked.has(target.id)) hitsLinked = true;
    else {
      if (selection.has(target.id)) overlapsSource = true;
      if (paint[target.id] !== undefined && paint[target.id] !== letter) overwrites.add(target.id);
    }
  }
  if (hitsSkip) reason ||= "The footprint hits a Skipped Stitch.";
  if (hitsLinked) reason ||= "The footprint hits a Linked Color Group position.";
  if (mode === "duplicate" && overlapsSource) reason ||= "The copy overlaps its source.";
  if (!preservesShape) reason ||= "The drag would change the motif’s shape or bead contacts.";
  if (reason) return { ...footprint, status: "blocked", reason };
  if (!landed.size) return { ...footprint, status: "clipped" };

  const changes = new Map<PositionId, string | undefined>();
  for (const [id, letter] of landed) {
    if (paint[id] !== letter) changes.set(id, letter);
  }
  if (mode === "move") {
    for (const id of selection) {
      if (!landed.has(id) && paint[id] !== restoreWith) changes.set(id, restoreWith);
    }
  }
  return { ...footprint, status: "valid", source: pattern, changes };
}

export function applyNativeMotifPlacement(pattern: NativePattern, placement: NativeMotifPlacement): NativePattern | undefined {
  if (placement.status !== "valid" || pattern.geometry !== placement.source.geometry ||
    pattern.paint !== placement.source.paint || pattern.indicatorBeadLetter !== placement.source.indicatorBeadLetter) return;
  if (!placement.changes.size) return pattern;
  const paint = { ...pattern.paint };
  for (const [id, letter] of placement.changes) {
    if (letter === undefined) delete paint[id];
    else paint[id] = letter;
  }
  return { ...pattern, paint };
}
