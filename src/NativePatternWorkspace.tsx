import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  findNativeMotif,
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
  beginNativeSave,
  commitNativeEdit,
  completeNativeSave,
  createNativeEditingSession,
  isNativeSessionDirty,
  redoNativeEdit,
  undoNativeEdit,
  type NativeEditingSession,
} from "./lib/native-editing-session";
import {
  findSavedNativePattern,
  listenForNativeLibraryChanges,
  NativePatternConflict,
  parseNativeBackup,
  readNativeLibrary,
  saveNativePattern,
  serializeNativeBackup,
  type SavedNativePattern,
} from "./lib/native-pattern-library";
import { getNativeSlotTarget, measurePaintGrid, observePaintGridWidth, visitPaintPointerTargets, type PaintGrid } from "./lib/native-canvas-hit-test";
import { applyNativeMotifPlacement, validateNativeMotifPlacement, type NativeMotifPlacement } from "./lib/native-motif-placement";
import { measureMotifDrag } from "./lib/native-motif-preview";
import { nativeBandPitch, projectNativeDesign, type NativeMotifTranslation } from "./lib/native-spatial-map";
import { isLegacyPilotGeometry, pilotPatternGeometry } from "./lib/pilot-pattern-geometry";
import { getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "./types/pattern";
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
  grid: PaintGrid;
  frame?: number;
};

type PaintPreview = Pick<PaintStroke, "letter" | "linked"> & { visited: ReadonlySet<PositionId> };

type MotifDrag = {
  pointerId: number;
  element: HTMLElement;
  source: NativePattern;
  positions: ReadonlySet<PositionId>;
  mode: "move" | "duplicate";
  restoreWith?: string;
  view: NonNullable<ReturnType<typeof measureMotifDrag>>;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  frame?: number;
  translation?: NativeMotifTranslation;
  placement?: NativeMotifPlacement;
};

type LibraryState = { patterns: SavedNativePattern[]; readFailed: boolean; stale?: boolean };
type MotifSelection = ReadonlySet<PositionId>;
type NativeEditorState = { session?: NativeEditingSession; selection?: MotifSelection };

function loadLibrary(): LibraryState {
  try {
    return { patterns: readNativeLibrary(), readFailed: false };
  } catch {
    return { patterns: [], readFailed: true };
  }
}

export default function NativePatternWorkspace() {
  const [{ session, selection }, setEditor] = useState<NativeEditorState>({});
  const [library, setLibrary] = useState(loadLibrary);
  const [selectedName, setSelectedName] = useState("");
  const [message, setMessage] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [creatingAnother, setCreatingAnother] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [writing, setWriting] = useState<"save" | "restore" | "upgrade">();
  const sessionId = useRef(0);
  const startAnotherButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const creating = !session || creatingAnother;
  const dirty = Boolean(session && isNativeSessionDirty(session));
  const editorId = session?.id;
  const saveFeedback = session?.saveFeedback;
  const saveError = saveFeedback?.error === "conflict"
    ? "A saved Pattern with this name changed or already exists. Save your edits as a copy."
    : saveFeedback?.error === "write"
      ? `Could not save the Pattern. Your edits are still open. Check browser storage, then try ${saveFeedback.copy ? "Save as a copy" : "Save Pattern"} again.`
      : "";
  const selected = findSavedNativePattern(library.patterns, selectedName);
  const savedGeometry = session?.saved?.pattern.geometry;
  const legacyPilot = useMemo(() => savedGeometry && isLegacyPilotGeometry(savedGeometry), [savedGeometry]);

  useEffect(() => listenForNativeLibraryChanges(() => {
    setLibrary((current) => current.stale ? current : { ...current, stale: true });
  }), []);

  const setSession = useCallback((update: SetStateAction<NativeEditingSession | undefined>) => {
    setEditor((current) => {
      const next = typeof update === "function" ? update(current.session) : update;
      if (next === current.session) return current;
      // Visual edits and saves keep selection. Replacement, paint and history
      // navigation that changes assignments invalidate it.
      const preserveSelection = next?.id === current.session?.id &&
        next?.beadAssignmentRevision === current.session?.beadAssignmentRevision;
      return { session: next, selection: preserveSelection ? current.selection : undefined };
    });
  }, []);

  const setSelection = useCallback((update: SetStateAction<MotifSelection | undefined>) => {
    setEditor((current) => {
      if (current.session?.id !== editorId) return current;
      const next = typeof update === "function" ? update(current.selection) : update;
      return current.selection === next ? current : { ...current, selection: next };
    });
  }, [editorId]);

  const commitEdit = useCallback((edit: (pattern: NativePattern) => NativePattern) => {
    setSession((current) => current && current.id === editorId ? commitNativeEdit(current, edit) : current);
  }, [editorId, setSession]);

  const commitPlacement = useCallback((placement: NativeMotifPlacement, source: MotifSelection) => {
    setEditor((current) => {
      const { session, selection } = current;
      if (!session || session.id !== editorId || selection !== source) return current;
      const placed = applyNativeMotifPlacement(session.pattern, placement);
      if (!placed) return current;
      return {
        session: commitNativeEdit(session, () => placed),
        selection: new Set(placement.landed.keys()),
      };
    });
  }, [editorId]);

  function startSession(pattern: NativePattern, saved?: SavedNativePattern) {
    setSession(createNativeEditingSession(++sessionId.current, pattern, saved));
    setCreatingAnother(false);
    setMessage("");
    setDownloadError("");
    setName("");
    setNameError("");
  }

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
    startSession(createPilotPattern(trimmed));
  }

  async function saveCurrent(copy = false) {
    if (!session || writing) return;
    const [saving, request] = beginNativeSave(session, copy);
    setSession(saving);
    setMessage("");
    setWriting("save");
    try {
      const { patterns, saved } = await saveNativePattern(request.pattern, request.copy ? { copy: true } : { replace: request.replace });
      if (sessionId.current !== session.id) return;
      setLibrary({ patterns, readFailed: false });
      setSelectedName(saved.pattern.name);
      setSession((current) => current && completeNativeSave(current, request, { saved }));
    } catch (error) {
      if (sessionId.current !== session.id) return;
      const reason = error instanceof NativePatternConflict ? "conflict" : "write";
      if (reason === "conflict") setLibrary(loadLibrary());
      setSession((current) => current && completeNativeSave(current, request, { error: reason }));
    } finally {
      setWriting(undefined);
    }
  }

  async function upgradeCurrent() {
    if (writing || !session?.saved || !legacyPilot) return;
    if (!window.confirm("Save an upgraded copy with an unassigned terminal bead? The original saved Pattern and its backup will remain available.")) return;
    setMessage("");
    setWriting("upgrade");
    try {
      const { patterns, saved } = await saveNativePattern(session.pattern, { copy: true, upgradeFrom: session.saved });
      if (sessionId.current !== session.id) return;
      setLibrary({ patterns, readFailed: false });
      setSelectedName(saved.pattern.name);
      startSession(saved.pattern, saved);
    } catch (error) {
      if (sessionId.current !== session.id) return;
      if (error instanceof NativePatternConflict) {
        setLibrary(loadLibrary());
        setMessage(error.message);
      } else {
        setMessage("Could not save the upgraded copy. Your edits are still open. Check browser storage, then try Upgrade as a copy again.");
      }
    } finally {
      setWriting(undefined);
    }
  }

  function openSelected() {
    if (!selected || (dirty && !window.confirm("Discard unsaved edits and open the saved Pattern?"))) return;
    const latest = loadLibrary();
    setLibrary(latest);
    if (latest.readFailed) return;
    const saved = findSavedNativePattern(latest.patterns, selected.pattern.name);
    if (saved) startSession(saved.pattern, saved);
    else setMessage("This Pattern is no longer in the library. Choose another saved Pattern.");
  }

  function downloadBackup(selected: SavedNativePattern) {
    try {
      const latest = loadLibrary();
      if (!latest.readFailed) setLibrary(latest);
      const saved = latest.readFailed ? selected : findSavedNativePattern(latest.patterns, selected.pattern.name);
      if (!saved) {
        setDownloadError("This Pattern is no longer in the library. Choose another saved Pattern.");
        return;
      }
      const json = serializeNativeBackup(saved);
      downloadBlob(new Blob([json], { type: "application/json" }),
        `${getPatternFileSlug(saved.pattern.name)}.pattern.json`);
      setDownloadError("");
    } catch {
      setDownloadError("Could not download the Pattern backup. Try downloading it again.");
    }
  }

  async function restorePattern(pattern: NativePattern, replace?: SavedNativePattern) {
    if (writing || (dirty && !window.confirm("Discard unsaved edits and open the restored Pattern?"))) return;
    const initiatingSession = sessionId.current;
    setWriting("restore");
    try {
      const { patterns, saved } = await saveNativePattern(pattern, replace ? { replace } : { copy: true });
      if (sessionId.current !== initiatingSession) return;
      setLibrary({ patterns, readFailed: false });
      setSelectedName(saved.pattern.name);
      setRestoring(false);
      startSession(saved.pattern, saved);
    } catch (error) {
      if (sessionId.current !== initiatingSession) return;
      if (error instanceof NativePatternConflict) {
        setLibrary(loadLibrary());
        setMessage("The saved Pattern changed. Review the current restore options and try again.");
      } else {
        setMessage("Could not restore the Pattern. Check that browser storage is available, then try restoring again.");
      }
    } finally {
      setWriting(undefined);
    }
  }

  const visibleMessage = message || (!restoring && !writing ? saveError : "");
  return (
    <div className="native-workspace">
      {writing && <p role="status">{writing === "upgrade" ? "Saving upgraded copy…" : writing === "restore" ? "Restoring Pattern…" : "Saving Pattern…"}</p>}
      <div inert={Boolean(writing)}>
        <section className="import-panel native-library" aria-labelledby="native-library-heading" hidden={restoring}>
          <h2 id="native-library-heading">Pattern library</h2>
          <div className="native-tool-row">
            {library.patterns.length > 0 && (
              <>
                <label htmlFor="native-saved-pattern">Saved Pattern</label>
                <select id="native-saved-pattern" value={selected?.pattern.name ?? ""}
                  onChange={(event) => setSelectedName(event.currentTarget.value)}>
                  <option value="" disabled>Choose a Pattern</option>
                  {library.patterns.map(({ pattern }) => <option key={pattern.name} value={pattern.name}>{pattern.name}</option>)}
                </select>
                <button type="button" className="secondary-button" disabled={!selected} onClick={openSelected}>Open saved Pattern</button>
                <button type="button" className="secondary-button" disabled={!selected}
                  onClick={() => selected && downloadBackup(selected)}>Download saved backup</button>
              </>
            )}
            <button type="button" className="secondary-button" ref={restoreButton} onClick={() => {
              setLibrary(loadLibrary());
              setMessage("");
              setRestoring(true);
            }}>Restore a backup</button>
            {(library.stale || library.readFailed) && (
              <button type="button" className="secondary-button" onClick={() => setLibrary(loadLibrary())}>
                {library.readFailed ? "Retry opening library" : "Refresh Pattern library"}
              </button>
            )}
          </div>
          {library.readFailed && (
            <p className="import-error" role="alert">Could not open the Pattern library. Check browser storage and retry.</p>
          )}
          {downloadError && <p className="import-error" role="alert">{downloadError}</p>}
        </section>
        {restoring && (
          <NativePatternRestore library={library.patterns} onRestore={restorePattern} onChooseFile={() => setMessage("")} onCancel={() => {
            flushSync(() => {
              setMessage("");
              setRestoring(false);
            });
            restoreButton.current?.focus();
          }} />
        )}
        {visibleMessage && <p className="import-error" role="alert">{visibleMessage}</p>}
        {creating && (
          <section className="import-panel native-creation" aria-labelledby="native-creation-heading" hidden={restoring}>
            <h2 id="native-creation-heading">{session ? "Create another Pattern" : "Create a native Pattern"}</h2>
            <p>{describeGeometry(pilotPatternGeometry.dimensions)}</p>
            {dirty && <p>Creating another Pattern discards unsaved edits to the open Pattern.</p>}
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
                    flushSync(() => setCreatingAnother(false));
                    startAnotherButton.current?.focus();
                  }}>Cancel</button>
                )}
              </div>
            </form>
          </section>
        )}
        {session && (
          <div hidden={creating || restoring}>
            <NativePatternEditor key={session.id} pattern={session.pattern} commitEdit={commitEdit}
              selectedPositions={selection ?? emptySelection} setSelection={setSelection} commitPlacement={commitPlacement}
              undo={session.undo ? () => setSession((current) => current && undoNativeEdit(current)) : undefined}
              redo={session.redo ? () => setSession((current) => current && redoNativeEdit(current)) : undefined}
              actions={
                <>
                  <p role="status">{dirty ? "Unsaved edits" : "Saved to this browser"}</p>
                  {legacyPilot && <p>This saved pilot has 71 beads in the final row. Upgrade a copy to add the terminal bead.</p>}
                  <div className="native-tool-row">
                    <button type="button" disabled={!dirty} onClick={() => saveCurrent()}>Save Pattern</button>
                    {session.canSaveCopy && <button type="button" onClick={() => saveCurrent(true)}>Save as a copy</button>}
                    {legacyPilot && <button type="button" className="secondary-button" onClick={upgradeCurrent}>Upgrade as a copy</button>}
                    <button type="button" className="secondary-button" ref={startAnotherButton} onClick={() => {
                      setName("");
                      setNameError("");
                      setCreatingAnother(true);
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

const emptySelection: ReadonlySet<PositionId> = new Set();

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

function NativePatternEditor({ pattern, selectedPositions, setSelection, commitEdit, commitPlacement, undo, redo, actions }: {
  pattern: NativePattern;
  selectedPositions: MotifSelection;
  setSelection: (update: SetStateAction<MotifSelection | undefined>) => void;
  commitEdit: (edit: (pattern: NativePattern) => NativePattern) => void;
  commitPlacement: (placement: NativeMotifPlacement, source: MotifSelection) => void;
  undo?: () => void;
  redo?: () => void;
  actions: ReactNode;
}) {
  const [selectedLetter, setSelectedLetter] = useState("");
  const [swatchInput, setSwatchInput] = useState("");
  const [swatchError, setSwatchError] = useState(false);
  const [tool, setTool] = useState<"paint" | "fill" | "select">("paint");
  const [background, setBackground] = useState<ReadonlySet<string>>(() => new Set());
  const [duplicateSource, setDuplicateSource] = useState<ReadonlySet<PositionId>>();
  const duplicating = duplicateSource === selectedPositions;
  const [restoreWith, setRestoreWith] = useState("");
  const restoreLetter = background.has(restoreWith) && Object.hasOwn(pattern.swatches, restoreWith) ? restoreWith : "";
  const [placementMessage, setPlacementMessage] = useState("");
  const [seamOffset, setSeamOffset] = useState(0);
  const [showCenterGuide, setShowCenterGuide] = useState(true);
  const [cellSize, setCellSize] = useState("standard");
  const stroke = useRef<PaintStroke | null>(null);
  const [strokePreview, setStrokePreview] = useState<PaintPreview>();
  const motifDrag = useRef<MotifDrag | null>(null);
  const suppressMotifClick = useRef(false);
  const motifPreview = useRef<HTMLCanvasElement>(null);
  const { geometry } = pattern;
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
        const letter = getPositionBeadLetter(pattern, slot);
        slots.set(slot.id, renderNativeSlot(pattern, slot, rowNumber, letter, false));
      }
    }
    return slots;
  }, [geometry, pattern]);
  // The projection only changes where these elements render. Reuse their appearance
  // across offsets, replacing the elements affected by focus, selection, or a paint preview.
  const { slotElements, unassignedCount } = useMemo(() => {
    const slotElements = new Map<PositionId, ReactNode>();
    let unassignedCount = 0;
    for (const { rowNumber, slots } of geometry.designRows) {
      for (const slot of slots) {
        const committedLetter = getPositionBeadLetter(pattern, slot);
        const painted = strokePreview && (strokePreview.visited.has(slot.id) ||
          (strokePreview.linked && linkedColorPositions.has(slot.id)));
        const letter = painted ? strokePreview.letter : committedLetter;
        const focused = slot.id === focusedId;
        const selected = selectedPositions.has(slot.id);
        slotElements.set(slot.id, focused || selected || letter !== committedLetter
          ? renderNativeSlot(pattern, slot, rowNumber, letter, focused, selected)
          : committedSlots.get(slot.id));
        if (slot.role !== "skipped-stitch" && !letter) unassignedCount++;
      }
    }
    return { slotElements, unassignedCount };
  }, [committedSlots, focusedId, geometry, linkedColorPositions, pattern, selectedPositions, strokePreview]);
  const canvas = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const letters = Object.keys(pattern.swatches);
  const activeLetter = Object.hasOwn(pattern.swatches, selectedLetter) ? selectedLetter : letters[0] ?? "";
  const nextLetter = nativeBeadLetters[letters.length];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const finishStroke = useCallback((commit: boolean) => {
    const current = stroke.current;
    if (!current) return;
    stroke.current = null;
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    // Commit once per stroke. The preview never changes the committed Pattern.
    if (commit) commitEdit((pattern) => paintNativePositions(pattern, current.visited, current.letter));
    setStrokePreview(undefined);
    if (canvas.current?.hasPointerCapture(current.pointerId)) {
      canvas.current.releasePointerCapture(current.pointerId);
    }
  }, [commitEdit]);

  const clearMotifDrag = useCallback(() => {
    const current = motifDrag.current;
    if (!current) return;
    motifDrag.current = null;
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    if (motifPreview.current) motifPreview.current.hidden = true;
    if (current.element.hasPointerCapture(current.pointerId)) current.element.releasePointerCapture(current.pointerId);
  }, []);

  const cancelGesture = useCallback(() => {
    finishStroke(false);
    if (!motifDrag.current) return;
    suppressMotifClick.current = true;
    clearMotifDrag();
    setPlacementMessage("");
  }, [clearMotifDrag, finishStroke]);

  useEffect(() => {
    function cancelOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && (stroke.current || motifDrag.current)) {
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
  }, [cancelGesture, clearMotifDrag]);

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
    current.last = visitPaintPointerTargets(event.currentTarget, current.grid, current.last, event.nativeEvent,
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
      grid: measurePaintGrid(event.currentTarget, projection, target.element),
    };
    stroke.current = current;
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
    if (current.placement && current.translation?.columns === translation.columns &&
      current.translation.bands === translation.bands) return current.placement;
    current.translation = translation;
    current.placement = validateNativeMotifPlacement(
      current.source, current.positions, translation, current.mode, current.restoreWith,
    );
    return current.placement;
  }

  function scheduleMotifPreview() {
    const current = motifDrag.current;
    if (!current?.moved || current.frame !== undefined) return;
    current.frame = requestAnimationFrame(() => {
      if (motifDrag.current !== current) return;
      current.frame = undefined;
      const placement = resolveMotifDrag(current);
      if (motifPreview.current) current.view.draw(motifPreview.current, current.source, placement);
      setPlacementMessage(describeMotifPlacement(placement));
    });
  }

  function startCanvasGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (motifDrag.current) return;
    suppressMotifClick.current = false;
    if (tool !== "select") {
      startStroke(event);
      return;
    }
    if (!event.isPrimary || event.button !== 0 || event.shiftKey) return;
    const target = getNativeSlotTarget(projection, event.target);
    if (!target || !selectedPositions.has(target.slot.id)) return;
    const { clientX, clientY, pointerId } = event;
    const view = measureMotifDrag(event.currentTarget, target.element, projection, target.slot.id, clientX, clientY);
    if (!view) return;
    target.element.focus({ preventScroll: true });
    target.element.setPointerCapture(pointerId);
    setPlacementMessage("");
    motifDrag.current = {
      pointerId, element: target.element, source: pattern, positions: selectedPositions,
      mode: duplicating ? "duplicate" : "move", restoreWith: restoreLetter || undefined,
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
    const current = motifDrag.current;
    if (current?.pointerId !== event.pointerId) {
      releaseStroke(event);
      return;
    }
    sampleMotifDrag(current, event);
    clearMotifDrag();
    if (!current.moved) return;
    if (current.positions !== selectedPositions) {
      setPlacementMessage("");
      return;
    }
    // Reuse the preview result when release snaps to the same translation.
    const placement = resolveMotifDrag(current);
    if (placement.status !== "valid") {
      setPlacementMessage(describeMotifPlacement(placement));
      return;
    }
    commitPlacement(placement, current.positions);
    setDuplicateSource(undefined);
    setPlacementMessage("");
  }

  function cancelCanvasPointer(event: ReactPointerEvent<HTMLDivElement>) {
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
    const next = new Set(background);
    if (designated) next.add(letter);
    else next.delete(letter);
    setBackground(next);
    setRestoreWith(next.size === 1 ? [...next][0] : next.has(restoreWith) ? restoreWith : "");
    setSelection(undefined);
    setDuplicateSource(undefined);
    setPlacementMessage("");
  }

  function activateSlot(event: MouseEvent<HTMLDivElement>) {
    const target = getNativeSlotTarget(projection, event.target);
    if (tool === "select") {
      if (event.detail !== 0 && suppressMotifClick.current) {
        suppressMotifClick.current = false;
        return;
      }
      const { shiftKey } = event;
      const component = target ? findNativeMotif(pattern, target.slot.id, background) : emptySelection;
      // Keep Duplicate armed when a click simply reselects the same footprint.
      if (duplicating && !shiftKey && component.size === selectedPositions.size &&
        Array.from(component).every((id) => selectedPositions.has(id))) return;
      if (shiftKey && !component.size) return;
      cancelGesture();
      setDuplicateSource(undefined);
      setPlacementMessage("");
      setSelection((current) => {
        if (!shiftKey) return component.size ? component : undefined;
        const positions = current ?? emptySelection;
        const next = new Set(positions);
        if (Array.from(component).every((id) => positions.has(id))) {
          for (const id of component) next.delete(id);
        } else {
          for (const id of component) next.add(id);
        }
        return next.size ? next : undefined;
      });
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
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.positionId) return;
    event.preventDefault();
    const nextId = projection.getDisplayNeighbor(target.dataset.positionId as PositionId, key);
    if (nextId) canvas.current?.querySelector<HTMLButtonElement>(`button[data-position-id="${nextId}"]`)?.focus();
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
          <div className="native-tool-row" role="group" aria-label="Edit history">
            <button type="button" className="secondary-button" disabled={!undo} onClick={() => {
              cancelGesture();
              setPlacementMessage("");
              undo?.();
            }}>Undo</button>
            <button type="button" className="secondary-button" disabled={!redo} onClick={() => {
              cancelGesture();
              setPlacementMessage("");
              redo?.();
            }}>Redo</button>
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
                  setRestoreWith(event.currentTarget.value);
                }}>
                  <option value="">Unassigned</option>
                  {letters.filter((letter) => background.has(letter)).map((letter) =>
                    <option key={letter} value={letter}>Bead Letter {letter}</option>)}
                </select>
              </label>
              <button type="button" className="secondary-button" disabled={!selectedPositions.size}
                aria-pressed={duplicating} onClick={() => {
                  cancelGesture();
                  setDuplicateSource(duplicating ? undefined : selectedPositions);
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
        <p id="native-paint-help" hidden={tool === "select"}>
          Click or drag to paint. Press Escape to cancel a stroke.
          Indicator Beads and the beads in the final Design Row share one Swatch.
          Paint or fill any member to apply the selected Swatch to the group. Fill all colors every bead.
          {linkedColor.mixed && " This Pattern has saved mixed colors. Choose an Indicator Bead Swatch or paint a linked bead to unify them, then save to keep the change."}
        </p>

        <div className="native-tool-row native-view-controls">
          <label>
            Seam Offset
            <input type="range" min="0" max={geometry.dimensions.stitchesAround - 1} value={seamOffset}
              onChange={(event) => {
                cancelGesture();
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
      <div className="native-canvas-scroll" role="region" aria-label="Design canvas"
        aria-describedby={tool === "select" ? "native-motif-help" : "native-paint-help"} onScroll={scheduleMotifPreview}>
        <div className="native-canvas" ref={canvas} tabIndex={-1} data-cell-size={cellSize} data-tool={tool}
          style={{ "--slots-across": maxX - minX + 1, "--band-pitch": nativeBandPitch } as CSSProperties}
          onPointerDown={startCanvasGesture} onPointerMove={moveCanvasGesture} onPointerUp={releaseCanvasGesture}
          onPointerCancel={cancelCanvasPointer} onLostPointerCapture={cancelCanvasPointer}
          onKeyDown={moveFocus} onClick={activateSlot}
          onFocus={(event) => {
            if (event.target instanceof HTMLButtonElement && event.target.dataset.positionId) {
              setFocusedId(event.target.dataset.positionId as PositionId);
            }
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) cancelGesture();
          }}>
          {showCenterGuide && <span className="native-center-guide" aria-hidden="true" />}
          {bands.map((band) => (
            <NativeDisplayBand key={band.index} band={band} minX={minX}
              terminalId={geometry.terminalPlacement?.id} slotElements={slotElements} />
          ))}
          <canvas ref={motifPreview} className="native-motif-preview" aria-hidden="true" hidden />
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

function renderNativeSlot(
  pattern: NativePattern, slot: DesignSlot, designRow: number, letter: string | undefined, focused: boolean, selected = false,
) {
  const { id, role, slotNumber } = slot;
  const location = `Design Row ${designRow}, Slot ${slotNumber}`;
  if (role === "skipped-stitch") {
    const label = `${location}, Skipped Stitch`;
    return <span className="native-slot native-skipped" key={id} data-position-id={id}
      role="img" aria-label={label} title={label} />;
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
      title={`${label} · ${description}`} />
  );
}
