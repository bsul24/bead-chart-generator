import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import { flushSync } from "react-dom";
import {
  createPilotPattern,
  fillConnectedArea,
  fillNativePattern,
  getPositionBeadLetter,
  paintNativePosition,
  paintNativePositions,
  projectNativeRows,
  setIndicatorBeadSwatch,
  setNativeSwatch,
} from "./lib/native-pattern";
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

export default function NativePatternWorkspace() {
  const [session, setSession] = useState<{ id: number; pattern: NativePattern }>();
  const [replacing, setReplacing] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const startAnotherButton = useRef<HTMLButtonElement>(null);
  const creating = !session || replacing;

  function createPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    const pattern = createPilotPattern(name);
    setSession((current) => ({ id: (current?.id ?? 0) + 1, pattern }));
    setReplacing(false);
    setName("");
  }

  return (
    <div className="native-workspace">
      {creating && (
        <section className="import-panel native-creation" aria-labelledby="native-creation-heading">
          <h2 id="native-creation-heading">{session ? "Create another Pattern" : "Create a native Pattern"}</h2>
          <p>{describeGeometry(pilotPatternGeometry.dimensions)}</p>
          {session && <p>Creating another Pattern discards the native Pattern currently open in this tab.</p>}
          <form onSubmit={createPattern}>
            <label htmlFor="native-name">Pattern name</label>
            <input id="native-name" type="text" value={name} autoFocus={replacing}
              aria-invalid={nameError || undefined} aria-describedby={nameError ? "native-name-error" : undefined}
              onChange={(event) => {
                setName(event.currentTarget.value);
                setNameError(false);
              }} />
            {nameError && <p id="native-name-error" className="import-error" role="alert">Enter a Pattern name.</p>}
            <div className="import-actions">
              <button type="submit">Create Pattern</button>
              {session && (
                <button type="button" className="secondary-button" onClick={() => {
                  flushSync(() => setReplacing(false));
                  startAnotherButton.current?.focus();
                }}>Cancel</button>
              )}
            </div>
          </form>
        </section>
      )}
      {session && (
        <div hidden={creating}>
          <NativePatternEditor key={session.id} initialPattern={session.pattern} startAnotherButton={startAnotherButton} onStartAnother={() => {
            setName("");
            setNameError(false);
            setReplacing(true);
          }} />
        </div>
      )}
    </div>
  );
}

function NativePatternEditor({ initialPattern, startAnotherButton, onStartAnother }: {
  initialPattern: NativePattern;
  startAnotherButton: Ref<HTMLButtonElement>;
  onStartAnother: () => void;
}) {
  const [pattern, setPattern] = useState(initialPattern);
  const [activeLetter, setActiveLetter] = useState("");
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
  const [focusedId, setFocusedId] = useState(geometry.designRows[0].slots[0].id);
  const canvas = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const letters = Object.keys(pattern.swatches);
  const nextLetter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[letters.length];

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
  }, []);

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
  }, [activeLetter, finishStroke, tool]);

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
          <p>Native edits stay in this tab until you reload or close it.</p>
        </div>
        <button type="button" className="secondary-button" ref={startAnotherButton} onClick={onStartAnother}>Create another Pattern</button>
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
              letters={rowLetters[rowIndex]} swatches={pattern.swatches} markerId={geometry.firstRowMarkerId}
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
  markerId: PositionId;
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
