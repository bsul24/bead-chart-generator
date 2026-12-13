import type { NativePattern, PositionId } from "../types/pattern";
import { commitNativeEdit, type NativeEditingSession } from "./native-editing-session";
import { applyNativeMotifPlacement, validateNativeMotifPlacement } from "./native-motif-placement";
import type { NativeMotifTranslation } from "./native-spatial-map";
import { findNativeMotif } from "./native-pattern";

const emptyPositions: ReadonlySet<PositionId> = new Set();
const emptyBackground: ReadonlySet<string> = new Set();

type NativeMotifState = Readonly<{
  positions: ReadonlySet<PositionId>;
  background: ReadonlySet<string>;
  restoreWith: string;
  duplicating: boolean;
}>;

export type NativeEditorState = Readonly<{
  session: NativeEditingSession;
  motif: NativeMotifState;
}>;

export type NativeEditorTransition = (editor: NativeEditorState) => NativeEditorState;

export function createNativeEditorState(session: NativeEditingSession): NativeEditorState {
  return { session, motif: { positions: emptyPositions, background: emptyBackground, restoreWith: "", duplicating: false } };
}

function withSelection(editor: NativeEditorState, positions: ReadonlySet<PositionId>): NativeEditorState {
  return { ...editor, motif: { ...editor.motif, positions: positions.size ? positions : emptyPositions, duplicating: false } };
}

export function changeNativeMotifBackground(editor: NativeEditorState, letter: string, designated: boolean): NativeEditorState {
  const { motif } = editor;
  if (motif.background.has(letter) === designated) return editor;
  const background = new Set(motif.background);
  if (designated) background.add(letter);
  else background.delete(letter);
  const restoreWith = background.size === 1 ? [...background][0] : background.has(motif.restoreWith) ? motif.restoreWith : "";
  return { ...editor, motif: { positions: emptyPositions, background, restoreWith, duplicating: false } };
}

export function canDuplicateNativeMotif(editor: NativeEditorState) {
  return editor.motif.positions.size > 0;
}

export function toggleNativeMotifDuplicate(editor: NativeEditorState): NativeEditorState {
  return canDuplicateNativeMotif(editor)
    ? { ...editor, motif: { ...editor.motif, duplicating: !editor.motif.duplicating } }
    : editor;
}

function containsComponent(positions: ReadonlySet<PositionId>, component: ReadonlySet<PositionId>) {
  for (const id of component) {
    if (!positions.has(id)) return false;
  }
  return true;
}

// Prepare the component once before the browser decides whether to cancel a gesture.
export function prepareNativeMotifSelection(
  editor: NativeEditorState, id: PositionId | undefined, extend: boolean,
): NativeEditorTransition | undefined {
  const { session, motif: { background } } = editor;
  const component = id ? findNativeMotif(session.pattern, id, background) : emptyPositions;
  if (extend && !component.size) return;

  const select: NativeEditorTransition = (current) => {
    const { positions, duplicating } = current.motif;
    if (!extend) {
      if (duplicating && component.size === positions.size && containsComponent(positions, component)) return current;
      return withSelection(current, component);
    }
    const next = new Set(positions);
    if (containsComponent(positions, component)) {
      for (const id of component) next.delete(id);
    } else {
      for (const id of component) next.add(id);
    }
    return withSelection(current, next);
  };

  const selected = select(editor);
  if (selected === editor) return;
  return (current) => {
    if (current.session.id !== session.id ||
      current.session.beadAssignmentRevision !== session.beadAssignmentRevision ||
      current.session.pattern.geometry !== session.pattern.geometry ||
      current.motif.background !== background) return current;
    return current === editor ? selected : select(current);
  };
}

export function updateNativeEditorSession(
  editor: NativeEditorState, update: (session: NativeEditingSession) => NativeEditingSession,
): NativeEditorState {
  const session = update(editor.session);
  if (session === editor.session) return editor;
  if (session.id !== editor.session.id) return createNativeEditorState(session);
  const next = { ...editor, session };
  if (session.beadAssignmentRevision !== editor.session.beadAssignmentRevision ||
    session.pattern.geometry !== editor.session.pattern.geometry) {
    return withSelection(next, emptyPositions);
  }
  return next;
}

export function getNativeMotifRestoreLetter({ motif, session }: NativeEditorState) {
  const { background, restoreWith } = motif;
  return background.has(restoreWith) && Object.hasOwn(session.pattern.swatches, restoreWith) ? restoreWith : "";
}

export function changeNativeMotifRestore(editor: NativeEditorState, restoreWith: string): NativeEditorState {
  if (editor.motif.restoreWith === restoreWith) return editor;
  return { ...editor, motif: { ...editor.motif, restoreWith } };
}

export type NativeMotifDragSource = Readonly<{
  sessionId: number;
  pattern: NativePattern;
  motif: NativeMotifState;
  restoreLetter: string;
}>;

export function beginNativeMotifDrag(editor: NativeEditorState, id: PositionId): NativeMotifDragSource | undefined {
  if (!editor.motif.positions.has(id)) return;
  return {
    sessionId: editor.session.id,
    pattern: editor.session.pattern,
    motif: editor.motif,
    restoreLetter: getNativeMotifRestoreLetter(editor),
  };
}

export function isCurrentNativeMotifDrag(editor: NativeEditorState, source: NativeMotifDragSource) {
  return editor.session.id === source.sessionId && editor.motif === source.motif &&
    (source.motif.duplicating || getNativeMotifRestoreLetter(editor) === source.restoreLetter);
}

export function previewNativeMotifDrag(source: NativeMotifDragSource, translation: NativeMotifTranslation) {
  const placement = validateNativeMotifPlacement(
    source.pattern, source.motif.positions, translation,
    source.motif.duplicating ? "duplicate" : "move", source.restoreLetter || undefined,
  );
  return { source, placement };
}

export type NativeMotifDragPreview = ReturnType<typeof previewNativeMotifDrag>;

export function landNativeMotif(editor: NativeEditorState, { source, placement }: NativeMotifDragPreview): NativeEditorState {
  if (!isCurrentNativeMotifDrag(editor, source)) return editor;
  const placed = applyNativeMotifPlacement(editor.session.pattern, placement);
  if (!placed) return editor;
  const session = commitNativeEdit(editor.session, () => placed);
  return withSelection({ ...editor, session }, new Set(placement.landed.keys()));
}
