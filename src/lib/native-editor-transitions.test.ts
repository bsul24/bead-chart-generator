import { expect, test } from "vitest";
import type { PositionId } from "../types/pattern";
import {
  beginNativeSave, commitNativeEdit, completeNativeSave, createNativeEditingSession, redoNativeEdit, undoNativeEdit,
} from "./native-editing-session";
import {
  beginNativeMotifDrag,
  canDuplicateNativeMotif,
  changeNativeMotifBackground,
  createNativeEditorState,
  landNativeMotif,
  prepareNativeMotifSelection,
  previewNativeMotifDrag,
  toggleNativeMotifDuplicate,
  updateNativeEditorSession,
  type NativeEditorState,
} from "./native-editor-transitions";
import { createPilotPattern, paintNativePosition, setNativeSwatch } from "./native-pattern";

const pattern = {
  ...createPilotPattern("Editor transitions"),
  swatches: { A: "#aabbcc", B: "#bb2255" },
  paint: { "5:10": "B", "5:11": "B", "5:12": "A", "5:30": "B" },
};

function start() {
  return createNativeEditorState(createNativeEditingSession(1, pattern));
}

function select(editor: NativeEditorState, id?: PositionId, extend = false) {
  return prepareNativeMotifSelection(editor, id, extend)?.(editor) ?? editor;
}

test("Duplicate arms for a selected motif and follows changes to its footprint and background", () => {
  const empty = start();
  expect(canDuplicateNativeMotif(empty)).toBe(false);
  expect(toggleNativeMotifDuplicate(empty)).toBe(empty);
  const background = changeNativeMotifBackground(empty, "A", true);
  const selected = select(background, "5:10");
  expect(selected.motif.positions).toEqual(new Set(["5:10", "5:11"]));

  expect(canDuplicateNativeMotif(selected)).toBe(true);
  const armed = toggleNativeMotifDuplicate(selected);
  expect(armed.motif.duplicating).toBe(true);
  expect(select(armed, "5:11")).toBe(armed);
  expect(select(armed, "5:12", true)).toBe(armed);

  const extended = select(armed, "5:30", true);
  expect(extended.motif.positions).toEqual(new Set(["5:10", "5:11", "5:30"]));
  expect(extended.motif.duplicating).toBe(false);
  expect(select(extended, "5:10", true).motif.positions).toEqual(new Set(["5:30"]));

  const cleared = changeNativeMotifBackground(armed, "A", false);
  expect(cleared.motif.positions.size).toBe(0);
  expect(cleared.motif.duplicating).toBe(false);
  expect(select(cleared, "5:10").motif.positions).toEqual(new Set(["5:10", "5:11", "5:12"]));
  expect(select(armed).motif.positions.size).toBe(0);
});

test("assignment edits and their Undo and Redo invalidate selection and Duplicate", () => {
  const background = changeNativeMotifBackground(start(), "A", true);
  const armed = (editor: NativeEditorState) => toggleNativeMotifDuplicate(select(editor, "5:10"));
  const painted = updateNativeEditorSession(armed(background), (session) =>
    commitNativeEdit(session, (pattern) => paintNativePosition(pattern, "5:30", "A")));
  const undone = updateNativeEditorSession(armed(painted), undoNativeEdit);
  const redone = updateNativeEditorSession(armed(undone), redoNativeEdit);

  for (const editor of [painted, undone, redone]) {
    expect(editor.motif.positions.size).toBe(0);
    expect(editor.motif.duplicating).toBe(false);
    expect(editor.motif.background).toEqual(new Set(["A"]));
  }
  const replaced = updateNativeEditorSession(armed(redone), () => createNativeEditingSession(2, pattern));
  expect(replaced.motif.positions.size).toBe(0);
  expect(replaced.motif.background.size).toBe(0);
});

test("Save, visual edits and their history, and no-op paint preserve selection and Duplicate", () => {
  const armed = toggleNativeMotifDuplicate(select(start(), "5:10"));
  const visual = updateNativeEditorSession(armed, (session) =>
    commitNativeEdit(session, (pattern) => setNativeSwatch(pattern, "B", "#111111")));
  const undone = updateNativeEditorSession(visual, undoNativeEdit);
  const noop = updateNativeEditorSession(undone, (session) =>
    commitNativeEdit(session, (pattern) => paintNativePosition(pattern, "5:10", "B")));
  expect(noop).toBe(undone);
  const redone = updateNativeEditorSession(noop, redoNativeEdit);
  const [saving, request] = beginNativeSave(redone.session, true);
  const savingEditor = updateNativeEditorSession(redone, () => saving);
  const saved = updateNativeEditorSession(savingEditor, (session) => completeNativeSave(session, request, {
    saved: { pattern: { ...request.pattern, name: "Saved copy" }, version: 2, revision: "copy" },
  }));

  expect(saved.session.pattern.name).toBe("Saved copy");
  for (const editor of [visual, undone, redone, savingEditor, saved]) {
    expect(editor.motif.positions).toBe(armed.motif.positions);
    expect(editor.motif.duplicating).toBe(true);
  }
});

function preview(editor: NativeEditorState, columns: number, bands = 0) {
  const source = beginNativeMotifDrag(editor, "5:10");
  if (!source) throw new Error("Expected 5:10 to start a motif drag");
  return previewNativeMotifDrag(source, { columns, bands });
}

test("blocked or fully clipped placements preserve Duplicate for a retry, then land in one edit", () => {
  const selected = select(changeNativeMotifBackground(start(), "A", true), "5:10");
  expect(beginNativeMotifDrag(selected, "5:30")).toBeUndefined();
  const armed = toggleNativeMotifDuplicate(selected);
  const blocked = preview(armed, 1);
  const clipped = preview(armed, 0, -50);
  expect(blocked.placement.status).toBe("blocked");
  expect(clipped.placement.status).toBe("clipped");
  expect(landNativeMotif(armed, blocked)).toBe(armed);
  expect(landNativeMotif(armed, clipped)).toBe(armed);

  const landed = landNativeMotif(armed, preview(armed, 5));
  expect(landed.session.pattern.paint).toEqual({ ...pattern.paint, "5:15": "B", "5:16": "B" });
  expect(landed.motif.positions).toEqual(new Set(["5:15", "5:16"]));
  expect(landed.motif.duplicating).toBe(false);
  const undone = updateNativeEditorSession(landed, undoNativeEdit);
  expect(undone.session.pattern).toBe(pattern);
  expect(undone.session.undo).toBeUndefined();
  expect(undone.motif.positions.size).toBe(0);
});

test("stale placement cannot publish a Pattern or selection even after restoring its assignments", () => {
  const background = changeNativeMotifBackground(start(), "A", true);
  const armed = toggleNativeMotifDuplicate(select(background, "5:10"));
  const placement = preview(armed, 5);
  expect(placement.placement.status).toBe("valid");

  const painted = updateNativeEditorSession(armed, (session) =>
    commitNativeEdit(session, (pattern) => paintNativePosition(pattern, "5:30", "A")));
  const undone = updateNativeEditorSession(painted, undoNativeEdit);
  expect(undone.session.pattern).toBe(pattern);
  const selectedAgain = toggleNativeMotifDuplicate(select(undone, "5:10"));
  const replaced = updateNativeEditorSession(armed, () => createNativeEditingSession(2, pattern));
  for (const current of [
    painted, selectedAgain, select(armed, "5:30"), toggleNativeMotifDuplicate(armed),
    changeNativeMotifBackground(armed, "A", false), select(replaced, "5:10"),
  ]) {
    expect(landNativeMotif(current, placement)).toBe(current);
  }
});

test("a footprint-only duplicate selects the landing and keeps existing Undo and Redo", () => {
  const seeded = { ...pattern, paint: { "5:10": "B", "5:20": "B" } };
  const opened = createNativeEditorState(createNativeEditingSession(1, seeded));
  const editSwatch = (color: string) => updateNativeEditorSession(opened, (session) =>
    commitNativeEdit(session, (pattern) => setNativeSwatch(pattern, "A", color)));
  const edited = editSwatch("#111111");
  const editedAgain = updateNativeEditorSession(edited, (session) =>
    commitNativeEdit(session, (pattern) => setNativeSwatch(pattern, "A", "#222222")));
  const undone = updateNativeEditorSession(editedAgain, undoNativeEdit);
  const armed = toggleNativeMotifDuplicate(select(undone, "5:10"));

  const landed = landNativeMotif(armed, preview(armed, 10));
  expect(landed.motif.positions).toEqual(new Set(["5:20"]));
  expect(landed.motif.duplicating).toBe(false);
  expect(landed.session).toBe(armed.session);
  expect(updateNativeEditorSession(landed, undoNativeEdit).session.pattern).toBe(seeded);
  expect(updateNativeEditorSession(landed, redoNativeEdit).session.pattern).toBe(editedAgain.session.pattern);
});

test("Undo of a background Swatch leaves the footprint but expires a move using that Swatch", () => {
  const seeded = { ...pattern, swatches: { B: "#bb2255" }, paint: { "5:10": "B" } };
  const opened = createNativeEditorState(createNativeEditingSession(1, seeded));
  const withSwatch = updateNativeEditorSession(opened, (session) =>
    commitNativeEdit(session, (pattern) => setNativeSwatch(pattern, "A", "#111111")));
  const selected = select(changeNativeMotifBackground(withSwatch, "A", true), "5:10");
  const placement = preview(selected, 5);
  const undone = updateNativeEditorSession(selected, undoNativeEdit);

  expect(undone.motif.positions).toEqual(new Set(["5:10"]));
  expect(landNativeMotif(undone, placement)).toBe(undone);
  const landed = landNativeMotif(undone, preview(undone, 5));
  expect(landed.session.pattern.paint).toEqual({ "5:15": "B" });
  expect(landed.motif.positions).toEqual(new Set(["5:15"]));
});
