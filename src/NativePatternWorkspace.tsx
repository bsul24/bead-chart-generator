import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  getPositionBeadLetter,
  nativeBeadLetters,
  paintNativePosition,
  paintNativePositions,
  projectNativeRows,
  setIndicatorBeadSwatch,
  setNativeSwatch,
} from "./lib/native-pattern";
import { downloadBlob, getPatternFileSlug } from "./lib/file-download";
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
import { getPaintHit, getPaintViewport, measurePaintGrid, type PaintGrid } from "./lib/native-paint-hit-test";
import { pilotPatternGeometry } from "./lib/pilot-pattern-geometry";
import { getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { DesignSlot, NativePattern, NativePatternGeometry, PositionId } from "./types/pattern";
import "./NativePatternWorkspace.css";

function describeGeometry({ stitchesAround, designRowCount, beadSize, bottomDepth }: NativePatternGeometry["dimensions"]) {
  return `${stitchesAround} stitches around · ${designRowCount} Design Rows · ${beadSize} beads · ${bottomDepth}-row taper`;
}

type PaintStroke = {
  pointerId: number;
  letter: string;
  spacing: number;
  last: { x: number; y: number };
  visited: Set<PositionId>;
  indicator: boolean;
  grid: PaintGrid;
  frame?: number;
};

type PaintPreview = Pick<PaintStroke, "letter" | "indicator"> & { visited: ReadonlySet<PositionId> };

function getPreviewLetter(pattern: NativePattern, preview: PaintPreview | undefined, slot: DesignSlot) {
  const painted = slot.role === "indicator-bead" ? preview?.indicator : preview?.visited.has(slot.id);
  return painted ? preview?.letter : getPositionBeadLetter(pattern, slot);
}

type EditorSession = { id: number; pattern: NativePattern; saved?: SavedNativePattern };

type LibraryState = { patterns: SavedNativePattern[]; readFailed: boolean; stale?: boolean };

function loadLibrary(): LibraryState {
  try {
    return { patterns: readNativeLibrary(), readFailed: false };
  } catch {
    return { patterns: [], readFailed: true };
  }
}

export default function NativePatternWorkspace() {
  const [session, setSession] = useState<EditorSession>();
  const [library, setLibrary] = useState(loadLibrary);
  const [selectedName, setSelectedName] = useState("");
  const [message, setMessage] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [canSaveCopy, setCanSaveCopy] = useState(false);
  const [creatingAnother, setCreatingAnother] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [writing, setWriting] = useState(false);
  const startAnotherButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const creating = !session || creatingAnother;
  const dirty = Boolean(session && session.pattern !== session.saved?.pattern);
  const selected = findSavedNativePattern(library.patterns, selectedName);

  useEffect(() => listenForNativeLibraryChanges(() => {
    setLibrary((current) => current.stale ? current : { ...current, stale: true });
  }), []);

  const setPattern = useCallback((edit: (pattern: NativePattern) => NativePattern) => {
    setSession((current) => {
      if (!current) return current;
      const pattern = edit(current.pattern);
      return pattern === current.pattern ? current : { ...current, pattern };
    });
  }, []);

  function startSession(pattern: NativePattern, saved?: SavedNativePattern) {
    setSession((current) => ({ id: (current?.id ?? 0) + 1, pattern, saved }));
    setCreatingAnother(false);
    setMessage("");
    setDownloadError("");
    setCanSaveCopy(false);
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
    setWriting(true);
    try {
      const { patterns, saved } = await saveNativePattern(session.pattern, copy ? { copy } : { replace: session.saved });
      setLibrary({ patterns, readFailed: false });
      setSelectedName(saved.pattern.name);
      setSession({ ...session, pattern: saved.pattern, saved });
      setMessage("");
      setCanSaveCopy(false);
    } catch (error) {
      if (error instanceof NativePatternConflict) {
        setLibrary(loadLibrary());
        setCanSaveCopy(true);
        setMessage("A saved Pattern with this name changed or already exists. Save your edits as a copy.");
      } else {
        const retry = copy ? "Save as a copy" : "Save Pattern";
        setMessage(`Could not save the Pattern. Your edits are still open. Check browser storage, then try ${retry} again.`);
      }
    } finally {
      setWriting(false);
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
    setWriting(true);
    try {
      const { patterns, saved } = await saveNativePattern(pattern, replace ? { replace } : { copy: true });
      setLibrary({ patterns, readFailed: false });
      setSelectedName(saved.pattern.name);
      setRestoring(false);
      startSession(saved.pattern, saved);
    } catch (error) {
      if (error instanceof NativePatternConflict) {
        setLibrary(loadLibrary());
        setMessage("The saved Pattern changed. Review the current restore options and try again.");
      } else {
        setMessage("Could not restore the Pattern. Check that browser storage is available, then try restoring again.");
      }
    } finally {
      setWriting(false);
    }
  }

  return (
    <div className="native-workspace">
      {writing && <p role="status">{restoring ? "Restoring Pattern…" : "Saving Pattern…"}</p>}
      <div inert={writing}>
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
        {message && <p className="import-error" role="alert">{message}</p>}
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
            <NativePatternEditor key={session.id} pattern={session.pattern} setPattern={setPattern}
              actions={
                <>
                  <p role="status">{dirty ? "Unsaved edits" : "Saved to this browser"}</p>
                  <div className="native-tool-row">
                    <button type="button" disabled={!dirty} onClick={() => saveCurrent()}>Save Pattern</button>
                    {canSaveCopy && <button type="button" onClick={() => saveCurrent(true)}>Save as a copy</button>}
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

function NativePatternEditor({ pattern, setPattern, actions }: {
  pattern: NativePattern;
  setPattern: (edit: (pattern: NativePattern) => NativePattern) => void;
  actions: ReactNode;
}) {
  const [activeLetter, setActiveLetter] = useState(() => Object.keys(pattern.swatches)[0] ?? "");
  const [swatchInput, setSwatchInput] = useState("");
  const [swatchError, setSwatchError] = useState(false);
  const [tool, setTool] = useState<"paint" | "fill">("paint");
  const [seamOffset, setSeamOffset] = useState(0);
  const [showCenterGuide, setShowCenterGuide] = useState(true);
  const [cellSize, setCellSize] = useState("standard");
  const stroke = useRef<PaintStroke | null>(null);
  const [strokePreview, setStrokePreview] = useState<PaintPreview>();
  const displayedIndicator = strokePreview?.indicator ? strokePreview.letter : pattern.indicatorBeadLetter;
  const { geometry } = pattern;
  const projectedRows = useMemo(() => projectNativeRows(geometry, seamOffset), [geometry, seamOffset]);
  const { rowLetters, unassignedCount } = useMemo(() => {
    let count = 0;
    const rowLetters = projectedRows.map(({ slots }) => slots.map((slot) => {
      const letter = getPreviewLetter(pattern, strokePreview, slot);
      if (slot.role !== "skipped-stitch" && !letter) count++;
      return letter;
    }));
    return { rowLetters, unassignedCount: count };
  }, [projectedRows, pattern, strokePreview]);
  const slotsAcross = Math.max(...geometry.designRows.map(({ slots }) => slots.length));
  const [focusedId, setFocusedId] = useState(() =>
    geometry.designRows[0].slots.find(({ role }) => role !== "skipped-stitch")?.id ?? geometry.firstRowMarkerId,
  );
  const canvas = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const letters = Object.keys(pattern.swatches);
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
    if (commit) setPattern((pattern) => paintNativePositions(pattern, current.visited, current.letter));
    setStrokePreview(undefined);
    if (canvas.current?.hasPointerCapture(current.pointerId)) {
      canvas.current.releasePointerCapture(current.pointerId);
    }
  }, [setPattern]);

  useEffect(() => {
    function cancelStroke() {
      finishStroke(false);
    }
    function cancelOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && stroke.current) {
        event.preventDefault();
        cancelStroke();
      }
    }
    window.addEventListener("blur", cancelStroke);
    window.addEventListener("resize", cancelStroke);
    window.addEventListener("keydown", cancelOnEscape);
    return () => {
      if (stroke.current?.frame !== undefined) cancelAnimationFrame(stroke.current.frame);
      window.removeEventListener("blur", cancelStroke);
      window.removeEventListener("resize", cancelStroke);
      window.removeEventListener("keydown", cancelOnEscape);
    };
  }, [finishStroke]);

  function scheduleStrokePreview(current: PaintStroke) {
    if (current.frame !== undefined) return;
    current.frame = requestAnimationFrame(() => {
      if (stroke.current !== current) return;
      current.frame = undefined;
      const { letter, visited, indicator } = current;
      // Render the preview before the browser paints this frame.
      flushSync(() => setStrokePreview({ letter, visited: new Set(visited), indicator }));
    });
  }

  function extendStroke(event: ReactPointerEvent<HTMLDivElement>, current: PaintStroke) {
    const { currentTarget } = event;
    const scroller = currentTarget.parentElement;
    if (!scroller) return;
    const viewport = getPaintViewport(currentTarget, scroller, current.grid.gutter);
    const previousCount = current.visited.size;
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of [...samples, event.nativeEvent]) {
      const dx = sample.clientX - current.last.x;
      const dy = sample.clientY - current.last.y;
      const steps = Math.ceil(Math.hypot(dx, dy) / current.spacing);
      for (let step = 1; step <= steps; step++) {
        const x = current.last.x + dx * step / steps;
        const y = current.last.y + dy * step / steps;
        const slot = getPaintHit(current.grid, viewport, x, y);
        if (!slot) continue;
        current.visited.add(slot.id);
        if (slot.role === "indicator-bead") current.indicator = true;
      }
      current.last = { x: sample.clientX, y: sample.clientY };
    }
    if (current.visited.size !== previousCount) scheduleStrokePreview(current);
  }

  function startStroke(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || tool !== "paint" || !activeLetter || stroke.current) return;
    const target = (event.target as HTMLElement).closest<HTMLElement>(".native-slot");
    if (!target) return;
    event.preventDefault();
    (target instanceof HTMLButtonElement ? target : event.currentTarget).focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const current: PaintStroke = {
      pointerId: event.pointerId,
      letter: activeLetter,
      spacing: target.getBoundingClientRect().width / 3,
      last: { x: event.clientX, y: event.clientY },
      visited: new Set<PositionId>(),
      indicator: target.classList.contains("native-indicator"),
      grid: measurePaintGrid(event.currentTarget, projectedRows),
    };
    stroke.current = current;
    if (target instanceof HTMLButtonElement) {
      current.visited.add(target.dataset.positionId as PositionId);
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

  function saveSwatch(letter: string) {
    if (getSwatch(swatchInput).status !== "assigned") {
      setSwatchError(true);
      return;
    }
    setPattern((current) => setNativeSwatch(current, letter, swatchInput));
    setActiveLetter(letter);
    setSwatchInput("");
    setSwatchError(false);
  }

  const applyTool = useCallback((id: PositionId) => {
    if (!activeLetter) return;
    finishStroke(false);
    const edit = tool === "paint" ? paintNativePosition : fillConnectedArea;
    setPattern((current) => edit(current, id, activeLetter));
  }, [activeLetter, finishStroke, setPattern, tool]);

  const moveFocus = useCallback((event: KeyboardEvent<HTMLButtonElement>, rowIndex: number, column: number) => {
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") return;
    event.preventDefault();
    const horizontal = key === "ArrowLeft" || key === "ArrowRight";
    const direction = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
    const fromRow = projectedRows[rowIndex];
    const targetRow = projectedRows[rowIndex + (horizontal ? 0 : direction)];
    if (!targetRow) return;

    let nextId: PositionId | undefined;
    if (horizontal) {
      for (let index = column + direction; targetRow.slots[index]; index += direction) {
        const slot = targetRow.slots[index];
        if (slot.role === "skipped-stitch") continue;
        nextId = slot.id;
        break;
      }
    } else {
      const fromX = fromRow.slots[column].viewColumn + fromRow.stagger;
      let closestDistance = Infinity;
      for (const slot of targetRow.slots) {
        if (slot.role === "skipped-stitch") continue;
        const distance = Math.abs(slot.viewColumn + targetRow.stagger - fromX);
        if (distance >= closestDistance) continue;
        closestDistance = distance;
        nextId = slot.id;
      }
    }
    if (nextId) canvas.current?.querySelector<HTMLButtonElement>(`button[data-position-id="${nextId}"]`)?.focus();
  }, [projectedRows]);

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
              onChange={(event) => setActiveLetter(event.currentTarget.value)}>
              <option value="" disabled>Add a Swatch</option>
              {letters.map((letter) => <option key={letter} value={letter}>Bead Letter {letter}</option>)}
            </select>
          </label>
          <label>
            Indicator Bead Swatch
            <span className="swatch-sample" aria-hidden="true"
              style={{ backgroundColor: pattern.swatches[displayedIndicator ?? ""] ?? previewPlaceholderFill }} />
            <select value={displayedIndicator ?? ""} disabled={!letters.length}
              onChange={(event) => {
                const letter = event.currentTarget.value;
                setPattern((current) => setIndicatorBeadSwatch(current, letter));
              }}>
              <option value="" disabled>Unassigned</option>
              {letters.map((letter) => <option key={letter} value={letter}>Bead Letter {letter}</option>)}
            </select>
          </label>
        </div>

        <div className="native-tool-row" role="group" aria-label="Paint tools">
          <button type="button" className="secondary-button" aria-pressed={tool === "paint"}
            onClick={() => setTool("paint")}>Paint bead</button>
          <button type="button" className="secondary-button" aria-pressed={tool === "fill"}
            onClick={() => setTool("fill")}>Fill connected area</button>
          <button type="button" className="secondary-button" disabled={!activeLetter}
            onClick={() => setPattern((current) => fillNativePattern(current, activeLetter))}>Fill all</button>
        </div>
        <p id="native-paint-help">
          Click or drag to paint. Press Escape to cancel a stroke.
          Painting an Indicator Bead changes the shared Swatch. Connected fill stops at Indicator Beads and Skipped Stitches.
          Fill all applies the paint Swatch to every bead, including Indicator Beads.
        </p>

        <div className="native-tool-row native-view-controls">
          <label>
            Seam Offset
            <input type="range" min="0" max={geometry.dimensions.stitchesAround - 1} value={seamOffset}
              onChange={(event) => setSeamOffset(event.currentTarget.valueAsNumber)} />
          </label>
          <span aria-hidden="true">{seamOffset}</span>
          <label>
            <input type="checkbox" checked={showCenterGuide} onChange={(event) => setShowCenterGuide(event.currentTarget.checked)} />
            Center guide
          </label>
          <label>
            <input type="checkbox" checked={pattern.showFirstRowMarker} onChange={(event) => {
              const showFirstRowMarker = event.currentTarget.checked;
              setPattern((current) => ({ ...current, showFirstRowMarker }));
            }} />
            Show First-Row Marker
          </label>
          <label>
            Cell size
            <select value={cellSize} onChange={(event) => setCellSize(event.currentTarget.value)}>
              <option value="small">Small</option>
              <option value="standard">Standard</option>
              <option value="large">Large</option>
              <option value="extra-large">Extra large</option>
            </select>
          </label>
        </div>
      </div>

      <p className="native-canvas-status" role="status">{unassignedCount.toLocaleString()} unassigned bead positions</p>
      <div className="native-canvas-scroll" role="region" aria-label="Design canvas" aria-describedby="native-paint-help">
        <div className="native-canvas" ref={canvas} tabIndex={-1} data-cell-size={cellSize}
          style={{ "--slots-across": slotsAcross } as CSSProperties}
          onPointerDown={startStroke} onPointerMove={moveStroke} onPointerUp={releaseStroke}
          onPointerCancel={cancelPointerStroke} onLostPointerCapture={cancelPointerStroke}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) finishStroke(false);
          }}>
          {showCenterGuide && <span className="native-center-guide" aria-hidden="true" />}
          {projectedRows.map((row, rowIndex) => (
            <NativeDesignRow key={row.rowNumber} row={row} rowIndex={rowIndex}
              letters={rowLetters[rowIndex]} swatches={pattern.swatches} markerId={pattern.showFirstRowMarker ? geometry.firstRowMarkerId : undefined}
              focusedId={focusedId.startsWith(row.rowNumber + ":") ? focusedId : undefined}
              tool={tool} applyTool={applyTool} moveFocus={moveFocus} setFocusedId={setFocusedId} />
          ))}
        </div>
      </div>
    </section>
  );
}

type DesignRowProps = {
  row: ReturnType<typeof projectNativeRows>[number];
  rowIndex: number;
  letters: readonly (string | undefined)[];
  swatches: NativePattern["swatches"];
  markerId?: PositionId;
  focusedId?: PositionId;
  tool: "paint" | "fill";
  applyTool: (id: PositionId) => void;
  moveFocus: (event: KeyboardEvent<HTMLButtonElement>, rowIndex: number, column: number) => void;
  setFocusedId: (id: PositionId) => void;
};

const NativeDesignRow = memo(function NativeDesignRow({
  row: { rowNumber, slots, stagger }, rowIndex, letters, swatches, markerId, focusedId, tool,
  applyTool, moveFocus, setFocusedId,
}: DesignRowProps) {
  return (
    <div className="native-design-row">
      <span aria-hidden="true" className="native-row-number">{rowNumber}</span>
      <div className="native-design-slots" style={{ "--row-stagger": stagger } as CSSProperties}>
        {slots.map((slot, column) => {
          const location = `Design Row ${rowNumber}, Slot ${slot.slotNumber}`;
          const gridColumn = slot.viewColumn + 1;
          if (slot.role === "skipped-stitch") {
            return <span className="native-slot native-skipped" key={slot.id} data-position-id={slot.id}
              style={{ gridColumn }}
              role="img" aria-label={`${location}, Skipped Stitch`} title={`${location}, Skipped Stitch`} />;
          }
          const letter = letters[column];
          const description = letter ? `Bead Letter ${letter}` : "Unassigned";
          const indicator = slot.role === "indicator-bead";
          const marker = slot.id === markerId;
          const label = `${location}${indicator ? ", Indicator Bead" : ""}${marker ? ", First-Row Marker" : ""}`;
          return (
            <button type="button" key={slot.id} data-position-id={slot.id}
              className={`native-slot native-bead${letter ? "" : " native-unassigned"}${indicator ? " native-indicator" : ""}${marker ? " native-marker" : ""}`}
              style={{ gridColumn, "--bead-fill": swatches[letter ?? ""] ?? previewPlaceholderFill } as CSSProperties}
              tabIndex={slot.id === focusedId ? 0 : -1} aria-label={label} aria-description={description}
              title={`${label} · ${description}`}
              onFocus={() => setFocusedId(slot.id)}
              onKeyDown={(event) => moveFocus(event, rowIndex, column)}
              onClick={(event) => {
                // Mouse painting is owned by the stroke. Keyboard and touch still activate the button.
                if (tool !== "paint" || event.detail === 0 ||
                  ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType !== "mouse")) {
                  applyTool(slot.id);
                }
              }} />
          );
        })}
      </div>
    </div>
  );
}, (before, after) =>
  before.row === after.row && before.rowIndex === after.rowIndex &&
  before.swatches === after.swatches && before.markerId === after.markerId &&
  before.focusedId === after.focusedId && before.tool === after.tool &&
  before.applyTool === after.applyTool && before.moveFocus === after.moveFocus &&
  before.setFocusedId === after.setFocusedId &&
  before.letters.every((letter, index) => letter === after.letters[index]),
);
