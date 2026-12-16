import { expect, test } from "vitest";
import {
  beginNativeSave,
  commitNativeEdit,
  completeNativeSave,
  createNativeEditingSession,
  isNativeSessionDirty,
  hasNativeWorkAtRisk,
  redoNativeEdit,
  undoNativeEdit,
  verifyNativeRevision,
} from "./native-editing-session";
import { createPilotPattern, fillNativePattern, paintNativePosition, setNativeSwatch } from "./native-pattern";
import type { NativePattern } from "../types/pattern";

const mixed: NativePattern = {
  ...createPilotPattern("Mixed pilot"),
  paint: { "38:1": "A", "38:2": "B" },
  indicatorBeadLetter: "B",
  swatches: { A: "#112233", B: "#445566" },
};

test("one linked edit restores exact mixed assignments, including unassigned beads", () => {
  const opened = createNativeEditingSession(1, mixed, { pattern: mixed, version: 2, revision: "original" });
  const normalized = commitNativeEdit(opened, (pattern) => paintNativePosition(pattern, "38:1", "A"));

  expect(normalized.pattern.paint["38:2"]).toBe("A");
  expect(normalized.pattern.paint["38:96"]).toBe("A");
  expect(normalized.pattern.indicatorBeadLetter).toBe("A");
  expect(isNativeSessionDirty(normalized)).toBe(true);

  const undone = undoNativeEdit(normalized);
  expect(undone.pattern).toEqual(mixed);
  expect(isNativeSessionDirty(undone)).toBe(false);
  expect(redoNativeEdit(undone).pattern).toEqual(normalized.pattern);
});

test("a repeated whole-Pattern fill preserves redo, and a changing fill clears it", () => {
  const filled = fillNativePattern(mixed, "A");
  const opened = createNativeEditingSession(1, filled, { pattern: filled, version: 2, revision: "filled" });
  const edited = commitNativeEdit(opened, (pattern) => paintNativePosition(pattern, "1:3", "B"));
  const undone = undoNativeEdit(edited);

  const unchanged = commitNativeEdit(undone, (pattern) => fillNativePattern(pattern, "A"));
  expect(isNativeSessionDirty(unchanged)).toBe(false);
  expect(redoNativeEdit(unchanged).pattern.paint["1:3"]).toBe("B");
  expect(undoNativeEdit(unchanged).pattern).toEqual(filled);

  const changed = commitNativeEdit(unchanged, (pattern) => fillNativePattern(pattern, "B"));
  expect(redoNativeEdit(changed).pattern.paint["1:4"]).toBe("B");
  expect(undoNativeEdit(changed).pattern).toEqual(filled);
});

const savedRevision = (pattern: NativePattern, revision: string) => ({ pattern, version: 2 as const, revision });
const paintB = (pattern: NativePattern) => paintNativePosition(pattern, "1:3", "B");
const paintNext = (pattern: NativePattern) => paintNativePosition(pattern, "1:4", "A");

test("a save captures committed work while newer edits and both branches remain available", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const painted = commitNativeEdit(opened, paintB);
  const [saving, request] = beginNativeSave(painted);
  const newer = commitNativeEdit(saving, paintNext);
  const latest = completeNativeSave(newer, request, { saved: savedRevision(request.pattern, "painted") });

  expect(request.pattern.paint["1:4"]).toBeUndefined();
  expect(latest.pattern.paint["1:4"]).toBe("A");
  expect(isNativeSessionDirty(latest)).toBe(true);

  const atBaseline = undoNativeEdit(latest);
  expect(isNativeSessionDirty(atBaseline)).toBe(false);
  const [resaving, next] = beginNativeSave(atBaseline);
  const savedAgain = completeNativeSave(resaving, next, { saved: savedRevision(next.pattern, "painted again") });
  expect(undoNativeEdit(savedAgain).pattern).toEqual(mixed);
  expect(isNativeSessionDirty(undoNativeEdit(savedAgain))).toBe(true);
  expect(isNativeSessionDirty(redoNativeEdit(undoNativeEdit(savedAgain)))).toBe(false);
  expect(redoNativeEdit(savedAgain).pattern.paint["1:4"]).toBe("A");
});

test("out-of-order saves protect the newer baseline and feedback, and replacements ignore both outcomes", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const [first, early] = beginNativeSave(commitNativeEdit(opened, paintB));
  const [second, late] = beginNativeSave(commitNativeEdit(first, paintNext));
  const oldSuccess = { saved: savedRevision(early.pattern, "early") };
  const newSuccess = { saved: savedRevision(late.pattern, "late") };

  const newestSaved = completeNativeSave(second, late, newSuccess);
  expect(completeNativeSave(newestSaved, early, oldSuccess)).toBe(newestSaved);
  expect(completeNativeSave(newestSaved, early, { error: "conflict" })).toBe(newestSaved);

  const newestFailed = completeNativeSave(second, late, { error: "conflict" });
  expect(newestFailed.saved?.revision).toBe("original");
  const olderSaved = completeNativeSave(newestFailed, early, oldSuccess);
  expect(olderSaved.saved?.revision).toBe("early");
  expect(olderSaved.saveFeedback?.error).toBe("conflict");
  expect(olderSaved.canSaveCopy).toBe(true);
  expect(olderSaved.pattern.paint["1:4"]).toBe("A");
  expect(isNativeSessionDirty(olderSaved)).toBe(true);

  const reopened = createNativeEditingSession(2, mixed, savedRevision(mixed, "original"));
  expect(completeNativeSave(reopened, late, newSuccess)).toBe(reopened);
  expect(completeNativeSave(reopened, late, { error: "write" })).toBe(reopened);
  expect(undoNativeEdit(reopened)).toBe(reopened);
});

test("a successful copy keeps both branches under the copy name and retires requests for the old identity", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const painted = commitNativeEdit(opened, paintB);
  const withRedo = undoNativeEdit(commitNativeEdit(painted, (pattern) => setNativeSwatch(pattern, "C", "#123")));
  const [saving, ordinary] = beginNativeSave(withRedo);
  const conflict = completeNativeSave(saving, ordinary, { error: "conflict" });
  const [copying, copy] = beginNativeSave(conflict, true);
  const failed = completeNativeSave(copying, copy, { error: "write" });
  expect(failed.canSaveCopy).toBe(true);
  expect(failed.saved?.revision).toBe("original");
  expect(redoNativeEdit(failed).pattern.swatches.C).toBe("#112233");

  const [retrying, retry] = beginNativeSave(failed, true);
  const [pending, oldIdentity] = beginNativeSave(retrying);
  const copyName = "Mixed pilot (2)";
  const copied = completeNativeSave(pending, retry, {
    saved: savedRevision({ ...retry.pattern, name: copyName }, "copy"),
  });
  expect(isNativeSessionDirty(copied)).toBe(false);
  expect(completeNativeSave(copied, oldIdentity, { error: "conflict" })).toBe(copied);
  expect(completeNativeSave(copied, oldIdentity, { saved: savedRevision(oldIdentity.pattern, "old identity") })).toBe(copied);
  expect(undoNativeEdit(copied).pattern).toEqual({ ...mixed, name: copyName });
  const redone = redoNativeEdit(copied);
  expect(redone.pattern.name).toBe(copyName);
  expect(redone.pattern.swatches.C).toBe("#112233");
  expect(isNativeSessionDirty(redone)).toBe(true);

  const [, next] = beginNativeSave(redone);
  expect(next.pattern.name).toBe(copyName);
  expect(next.replace?.revision).toBe("copy");
});

test("bead assignment revisions advance through edits and history, independently of visual edits and saves", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const painted = commitNativeEdit(opened, paintB);
  const [saving, request] = beginNativeSave(painted);
  const saved = completeNativeSave(saving, request, { saved: savedRevision(request.pattern, "painted") });
  const swatchEdit = commitNativeEdit(saved, (pattern) => setNativeSwatch(pattern, "B", "#000"));
  const visualUndo = undoNativeEdit(swatchEdit);
  expect(painted.beadAssignmentRevision).toBe(opened.beadAssignmentRevision + 1);
  expect(saved.beadAssignmentRevision).toBe(painted.beadAssignmentRevision);
  expect(visualUndo.beadAssignmentRevision).toBe(saved.beadAssignmentRevision);
  expect(redoNativeEdit(visualUndo).beadAssignmentRevision).toBe(saved.beadAssignmentRevision);

  const assignmentUndo = undoNativeEdit(visualUndo);
  expect(assignmentUndo.pattern).toBe(mixed);
  expect(assignmentUndo.beadAssignmentRevision).toBe(visualUndo.beadAssignmentRevision + 1);
  const assignmentRedo = redoNativeEdit(assignmentUndo);
  expect(assignmentRedo.beadAssignmentRevision).toBe(assignmentUndo.beadAssignmentRevision + 1);

  const linkedOnly = commitNativeEdit(assignmentRedo, (pattern) => ({ ...pattern, indicatorBeadLetter: "A" }));
  expect(linkedOnly.beadAssignmentRevision).toBe(assignmentRedo.beadAssignmentRevision + 1);
});

test("settings-only edits participate in history and a captured save without changing bead assignment revisions", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const firstSettings = {
    ...mixed.artworkSettings,
    visualPreview: { ...mixed.artworkSettings.visualPreview, beadWidth: 8.1 },
  };
  const applied = commitNativeEdit(opened, (pattern) => ({ ...pattern, artworkSettings: firstSettings }));
  expect(isNativeSessionDirty(applied)).toBe(true);
  expect(applied.pattern.artworkSettings).not.toBe(firstSettings);
  expect(() => commitNativeEdit(applied, (pattern) => ({
    ...pattern, artworkSettings: {
      ...pattern.artworkSettings, visualPreview: { ...pattern.artworkSettings.visualPreview, beadHeight: 30 },
    },
  }))).toThrow("invalid Visual Preview dimensions");
  expect(applied.beadAssignmentRevision).toBe(opened.beadAssignmentRevision);

  const undone = undoNativeEdit(applied);
  expect(isNativeSessionDirty(undone)).toBe(false);
  expect(undone.beadAssignmentRevision).toBe(opened.beadAssignmentRevision);
  const equivalent = commitNativeEdit(undone, (pattern) => ({
    ...pattern, artworkSettings: structuredClone(pattern.artworkSettings),
  }));
  expect(equivalent).toBe(undone);
  const redone = redoNativeEdit(equivalent);
  expect(redone.pattern.artworkSettings).toEqual(firstSettings);
  expect(redone.beadAssignmentRevision).toBe(opened.beadAssignmentRevision);

  const [saving, request] = beginNativeSave(redone);
  const latest = commitNativeEdit(saving, (pattern) => ({
    ...pattern, artworkSettings: { ...pattern.artworkSettings, row38Format: "broken-out" },
  }));
  const saved = completeNativeSave(latest, request, { saved: savedRevision(request.pattern, "settings") });
  expect(saved.saved?.pattern.artworkSettings).toEqual(firstSettings);
  expect(saved.pattern.artworkSettings.row38Format).toBe("broken-out");
  expect(isNativeSessionDirty(saved)).toBe(true);
  expect(isNativeSessionDirty(undoNativeEdit(saved))).toBe(false);
});

test("a live slider edit that returns to its starting value preserves Undo and Redo", () => {
  const opened = createNativeEditingSession(1, mixed);
  const changeWidth = (groupWidth: number) => (pattern: NativePattern): NativePattern => ({
    ...pattern, artworkSettings: {
      ...pattern.artworkSettings, chartLayout: { ...pattern.artworkSettings.chartLayout, groupWidth },
    },
  });
  const beforeDrag = undoNativeEdit(commitNativeEdit(opened, changeWidth(60)));
  const drag = Symbol();
  const moved = commitNativeEdit(beforeDrag, changeWidth(65), drag);
  const movedAgain = commitNativeEdit(moved, changeWidth(75), drag);
  expect(undoNativeEdit(movedAgain).pattern.artworkSettings.chartLayout.groupWidth).toBe(49);
  const restored = commitNativeEdit(movedAgain, changeWidth(49), drag);
  expect(restored.undo).toBe(beforeDrag.undo);
  expect(restored.redo).toBe(beforeDrag.redo);
  expect(redoNativeEdit(restored).pattern.artworkSettings.chartLayout.groupWidth).toBe(60);
});

test("discard protection tracks actual edits, including Undo while a save is in flight", () => {
  const fresh = createNativeEditingSession(1, mixed);
  expect(hasNativeWorkAtRisk(fresh)).toBe(false);
  const edited = commitNativeEdit(fresh, (pattern) => ({ ...pattern, showFirstRowMarker: !pattern.showFirstRowMarker }));
  expect(hasNativeWorkAtRisk(edited)).toBe(true);
  const [saving, request] = beginNativeSave(edited, false);
  const undone = undoNativeEdit(saving);
  expect(hasNativeWorkAtRisk(undone)).toBe(false);
  expect(hasNativeWorkAtRisk(undone, request.pattern)).toBe(true);
});

test("a refresh that sees our own write before completion does not leave a conflict", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const [saving, request] = beginNativeSave(commitNativeEdit(opened, paintB));
  const saved = savedRevision(request.pattern, "ours");
  const refreshed = verifyNativeRevision(saving, saved);
  expect(refreshed.canSaveCopy).toBe(false);
  const finished = completeNativeSave(refreshed, request, { saved });
  expect(finished.canSaveCopy).toBe(false);
  expect(finished.saveFeedback?.error).toBeUndefined();
});

test("a newer or missing revision observed before completion still requires recovery", () => {
  const opened = createNativeEditingSession(1, mixed, savedRevision(mixed, "original"));
  const [saving, request] = beginNativeSave(commitNativeEdit(opened, paintB));
  const saved = savedRevision(request.pattern, "ours");
  for (const other of [savedRevision(request.pattern, "other"), undefined]) {
    const refreshed = verifyNativeRevision(verifyNativeRevision(saving, saved), other);
    const finished = completeNativeSave(refreshed, request, { saved });
    expect(finished.saved?.revision).toBe("ours");
    expect(finished.canSaveCopy).toBe(true);
    expect(finished.saveFeedback?.error).toBe("conflict");
  }
});

test("refresh while waiting for the lock keeps the old baseline until success or rejection", () => {
  const original = savedRevision(mixed, "original");
  const opened = createNativeEditingSession(1, mixed, original);
  const [saving, request] = beginNativeSave(commitNativeEdit(opened, paintB));
  const waiting = verifyNativeRevision(saving, original);
  const saved = savedRevision(request.pattern, "ours");
  expect(completeNativeSave(waiting, request, { saved }).canSaveCopy).toBe(false);

  const changed = verifyNativeRevision(waiting, savedRevision(mixed, "other"));
  for (const error of ["conflict", "write", "read"] as const) {
    const failed = completeNativeSave(changed, request, { error });
    expect(failed.saved).toBe(original);
    expect(failed.saveFeedback?.error).toBe("conflict");
    expect(failed.canSaveCopy).toBe(true);
  }
  const unreadable = completeNativeSave(waiting, request, { error: "read" });
  expect(unreadable.canSaveCopy).toBe(false);
  expect(verifyNativeRevision(unreadable, savedRevision(mixed, "other")).canSaveCopy).toBe(true);
});
