import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  getLinkedColor,
  getLinkedColorPositions,
  getPositionBeadLetter,
  nativeBeadLetters,
  paintNativePosition,
  paintNativePositions,
  setLinkedColorSwatch,
  setNativeSwatch,
} from "./lib/native-pattern";
import { downloadBlob, getPatternFileSlug } from "./lib/file-download";
import {
  commitNativeEdit,
  isNativeSessionDirty,
  redoNativeEdit,
  undoNativeEdit,
  type NativeEditingSession,
} from "./lib/native-editing-session";
import {
  findSavedNativePattern,
  listenForNativeLibraryChanges,
  parseNativeBackup,
  readNativeLibrary,
  saveNativePattern,
  serializeNativeBackup,
  type SavedNativePattern,
} from "./lib/native-pattern-library";
import { getNativeSlotTarget, nativeSlotAt, observePaintGridWidth, visitPaintPointerTargets } from "./lib/native-canvas-hit-test";
import {
  beginNativeMotifDrag,
  canDuplicateNativeMotif,
  changeNativeMotifBackground,
  changeNativeMotifRestore,
  getNativeMotifRestoreLetter,
  isCurrentNativeMotifDrag,
  landNativeMotif,
  prepareNativeMotifSelection,
  previewNativeMotifDrag,
  toggleNativeMotifDuplicate,
  updateNativeEditorSession,
  type NativeEditorState,
  type NativeEditorTransition,
  type NativeMotifDragPreview,
  type NativeMotifDragSource,
} from "./lib/native-editor-transitions";
import type { NativeMotifPlacement } from "./lib/native-motif-placement";
import { measureMotifDrag } from "./lib/native-motif-preview";
import { nativeBandPitch, projectNativeDesign, type NativeMotifTranslation } from "./lib/native-spatial-map";
import { isLegacyPilotGeometry, pilotPatternGeometry } from "./lib/pilot-pattern-geometry";
import { defaultBeadFace, visualPreviewLayout } from "./lib/native-artwork-settings";
import { getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "./types/pattern";
import NativeHelp from "./NativeHelp";
import NativeArtworkView from "./NativeArtworkView";
import { createNativeSaveLifecycle } from "./lib/native-save-lifecycle";
import { useNativeLinePaint, type NativeLineTool } from "./lib/use-native-line-paint";
import "./NativePatternWorkspace.css";

function describeGeometry({ stitchesAround, designRowCount, beadSize, bottomDepth }: NativePatternGeometry["dimensions"]) {
  return `${stitchesAround} stitches around · ${designRowCount} Design Rows · ${beadSize} beads · ${bottomDepth}-row taper`;
}

type PaintStroke = {
  pointerId: number;
  letter: string;
  last: { x: number; y: number };
  visited: Set<PositionId>;
  linked: boolean;
  sampleSpacing: number;
  frame?: number;
};

type PaintPreview = Pick<PaintStroke, "letter" | "linked"> & { visited: ReadonlySet<PositionId> };

type MotifDrag = {
  pointerId: number;
  element: HTMLElement;
  source: NativeMotifDragSource;
  view: NonNullable<ReturnType<typeof measureMotifDrag>>;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  frame?: number;
  translation?: NativeMotifTranslation;
  preview?: NativeMotifDragPreview;
};

function warnBeforeExit(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

export default function NativePatternWorkspace({ visible, onWarning }: { visible: boolean; onWarning: (warning: string) => void }) {
  const [lifecycle] = useState(() => createNativeSaveLifecycle({
    read: readNativeLibrary,
    write: saveNativePattern,
    clock: {
      now: () => Date.now(),
      after(delay, check) {
        const timer = window.setTimeout(check, delay);
        return () => window.clearTimeout(timer);
      },
    },
  }));
  const { editor, library, selectedName, message, creatingAnother, restoreLibrary, writing, atRisk, revisionCurrent } =
    useSyncExternalStore(lifecycle.subscribe, lifecycle.getSnapshot);
  const session = editor?.session;
  const [backupError, setBackupError] = useState<{ sessionId?: number; error: string }>();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const startAnotherButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const slider = useRef<{ pointerId: number; sessionId?: number }>(undefined);
  const creating = !session || creatingAnother;
  const restoring = restoreLibrary !== undefined;
  const dirty = session && isNativeSessionDirty(session);
  const editorId = session?.id;
  const saveFeedback = session?.saveFeedback;
  let saveError = "";
  if (library.readFailed && session) {
    saveError = "Could not verify the saved revision. Retry opening the Pattern library.";
  } else if (saveFeedback?.error === "conflict") {
    saveError = "The saved Pattern changed, is missing or the name is in use. Save as a copy or open a saved Pattern.";
  } else if (saveFeedback?.error === "write") {
    const action = saveFeedback.copy ? "Save as a copy" : "Save Pattern";
    saveError = `Could not save the Pattern. Your edits are still open. Check browser storage, then try ${action} again.`;
  }
  useEffect(() => onWarning(saveError), [onWarning, saveError]);
  const selected = findSavedNativePattern(library.patterns, selectedName);
  const savedGeometry = session?.saved?.pattern.geometry;
  const legacyPilot = useMemo(() => savedGeometry && isLegacyPilotGeometry(savedGeometry), [savedGeometry]);

  useLayoutEffect(() => {
    if (!atRisk) return;
    window.addEventListener("beforeunload", warnBeforeExit);
    return () => window.removeEventListener("beforeunload", warnBeforeExit);
  }, [atRisk]);

  useEffect(() => {
    function checkVisibility() {
      if (document.visibilityState === "visible") lifecycle.checkOverdue();
    }
    function cancelSlider() {
      const current = slider.current;
      if (!current) return;
      slider.current = undefined;
      lifecycle.setGesture(current.sessionId, "slider", false);
    }
    function releaseSlider(event: PointerEvent) {
      if (event.pointerId === slider.current?.pointerId) cancelSlider();
    }
    const stopListening = listenForNativeLibraryChanges(lifecycle.libraryChanged);
    document.addEventListener("visibilitychange", checkVisibility);
    window.addEventListener("pointerup", releaseSlider);
    window.addEventListener("pointercancel", releaseSlider);
    window.addEventListener("blur", cancelSlider);
    return () => {
      stopListening();
      document.removeEventListener("visibilitychange", checkVisibility);
      window.removeEventListener("pointerup", releaseSlider);
      window.removeEventListener("pointercancel", releaseSlider);
      window.removeEventListener("blur", cancelSlider);
    };
  }, [lifecycle]);

  const setCanvasActive = useCallback((active: boolean) => {
    lifecycle.setGesture(editorId, "canvas", active);
  }, [lifecycle, editorId]);

  const transitionEditor = useCallback((transition: NativeEditorTransition) => {
    lifecycle.transition(editorId, transition);
  }, [lifecycle, editorId]);

  const updateSession = useCallback((update: (session: NativeEditingSession) => NativeEditingSession) => {
    transitionEditor((current) => updateNativeEditorSession(current, update));
  }, [transitionEditor]);

  const commitEdit = useCallback((edit: (pattern: NativePattern) => NativePattern, group?: symbol) => {
    updateSession((current) => commitNativeEdit(current, edit, group));
  }, [updateSession]);

  function createPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Enter a Pattern name.");
      return;
    }
    if (findSavedNativePattern(library.patterns, trimmed)) {
      setNameError("A saved Pattern already uses this name. Enter a different name or open the saved Pattern.");
      return;
    }
    lifecycle.createPattern(createPilotPattern(trimmed));
    setName("");
    setNameError("");
  }

  function upgradeCurrent() {
    if (window.confirm("Save an upgraded copy with an unassigned terminal bead? The original saved Pattern and its backup will remain available.")) {
      lifecycle.upgradePattern();
    }
  }

  function openSelected() {
    if (!selected || (atRisk && !window.confirm("Discard unsaved edits and open the saved Pattern?"))) return;
    lifecycle.openSelected();
  }

  function downloadBackup(selected: SavedNativePattern) {
    try {
      const latest = lifecycle.refreshLibrary();
      const saved = latest.readFailed ? selected : findSavedNativePattern(latest.patterns, selected.pattern.name);
      if (!saved) {
        setBackupError({ sessionId: editorId, error: "This Pattern is no longer in the library. Choose another saved Pattern." });
        return;
      }
      const json = serializeNativeBackup(saved);
      downloadBlob(new Blob([json], { type: "application/json" }),
        `${getPatternFileSlug(saved.pattern.name)}.pattern.json`);
      setBackupError(undefined);
    } catch {
      setBackupError({ sessionId: editorId, error: "Could not download the Pattern backup. Try downloading it again." });
    }
  }

  function restorePattern(pattern: NativePattern, replace?: SavedNativePattern) {
    if (!atRisk || window.confirm("Discard unsaved edits and open the restored Pattern?")) {
      lifecycle.restorePattern(pattern, replace);
    }
  }

  const status = library.readFailed ? "Saved revision unverified"
    : saveFeedback?.error === "conflict" ? "Save conflict"
    : saveError ? "Save failed — changes remain open" : writing === "save" ? "Saving…"
    : !session?.saved ? "Not saved yet" : dirty ? "Unsaved changes" : "Saved to this browser";
  const visibleMessage = message || (!restoring ? saveError : "");
  return (
    <div className="native-workspace">
      {writing && writing !== "save" && <p role="status">{writing === "upgrade" ? "Saving upgraded copy…" : "Restoring Pattern…"}</p>}
      <div inert={writing === "upgrade" || writing === "restore"}>
        <section className="import-panel native-library" aria-labelledby="native-library-heading" hidden={restoring}>
          <h2 id="native-library-heading">Pattern library</h2>
          <div className="native-tool-row">
            {library.patterns.length > 0 && (
              <>
                <label htmlFor="native-saved-pattern">Saved Pattern</label>
                <select id="native-saved-pattern" value={selected?.pattern.name ?? ""}
                  onChange={(event) => lifecycle.select(event.currentTarget.value)}>
                  <option value="" disabled>Choose a Pattern</option>
                  {library.patterns.map(({ pattern }) => <option key={pattern.name} value={pattern.name}>{pattern.name}</option>)}
                </select>
                <button type="button" className="secondary-button" disabled={!selected || !!writing} onClick={openSelected}>Open saved Pattern</button>
                <button type="button" className="secondary-button" disabled={!selected}
                  onClick={() => selected && downloadBackup(selected)}>Download saved backup</button>
              </>
            )}
            <button type="button" className="secondary-button" disabled={!!writing} ref={restoreButton} onClick={lifecycle.beginRestore}>Restore a backup</button>
            {(library.stale || library.readFailed) && (
              <button type="button" className="secondary-button" onClick={lifecycle.refreshLibrary}>
                {library.readFailed ? "Retry opening library" : "Refresh Pattern library"}
              </button>
            )}
          </div>
          {library.readFailed && !session && (
            <p className="import-error" role="alert">Could not open the Pattern library. Check browser storage and retry.</p>
          )}
          {backupError && backupError.sessionId === editorId && <p className="import-error" role="alert">{backupError.error}</p>}
        </section>
        {restoring && (
          <NativePatternRestore library={restoreLibrary} onRestore={restorePattern} onChooseFile={lifecycle.clearMessage} onCancel={() => {
            flushSync(lifecycle.cancelRestore);
            restoreButton.current?.focus();
          }} />
        )}
        {visibleMessage && <p className="import-error" role="alert">{visibleMessage}</p>}
        {creating && (
          <section className="import-panel native-creation" aria-labelledby="native-creation-heading" hidden={restoring}>
            <h2 id="native-creation-heading">{session ? "Create another Pattern" : "Create a native Pattern"}</h2>
            <p>{describeGeometry(pilotPatternGeometry.dimensions)}</p>
            {atRisk && <p>Creating another Pattern discards unsaved edits to the open Pattern.</p>}
            <form onSubmit={createPattern}>
              <label htmlFor="native-name">Pattern name</label>
              <input id="native-name" type="text" value={name} autoFocus={creatingAnother}
                aria-invalid={Boolean(nameError) || undefined} aria-describedby={nameError ? "native-name-error" : undefined}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  setNameError("");
                }} />
              {nameError && <p id="native-name-error" className="import-error" role="alert">{nameError}</p>}
              <div className="import-actions">
                <button type="submit">Create Pattern</button>
                {session && (
                  <button type="button" className="secondary-button" onClick={() => {
                    flushSync(() => lifecycle.setCreatingAnother(false));
                    startAnotherButton.current?.focus();
                  }}>Cancel</button>
                )}
              </div>
            </form>
          </section>
        )}
        {editor && (
          <div hidden={creating || restoring} onPointerDownCapture={(event) => {
            if (event.target instanceof HTMLInputElement && event.target.type === "range") {
              slider.current = { pointerId: event.pointerId, sessionId: editorId };
              lifecycle.setGesture(editorId, "slider", true);
            }
          }}>
            <NativePatternEditor key={editor.session.id} editor={editor} setCanvasActive={setCanvasActive}
              revisionCurrent={revisionCurrent} visible={visible && !creating && !restoring}
              transition={transitionEditor} commitEdit={commitEdit}
              undo={editor.session.undo ? () => updateSession(undoNativeEdit) : undefined}
              redo={editor.session.redo ? () => updateSession(redoNativeEdit) : undefined}
              actions={
                <>
                  <p role="status"><strong>{status}</strong></p>
                  {!session?.saved && <p>Save Pattern once to turn on autosave.</p>}
                  {legacyPilot && <p>This saved pilot has 71 beads in the final row. Upgrade a copy to add the terminal bead.</p>}
                  <div className="native-tool-row">
                    <button type="button" disabled={editor.session.canSaveCopy} onClick={() => lifecycle.requestSave()}>Save Pattern</button>
                    {editor.session.canSaveCopy && <button type="button" disabled={!!writing} onClick={() => lifecycle.requestSave(true)}>Save as a copy</button>}
                    {legacyPilot && <button type="button" className="secondary-button" disabled={!!writing} onClick={upgradeCurrent}>Upgrade as a copy</button>}
                    <button type="button" className="secondary-button" disabled={!!writing} ref={startAnotherButton} onClick={() => {
                      setName("");
                      setNameError("");
                      lifecycle.setCreatingAnother(true);
                    }}>Create another Pattern</button>
                  </div>
                </>
              } />
          </div>
        )}
      </div>
    </div>
  );
}

function NativePatternRestore({ library, onChooseFile, onRestore, onCancel }: {
  library: SavedNativePattern[];
  onChooseFile: () => void;
  onRestore: (pattern: NativePattern, replace?: SavedNativePattern) => void;
  onCancel: () => void;
}) {
  const [selection, setSelection] = useState<{ pattern?: NativePattern; error?: string; reading?: boolean }>({});
  const request = useRef(0);
  const pattern = selection.pattern;
  const match = pattern && findSavedNativePattern(library, pattern.name);

  async function chooseFile(file?: File) {
    const id = ++request.current;
    onChooseFile();
    setSelection(file ? { reading: true } : {});
    if (!file) return;
    try {
      const contents = await file.text();
      if (id !== request.current) return;
      setSelection({ pattern: parseNativeBackup(contents) });
    } catch (error) {
      if (id === request.current) {
        const detail = error instanceof Error && !(error instanceof DOMException) ? error.message : "The file could not be read.";
        setSelection({ error: `${detail} Choose another editable Pattern backup.` });
      }
    }
  }

  return (
    <section className="import-panel native-creation" aria-labelledby="native-restore-heading">
      <h2 id="native-restore-heading">Restore a Pattern backup</h2>
      <label htmlFor="native-backup-file">Editable Pattern backup</label>
      <input id="native-backup-file" type="file" accept=".json,application/json" autoFocus onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        void chooseFile(file);
      }} />
      {selection.reading && <p role="status">Reading backup…</p>}
      {selection.error && <p className="import-error" role="alert">{selection.error}</p>}
      {pattern && <p>Ready to restore <strong>{pattern.name}</strong>. {match && "The library already has a Pattern with this name."}</p>}
      <div className="import-actions">
        {pattern && (
          <>
            <button type="button" onClick={() => onRestore(pattern)}>{match ? "Restore as a copy" : "Restore Pattern"}</button>
            {match && (
              <button type="button" className="secondary-button" onClick={() => onRestore(pattern, match)}>Replace saved Pattern</button>
            )}
          </>
        )}
        <button type="button" className="secondary-button" onClick={() => {
          request.current++;
          onCancel();
        }}>Cancel restore</button>
      </div>
    </section>
  );
}

function describeMotifPlacement(placement: NativeMotifPlacement) {
  const overwriteCount = placement.overwrites.size;
  const details = [
    overwriteCount && `${overwriteCount} existing ${overwriteCount === 1 ? "assignment" : "assignments"} would be overwritten.`,
    placement.clipped && `${placement.clipped} bead ${placement.clipped === 1 ? "position" : "positions"} clipped.`,
  ].filter(Boolean).join(" ");
  if (placement.status === "blocked") return `Placement blocked. ${placement.reason} ${details}`.trim();
  if (placement.status === "clipped") return "The entire placement is clipped. Drag the selection to try again.";
  return details || `${placement.landed.size} bead ${placement.landed.size === 1 ? "position" : "positions"} ready to place.`;
}

function NativePatternEditor({ visible, setCanvasActive, editor, revisionCurrent, transition, commitEdit, undo, redo, actions }: {
  visible: boolean;
  setCanvasActive: (active: boolean) => void;
  editor: NativeEditorState;
  revisionCurrent: boolean;
  transition: (update: NativeEditorTransition) => void;
  commitEdit: (edit: (pattern: NativePattern) => NativePattern, group?: symbol) => void;
  undo?: () => void;
  redo?: () => void;
  actions: ReactNode;
}) {
  const { session: { pattern }, motif: { positions: selectedPositions, background, duplicating } } = editor;
  const [artworkOpen, setArtworkOpen] = useState(false);
  const [artworkHistory, setArtworkHistory] = useState(0);
  const restoreLetter = getNativeMotifRestoreLetter(editor);
  const [selectedLetter, setSelectedLetter] = useState("");
  const [swatchInput, setSwatchInput] = useState("");
  const [swatchError, setSwatchError] = useState(false);
  const [tool, setTool] = useState<"paint" | "fill" | "select" | NativeLineTool>("paint");
  const [placementMessage, setPlacementMessage] = useState("");
  const [seamOffset, setSeamOffset] = useState(0);
  const [showCenterGuide, setShowCenterGuide] = useState(true);
  const [cellSize, setCellSize] = useState("standard");
  const stroke = useRef<PaintStroke | null>(null);
  const [strokePreview, setStrokePreview] = useState<PaintPreview>();
  const motifDrag = useRef<MotifDrag | null>(null);
  const suppressMotifClick = useRef(false);
  const touchContact = useRef<{ pointerId: number; target: ReturnType<typeof getNativeSlotTarget> } | undefined>(undefined);
  const motifPreview = useRef<HTMLCanvasElement>(null);
  const { geometry, paint, swatches, indicatorBeadLetter, showFirstRowMarker } = pattern;
  const beadAppearance = useMemo(() => ({ geometry, paint, swatches, indicatorBeadLetter, showFirstRowMarker }),
    [geometry, paint, swatches, indicatorBeadLetter, showFirstRowMarker]);
  const linkedColorPositions = getLinkedColorPositions(geometry);
  const linkedColor = useMemo(() => getLinkedColor(pattern), [pattern]);
  const displayedLinkedColor = strokePreview?.linked ? strokePreview.letter : linkedColor.mixed ? "mixed" : linkedColor.letter;
  const projection = useMemo(() => projectNativeDesign(geometry, seamOffset), [geometry, seamOffset]);
  const { bands, minX, maxX } = projection;
  const [focusedId, setFocusedId] = useState(() =>
    geometry.designRows[0].slots.find(({ role }) => role !== "skipped-stitch")?.id ?? geometry.firstRowMarkerId,
  );
  const committedSlots = useMemo(() => {
    const slots = new Map<PositionId, ReactNode>();
    for (const { rowNumber, slots: rowSlots } of geometry.designRows) {
      for (const slot of rowSlots) {
        const letter = getPositionBeadLetter(beadAppearance, slot);
        slots.set(slot.id, renderNativeSlot(beadAppearance, slot, rowNumber, letter, false));
      }
    }
    return slots;
  }, [geometry, beadAppearance]);
  // The projection only changes where these elements render. Reuse their appearance
  // across offsets, replacing the elements affected by focus, selection, or a paint preview.
  const { slotElements, unassignedCount } = useMemo(() => {
    const slotElements = new Map<PositionId, ReactNode>();
    let unassignedCount = 0;
    for (const { rowNumber, slots } of geometry.designRows) {
      for (const slot of slots) {
        const committedLetter = getPositionBeadLetter(beadAppearance, slot);
        const painted = strokePreview && (strokePreview.visited.has(slot.id) ||
          (strokePreview.linked && linkedColorPositions.has(slot.id)));
        const letter = painted ? strokePreview.letter : committedLetter;
        const focused = slot.id === focusedId;
        const selected = selectedPositions.has(slot.id);
        slotElements.set(slot.id, focused || selected || letter !== committedLetter
          ? renderNativeSlot(beadAppearance, slot, rowNumber, letter, focused, selected)
          : committedSlots.get(slot.id));
        if (slot.role !== "skipped-stitch" && !letter) unassignedCount++;
      }
    }
    return { slotElements, unassignedCount };
  }, [committedSlots, focusedId, geometry, linkedColorPositions, beadAppearance, selectedPositions, strokePreview]);
  const canvas = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const letters = Object.keys(pattern.swatches);
  const activeLetter = Object.hasOwn(pattern.swatches, selectedLetter) ? selectedLetter : letters[0] ?? "";
  const nextLetter = nativeBeadLetters[letters.length];
  const lineTool = tool === "paint-row" || tool === "paint-column" ? tool : undefined;
  const linePaint = useNativeLinePaint({
    projection, tool: lineTool, linked: linkedColorPositions, letter: activeLetter, color: swatches[activeLetter],
    cellSize, visible: visible && !artworkOpen, commitEdit,
  });
  const { clear: clearLinePaint } = linePaint;

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const finishStroke = useCallback((commit: boolean) => {
    const current = stroke.current;
    if (!current) return;
    stroke.current = null;
    setCanvasActive(false);
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    // Commit once per stroke. The preview never changes the committed Pattern.
    if (commit) commitEdit((pattern) => paintNativePositions(pattern, current.visited, current.letter));
    setStrokePreview(undefined);
    if (canvas.current?.hasPointerCapture(current.pointerId)) {
      canvas.current.releasePointerCapture(current.pointerId);
    }
  }, [commitEdit, setCanvasActive]);

  const clearMotifDrag = useCallback(() => {
    const current = motifDrag.current;
    if (!current) return;
    motifDrag.current = null;
    setCanvasActive(false);
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    if (motifPreview.current) motifPreview.current.hidden = true;
    if (current.element.hasPointerCapture(current.pointerId)) current.element.releasePointerCapture(current.pointerId);
  }, [setCanvasActive]);

  const cancelGesture = useCallback(() => {
    touchContact.current = undefined;
    finishStroke(false);
    if (!motifDrag.current) return;
    suppressMotifClick.current = true;
    clearMotifDrag();
    setPlacementMessage("");
  }, [clearMotifDrag, finishStroke]);

  useEffect(() => {
    function cancelOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      clearLinePaint();
      if (stroke.current || motifDrag.current) {
        event.preventDefault();
        cancelGesture();
      }
    }
    window.addEventListener("blur", cancelGesture);
    window.addEventListener("resize", cancelGesture);
    window.addEventListener("keydown", cancelOnEscape);
    const stopObserving = canvas.current && observePaintGridWidth(canvas.current, cancelGesture);
    return () => {
      stopObserving?.();
      if (stroke.current?.frame !== undefined) cancelAnimationFrame(stroke.current.frame);
      clearMotifDrag();
      window.removeEventListener("blur", cancelGesture);
      window.removeEventListener("resize", cancelGesture);
      window.removeEventListener("keydown", cancelOnEscape);
    };
  }, [cancelGesture, clearMotifDrag, clearLinePaint]);

  const canDragSelection = tool === "select" && selectedPositions.size > 0;
  useEffect(() => {
    const element = canvas.current;
    if (!element || !canDragSelection) return;
    function keepMotifTouch(event: TouchEvent) {
      // Touch targets can be adjusted to a neighboring bead. Block panning
      // only when the original contact started a motif drag.
      if (motifDrag.current && motifDrag.current.pointerId === touchContact.current?.pointerId) {
        event.preventDefault();
      }
    }
    element.addEventListener("touchmove", keepMotifTouch, { passive: false });
    return () => element.removeEventListener("touchmove", keepMotifTouch);
  }, [canDragSelection]);

  function scheduleStrokePreview(current: PaintStroke) {
    if (current.frame !== undefined) return;
    current.frame = requestAnimationFrame(() => {
      if (stroke.current !== current) return;
      current.frame = undefined;
      const { letter, visited, linked } = current;
      // Render the preview before the browser paints this frame.
      flushSync(() => setStrokePreview({ letter, visited: new Set(visited), linked }));
    });
  }

  function visitPaintPosition(current: PaintStroke, id: PositionId) {
    if (linkedColorPositions.has(id)) {
      // One linked hit previews and commits the entire group.
      if (current.linked) return;
      current.linked = true;
    }
    current.visited.add(id);
  }

  function extendStroke(event: ReactPointerEvent<HTMLDivElement>, current: PaintStroke) {
    const previousCount = current.visited.size;
    current.last = visitPaintPointerTargets(event.currentTarget, projection, current.sampleSpacing, current.last, event.nativeEvent,
      (id) => visitPaintPosition(current, id));
    if (current.visited.size !== previousCount) scheduleStrokePreview(current);
  }

  function startStroke(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || tool !== "paint" || !activeLetter || stroke.current) return;
    const target = getNativeSlotTarget(projection, event.target);
    if (!target) return;
    const paintable = target.slot.role !== "skipped-stitch";
    event.preventDefault();
    (paintable ? target.element : event.currentTarget).focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const current: PaintStroke = {
      pointerId: event.pointerId,
      letter: activeLetter,
      last: { x: event.clientX, y: event.clientY },
      visited: new Set<PositionId>(),
      linked: false,
      sampleSpacing: target.element.getBoundingClientRect().width / 3,
    };
    stroke.current = current;
    setCanvasActive(true);
    if (paintable) {
      visitPaintPosition(current, target.slot.id);
      scheduleStrokePreview(current);
    }
  }

  function moveStroke(event: ReactPointerEvent<HTMLDivElement>) {
    const current = stroke.current;
    if (current?.pointerId !== event.pointerId) return;
    if (event.buttons & 1) extendStroke(event, current);
    else finishStroke(true);
  }

  function releaseStroke(event: ReactPointerEvent<HTMLDivElement>) {
    const current = stroke.current;
    if (current?.pointerId !== event.pointerId) return;
    extendStroke(event, current);
    finishStroke(true);
  }

  function cancelPointerStroke(event: ReactPointerEvent<HTMLDivElement>) {
    if (stroke.current?.pointerId === event.pointerId) finishStroke(false);
  }

  function resolveMotifDrag(current: MotifDrag) {
    const translation = current.view.translation(current.x, current.y);
    if (current.preview && current.translation?.columns === translation.columns &&
      current.translation.bands === translation.bands) return current.preview;
    current.translation = translation;
    current.preview = previewNativeMotifDrag(current.source, translation);
    return current.preview;
  }

  function scheduleMotifPreview() {
    const current = motifDrag.current;
    if (!current?.moved || current.frame !== undefined) return;
    current.frame = requestAnimationFrame(() => {
      if (motifDrag.current !== current) return;
      current.frame = undefined;
      const { placement } = resolveMotifDrag(current);
      if (motifPreview.current) current.view.draw(motifPreview.current, current.source.pattern, placement);
      setPlacementMessage(describeMotifPlacement(placement));
    });
  }

  function startCanvasGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (lineTool) {
      if (event.pointerType === "touch") linePaint.startTouch(event);
      else if (event.button === 0) linePaint.hover(event);
      return;
    }
    if (motifDrag.current || !event.isPrimary) return;
    suppressMotifClick.current = false;
    touchContact.current = event.pointerType === "touch" ? {
      pointerId: event.pointerId,
      target: nativeSlotAt(event.currentTarget, projection, event.clientX, event.clientY),
    } : undefined;
    if (tool !== "select") {
      startStroke(event);
      return;
    }
    if (event.button !== 0 || event.shiftKey) return;
    const target = touchContact.current ? touchContact.current.target : getNativeSlotTarget(projection, event.target);
    if (!target) return;
    const source = beginNativeMotifDrag(editor, target.slot.id);
    if (!source) return;
    const { clientX, clientY, pointerId } = event;
    const view = measureMotifDrag(event.currentTarget, target.element, projection, target.slot.id, clientX, clientY);
    if (!view) return;
    target.element.focus({ preventScroll: true });
    target.element.setPointerCapture(pointerId);
    setPlacementMessage("");
    setCanvasActive(true);
    motifDrag.current = {
      pointerId, element: target.element, source,
      view, startX: clientX, startY: clientY, x: clientX, y: clientY, moved: false,
    };
  }

  function sampleMotifDrag(current: MotifDrag, event: ReactPointerEvent<HTMLDivElement>) {
    current.x = event.clientX;
    current.y = event.clientY;
    if (Math.hypot(current.x - current.startX, current.y - current.startY) >= 4) {
      current.moved = true;
      suppressMotifClick.current = true;
    }
  }

  function moveCanvasGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (lineTool) {
      if (event.pointerType === "touch") linePaint.moveTouch(event);
      else linePaint.hover(event);
      return;
    }
    const current = motifDrag.current;
    if (current?.pointerId !== event.pointerId) {
      moveStroke(event);
      return;
    }
    if ((event.buttons & 1) === 0) {
      cancelGesture();
      return;
    }
    sampleMotifDrag(current, event);
    scheduleMotifPreview();
  }

  function releaseCanvasGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (lineTool) {
      if (event.pointerType === "touch") linePaint.endTouch(event);
      return;
    }
    const current = motifDrag.current;
    if (current?.pointerId !== event.pointerId) {
      releaseStroke(event);
      return;
    }
    sampleMotifDrag(current, event);
    clearMotifDrag();
    if (!current.moved) return;
    if (!isCurrentNativeMotifDrag(editor, current.source)) {
      setPlacementMessage("");
      return;
    }
    // Reuse the preview result when release snaps to the same translation.
    const preview = resolveMotifDrag(current);
    if (preview.placement.status !== "valid") {
      setPlacementMessage(describeMotifPlacement(preview.placement));
      return;
    }
    transition((current) => landNativeMotif(current, preview));
    setPlacementMessage("");
  }

  function cancelCanvasPointer(event: ReactPointerEvent<HTMLDivElement>) {
    linePaint.cancelTouch(event.pointerId);
    if (event.type === "pointercancel" && touchContact.current?.pointerId === event.pointerId) touchContact.current = undefined;
    if (motifDrag.current?.pointerId === event.pointerId) cancelGesture();
    cancelPointerStroke(event);
  }

  function saveSwatch(letter: string) {
    cancelGesture();
    if (getSwatch(swatchInput).status !== "assigned") {
      setSwatchError(true);
      return;
    }
    commitEdit((current) => setNativeSwatch(current, letter, swatchInput));
    setSelectedLetter(letter);
    setSwatchInput("");
    setSwatchError(false);
  }

  function changeBackground(letter: string, designated: boolean) {
    cancelGesture();
    transition((current) => changeNativeMotifBackground(current, letter, designated));
    setPlacementMessage("");
  }

  function activateSlot(event: MouseEvent<HTMLDivElement>) {
    const { nativeEvent } = event;
    const touch = nativeEvent instanceof PointerEvent && nativeEvent.pointerType === "touch";
    if (lineTool) {
      if (touch) return;
      const id = getNativeSlotTarget(projection, event.target)?.slot.id;
      // Space activates on release, after the pointer may have moved to another line.
      if (event.detail === 0) linePaint.focus(id);
      linePaint.activate(id);
      return;
    }
    if (touch && touchContact.current?.pointerId !== nativeEvent.pointerId) return;
    const target = touch ? touchContact.current?.target : getNativeSlotTarget(projection, event.target);
    if (touch) touchContact.current = undefined;
    if (touch && target && target.slot.role !== "skipped-stitch") {
      target.element.focus({ preventScroll: true });
    }
    if (tool === "select") {
      if (event.detail !== 0 && suppressMotifClick.current) {
        suppressMotifClick.current = false;
        return;
      }
      const select = prepareNativeMotifSelection(editor, target?.slot.id, event.shiftKey);
      if (!select) return;
      cancelGesture();
      setPlacementMessage("");
      transition(select);
      return;
    }
    if (!activeLetter || !target || target.slot.role === "skipped-stitch") return;
    // Mouse painting is owned by the stroke. Keyboard and touch still activate the button.
    if (tool !== "paint" || event.detail === 0 ||
      ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType !== "mouse")) {
      finishStroke(false);
      const edit = tool === "paint" ? paintNativePosition : fillConnectedArea;
      commitEdit((current) => edit(current, target.slot.id, activeLetter));
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const { key, target } = event;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.positionId) return;
    const id = target.dataset.positionId as PositionId;
    if (lineTool && (key === "Enter" || key === " ")) linePaint.focus(id);
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") return;
    event.preventDefault();
    const nextId = projection.getDisplayNeighbor(id, key);
    if (nextId) canvas.current?.querySelector<HTMLButtonElement>(`button[data-position-id="${nextId}"]`)?.focus();
    if (lineTool) linePaint.focus(nextId ?? id);
  }

  return (
    <section className="import-panel native-editor" aria-labelledby="native-pattern-heading">
      <header className="native-header">
        <div>
          <h2 id="native-pattern-heading" tabIndex={-1} ref={heading}>{pattern.name}</h2>
          <p>{describeGeometry(geometry.dimensions)}</p>
        </div>
        <div>{actions}</div>
      </header>

      <div className="native-tools native-navigation">
        <div className="native-tool-row">
          <div className="native-tool-row" role="group" aria-label="Pattern view">
            <button type="button" className="secondary-button" aria-pressed={!artworkOpen}
              onClick={() => setArtworkOpen(false)}>Designer</button>
            <button type="button" className="secondary-button" aria-pressed={artworkOpen} onClick={() => {
              cancelGesture();
              setPlacementMessage("");
              setArtworkOpen(true);
            }}>Artwork</button>
          </div>
          <NativeHelp />
          <div className="native-tool-row" role="group" aria-label="Edit history">
            <button type="button" className="secondary-button" disabled={!undo} onClick={() => {
              cancelGesture();
              setPlacementMessage("");
              setArtworkHistory(version => version + 1);
              linePaint.clear();
              undo?.();
            }}>Undo</button>
            <button type="button" className="secondary-button" disabled={!redo} onClick={() => {
              cancelGesture();
              setPlacementMessage("");
              setArtworkHistory(version => version + 1);
              linePaint.clear();
              redo?.();
            }}>Redo</button>
          </div>
        </div>
      </div>
      {artworkOpen && <NativeArtworkView session={editor.session} historyVersion={artworkHistory} commitEdit={commitEdit} revisionCurrent={revisionCurrent}
        locate={(id) => {
          flushSync(() => {
            setTool("paint");
            setArtworkOpen(false);
          });
          const bead = canvas.current?.querySelector<HTMLButtonElement>(`button[data-position-id="${id}"]`);
          bead?.focus({ preventScroll: true });
          bead?.scrollIntoView({ block: "center", inline: "center" });
        }} />}
      <div hidden={artworkOpen}>
      <div className="native-tools">
        <form className="native-swatch-form" onSubmit={(event) => {
          event.preventDefault();
          if (nextLetter) saveSwatch(nextLetter);
        }}>
          <label htmlFor="native-swatch">Swatch hex color</label>
          <input id="native-swatch" type="text" placeholder="#RRGGBB" value={swatchInput} spellCheck={false}
            autoComplete="off" aria-invalid={swatchError || undefined}
            aria-describedby={swatchError ? "native-swatch-error" : undefined}
            onChange={(event) => {
              setSwatchInput(event.currentTarget.value);
              setSwatchError(false);
            }} />
          <button type="submit" disabled={!nextLetter}>Add Swatch</button>
          <button type="button" className="secondary-button" disabled={!activeLetter}
            onClick={() => saveSwatch(activeLetter)}>Update Swatch</button>
          {swatchError && <p id="native-swatch-error" className="import-error" role="alert">Use #RGB or #RRGGBB.</p>}
        </form>

        <div className="native-tool-row">
          <label>
            Paint Swatch
            <span className="swatch-sample" aria-hidden="true"
              style={{ backgroundColor: pattern.swatches[activeLetter] ?? previewPlaceholderFill }} />
            <select value={activeLetter} disabled={!letters.length}
              onChange={(event) => setSelectedLetter(event.currentTarget.value)}>
              <option value="" disabled>Add a Swatch</option>
              {letters.map((letter) => <option key={letter} value={letter}>Bead Letter {letter}</option>)}
            </select>
          </label>
          <label>
            Indicator Bead Swatch
            <span className="swatch-sample" aria-hidden="true"
              style={{ backgroundColor: pattern.swatches[displayedLinkedColor ?? ""] ?? previewPlaceholderFill }} />
            <select value={displayedLinkedColor ?? ""} disabled={!letters.length}
              onChange={(event) => {
                const letter = event.currentTarget.value;
                cancelGesture();
                commitEdit((current) => setLinkedColorSwatch(current, letter));
              }}>
              <option value="" disabled>Unassigned</option>
              {linkedColor.mixed && <option value="mixed" disabled>Mixed colors</option>}
              {letters.map((letter) => <option key={letter} value={letter}>Bead Letter {letter}</option>)}
            </select>
          </label>
        </div>

        <div className="native-tool-row">
          <div className="native-tool-row" role="group" aria-label="Canvas tools">
            <button type="button" className="secondary-button" aria-pressed={tool === "paint"}
              onClick={() => { cancelGesture(); setTool("paint"); }}>Paint bead</button>
            <button type="button" className="secondary-button" aria-pressed={tool === "paint-row"}
              onClick={() => { cancelGesture(); setTool("paint-row"); }}>Paint Row</button>
            <button type="button" className="secondary-button" aria-pressed={tool === "paint-column"}
              onClick={() => { cancelGesture(); setTool("paint-column"); }}>Paint Column</button>
            <button type="button" className="secondary-button" aria-pressed={tool === "fill"}
              onClick={() => { cancelGesture(); setTool("fill"); }}>Fill connected area</button>
            <button type="button" className="secondary-button" disabled={!activeLetter}
              onClick={() => {
                cancelGesture();
                commitEdit((current) => fillNativePattern(current, activeLetter));
              }}>Fill all</button>
            <button type="button" className="secondary-button" aria-pressed={tool === "select"} onClick={() => {
              cancelGesture();
              setTool("select");
            }}>Select motif</button>
          </div>
        </div>
        {tool === "select" && letters.length > 0 && (
          <fieldset className="native-tool-row native-background-letters">
            <legend>Background Bead Letters</legend>
            {letters.map((letter) => (
              <label key={letter}>
                <input type="checkbox" checked={background.has(letter)}
                  onChange={(event) => changeBackground(letter, event.currentTarget.checked)} />
                <span className="swatch-sample" aria-hidden="true" style={{ backgroundColor: pattern.swatches[letter] }} />
                Bead Letter {letter}
              </label>
            ))}
          </fieldset>
        )}
        {tool === "select" && (
          <>
            <div className="native-tool-row">
              <label>
                Restore with
                <select value={restoreLetter} onChange={(event) => {
                  cancelGesture();
                  const restoreWith = event.currentTarget.value;
                  transition((current) => changeNativeMotifRestore(current, restoreWith));
                }}>
                  <option value="">Unassigned</option>
                  {letters.filter((letter) => background.has(letter)).map((letter) =>
                    <option key={letter} value={letter}>Bead Letter {letter}</option>)}
                </select>
              </label>
              <button type="button" className="secondary-button" disabled={!canDuplicateNativeMotif(editor)}
                aria-pressed={duplicating} onClick={() => {
                  cancelGesture();
                  transition(toggleNativeMotifDuplicate);
                  setPlacementMessage("");
                }}>Duplicate</button>
            </div>
            <p id="native-motif-help">
              {duplicating ? "Drag the selection to place a copy." :
                "Click to select a motif. Shift-click to add or remove a motif. Drag the selection to move it."}
              {" Press Escape to cancel a drag."}
            </p>
          </>
        )}
        <p id="native-paint-help" hidden={tool === "select" || !!lineTool}>
          Click or drag to paint. Press Escape to cancel a stroke.
          Indicator Beads and the beads in the final Design Row share one Swatch.
          Paint or fill any member to apply the selected Swatch to the group. Fill all colors every bead.
          {linkedColor.mixed && " This Pattern has saved mixed colors. Choose an Indicator Bead Swatch or paint a linked bead to unify them, then save to keep the change."}
        </p>

        {lineTool && <p id="native-line-paint-help">
          Preview by hovering or focusing a bead. Click or press Enter or Space to paint.
          On touch, tap to preview and tap the same line again to paint.
        </p>}
        <div className="native-tool-row native-view-controls">
          <label>
            Seam Offset
            <input type="range" min="0" max={geometry.dimensions.stitchesAround - 1} value={seamOffset}
              onChange={(event) => {
                cancelGesture();
                setPlacementMessage("");
                setSeamOffset(event.currentTarget.valueAsNumber);
              }} />
          </label>
          <span aria-hidden="true">{seamOffset}</span>
          <label>
            <input type="checkbox" checked={showCenterGuide} onChange={(event) => setShowCenterGuide(event.currentTarget.checked)} />
            Center guide
          </label>
          <label>
            <input type="checkbox" checked={pattern.showFirstRowMarker} onChange={(event) => {
              const showFirstRowMarker = event.currentTarget.checked;
              cancelGesture();
              commitEdit((current) => ({ ...current, showFirstRowMarker }));
            }} />
            Show First-Row Marker
          </label>
          <label>
            Cell size
            <select value={cellSize} onChange={(event) => {
              cancelGesture();
              setPlacementMessage("");
              setCellSize(event.currentTarget.value);
            }}>
              <option value="small">Small</option>
              <option value="standard">Standard</option>
              <option value="large">Large</option>
              <option value="extra-large">Extra large</option>
            </select>
          </label>
        </div>
      </div>

      <p className="native-canvas-status" role="status">{unassignedCount.toLocaleString()} unassigned bead positions</p>
      {tool === "select" && (
        <>
          <p className="native-canvas-status" role="status">
            {selectedPositions.size.toLocaleString()} selected bead {selectedPositions.size === 1 ? "position" : "positions"}
          </p>
          <p className="native-placement-status" role="status">{placementMessage}</p>
        </>
      )}
      {lineTool && <p className="native-canvas-status native-line-status" role="status">
        {!activeLetter ? "Add a Swatch to paint a line." : linePaint.preview &&
          (linePaint.preview.length === 0 ? "No eligible beads in this line" :
            `${linePaint.preview.length.toLocaleString()} eligible ${linePaint.preview.length === 1 ? "bead" : "beads"}`)}
      </p>}
      <div className="native-canvas-scroll" role="region" aria-label="Design canvas"
        aria-describedby={tool === "select" ? "native-motif-help" : lineTool ? "native-line-paint-help" : "native-paint-help"}
        onScroll={() => {
          if (lineTool && canvas.current) linePaint.retargetHover(canvas.current);
          else scheduleMotifPreview();
        }}>
        <div className="native-canvas" ref={canvas} tabIndex={-1} data-cell-size={cellSize} data-tool={tool}
          style={{ "--slots-across": maxX - minX + 1, "--band-pitch": nativeBandPitch } as CSSProperties}
          onPointerDown={startCanvasGesture} onPointerMove={moveCanvasGesture} onPointerUp={releaseCanvasGesture}
          onPointerCancel={cancelCanvasPointer} onLostPointerCapture={cancelCanvasPointer}
          onPointerLeave={lineTool ? linePaint.leaveHover : undefined}
          onKeyDown={moveFocus} onClick={activateSlot}
          onFocus={(event) => {
            if (event.target instanceof HTMLButtonElement && event.target.dataset.positionId) {
              const id = event.target.dataset.positionId as PositionId;
              setFocusedId(id);
              if (lineTool) linePaint.focus(event.target.matches(":focus-visible") ? id : undefined);
            } else if (lineTool) {
              linePaint.focus();
            }
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              if (lineTool) linePaint.focus();
              cancelGesture();
            }
          }}>
          {showCenterGuide && <span className="native-center-guide" aria-hidden="true" />}
          {bands.map((band) => (
            <NativeDisplayBand key={band.index} band={band} minX={minX}
              terminalId={geometry.terminalPlacement?.id} slotElements={slotElements} />
          ))}
          {!!linePaint.preview?.length && <div className="native-line-preview" aria-hidden="true">
            {linePaint.preview.map(({ id, x, bandIndex }) => (
              <svg key={id} data-line-preview={id} className="native-line-outline"
                style={{ "--line-x": x - minX, "--line-band": bandIndex } as CSSProperties}
                viewBox={faceViewBox}>{lineOutlineHalo}{lineOutlineRing}</svg>
            ))}
          </div>}
          <canvas ref={motifPreview} className="native-motif-preview" aria-hidden="true" hidden />
        </div>
      </div>
      </div>
    </section>
  );
}

type DisplayBandProps = {
  band: ReturnType<typeof projectNativeDesign>["bands"][number];
  minX: number;
  terminalId?: PositionId;
  slotElements: ReadonlyMap<PositionId, ReactNode>;
};

const NativeDisplayBand = memo(function NativeDisplayBand({
  band: { runs }, minX, terminalId, slotElements,
}: DisplayBandProps) {
  const designRows = [...new Set(runs.map(({ designRow }) => designRow))];
  return (
    <div className="native-design-band">
      <span aria-hidden="true" className="native-row-number" title={`Design ${designRows.length === 1 ? "Row" : "Rows"} ${designRows.join(", ")}`}>
        {designRows.join(" / ")}
      </span>
      {/* A run can gain or lose its leading bead without changing its identity. */}
      {runs.map(({ designRow, slots }) => (
        <div key={slots[0].id === terminalId ? terminalId : designRow}
          className="native-design-slots" style={{ "--run-offset": slots[0].x - minX } as CSSProperties}>
          {slots.map(({ id }) => slotElements.get(id))}
        </div>
      ))}
    </div>
  );
}, (before, after) =>
  before.band === after.band && before.minX === after.minX && before.terminalId === after.terminalId &&
  (before.slotElements === after.slotElements ||
    before.band.slots.every(({ id }) => before.slotElements.get(id) === after.slotElements.get(id))),
);

const { beadWidth, beadHeight } = defaultBeadFace;
const { columnPitch, rowPitch, rotation, radius } = visualPreviewLayout;
const faceViewBox = `${-columnPitch / 2} ${-rowPitch / 2} ${columnPitch} ${rowPitch}`;

function faceRect(inset = 0, className?: string) {
  return <rect className={className} x={inset - beadWidth / 2} y={inset - beadHeight / 2}
    width={beadWidth - 2 * inset} height={beadHeight - 2 * inset}
    rx={radius} transform={`rotate(${rotation})`} />;
}

const face = faceRect();
const lineOutlineHalo = faceRect(1.5, "native-line-halo");
const lineOutlineRing = faceRect(1.5, "native-line-ring");

function renderFace(decoration?: ReactNode) {
  return (
    <svg aria-hidden="true" viewBox={faceViewBox}>
      {face}
      {decoration}
    </svg>
  );
}

const skippedFace = renderFace();
// Reuse the same SVG through paint and selection changes, including whole-pattern fills.
const beadFace = renderFace(
  faceRect(1.5, "native-selection"),
);

function renderNativeSlot(
  pattern: Pick<NativePattern, "geometry" | "swatches" | "showFirstRowMarker">,
  slot: DesignSlot, designRow: number, letter: string | undefined, focused: boolean, selected = false,
) {
  const { id, role, slotNumber } = slot;
  const location = `Design Row ${designRow}, Slot ${slotNumber}`;
  if (role === "skipped-stitch") {
    const label = `${location}, Skipped Stitch`;
    return <span className="native-slot native-skipped" key={id} data-position-id={id}
      role="img" aria-label={label} title={label}>{skippedFace}</span>;
  }
  const description = letter ? `Bead Letter ${letter}` : "Unassigned";
  const indicator = role === "indicator-bead";
  const marker = pattern.showFirstRowMarker && id === pattern.geometry.firstRowMarkerId;
  const label = `${location}${indicator ? ", Indicator Bead" : ""}${marker ? ", First-Row Marker" : ""}`;
  return (
    <button type="button" key={id} data-position-id={id}
      className={`native-slot native-bead${letter ? "" : " native-unassigned"}${indicator ? " native-indicator" : ""}${marker ? " native-marker" : ""}`}
      style={{ "--bead-fill": pattern.swatches[letter ?? ""] ?? previewPlaceholderFill } as CSSProperties}
      tabIndex={focused ? 0 : -1} aria-pressed={selected || undefined} aria-label={label} aria-description={description}
      title={`${label} · ${description}`}>
      {beadFace}
    </button>
  );
}
