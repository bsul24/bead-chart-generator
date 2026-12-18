import { useCallback, useMemo, useRef, useState, type PointerEvent } from "react";
import type { DesignSlot, NativePattern, PositionId } from "../types/pattern";
import { getNativeSlotTarget, nativeSlotAt } from "./native-canvas-hit-test";
import { paintNativePositions } from "./native-pattern";
import type { projectNativeDesign } from "./native-spatial-map";

export type NativeLineTool = "paint-row" | "paint-column";
type Projection = ReturnType<typeof projectNativeDesign>;

function lineIndex(tool: NativeLineTool, bandIndex: number, x: number) {
  // Projected centers use three stagger phases. Strip k starts at k - 1/6.
  return tool === "paint-row" ? bandIndex : Math.floor(x + 1 / 6);
}

function indexEligibleLines(
  projection: Projection, tool: NativeLineTool, linked: ReadonlyMap<PositionId, DesignSlot>,
) {
  const lines = new Map<number, { id: PositionId; x: number; bandIndex: number }[]>();
  for (const [bandIndex, band] of projection.bands.entries()) {
    for (const { id, role, x } of band.slots) {
      if (role !== "bead" || linked.has(id)) continue;
      const index = lineIndex(tool, bandIndex, x);
      const line = lines.get(index);
      const position = { id, x, bandIndex };
      if (line) line.push(position);
      else lines.set(index, [position]);
    }
  }
  return lines;
}

const emptyLine = [] as const;
const tapSlop = 8;

export function useNativeLinePaint({ projection, tool, linked, letter, color, cellSize, visible, commitEdit }: {
  projection: Projection;
  tool?: NativeLineTool;
  linked: ReadonlyMap<PositionId, DesignSlot>;
  letter: string;
  color?: string;
  cellSize: string;
  visible: boolean;
  commitEdit: (edit: (pattern: NativePattern) => NativePattern) => void;
}) {
  const lines = useMemo(() => tool ? indexEligibleLines(projection, tool, linked) : undefined,
    [tool, projection, linked]);
  // A target is valid only in the view and paint context that produced it.
  const context = useMemo(() => ({ lines, visible, cellSize, letter, color }), [lines, visible, cellSize, letter, color]);
  type Target = { context: typeof context; index: number };
  const [hover, setHover] = useState<Target>();
  const [keyboard, setKeyboard] = useState<Target>();
  const [pending, setPending] = useState<Target>();
  const hoverPoint = useRef<{ context: typeof context; x: number; y: number }>(undefined);
  const contact = useRef<{ context: typeof context; pointerId: number; x: number; y: number; index?: number }>(undefined);

  function current(target?: Target) {
    return target?.context === context ? target.index : undefined;
  }

  function indexFor(id?: PositionId) {
    if (!id || !tool || !letter || !visible) return;
    const position = projection.getProjectedPosition(id);
    if (position) return lineIndex(tool, position.bandIndex, position.slot.x);
  }

  function aim(set: typeof setHover, index?: number) {
    set(previous => current(previous) === index ? previous : index === undefined ? undefined : { context, index });
  }

  function paint(index: number) {
    const positions = lines?.get(index);
    if (positions?.length) {
      commitEdit(pattern => paintNativePositions(pattern, positions.map(({ id }) => id), letter));
    }
  }

  function touchIndex(event: PointerEvent<HTMLDivElement>) {
    return indexFor(nativeSlotAt(event.currentTarget, projection, event.clientX, event.clientY)?.slot.id);
  }

  function leaveHover() {
    hoverPoint.current = undefined;
    setHover(undefined);
  }

  function startTouch(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) {
      contact.current = undefined;
      return;
    }
    if (!letter || !visible || event.button !== 0) return;
    leaveHover();
    setKeyboard(undefined);
    contact.current = { context, pointerId: event.pointerId, x: event.clientX, y: event.clientY, index: touchIndex(event) };
  }

  function moved(event: PointerEvent<HTMLDivElement>, start: { x: number; y: number }) {
    return Math.hypot(event.clientX - start.x, event.clientY - start.y) >= tapSlop;
  }

  function moveTouch(event: PointerEvent<HTMLDivElement>) {
    const start = contact.current;
    if (start?.pointerId === event.pointerId && moved(event, start)) contact.current = undefined;
  }

  function endTouch(event: PointerEvent<HTMLDivElement>) {
    const start = contact.current;
    if (start?.pointerId !== event.pointerId) return;
    contact.current = undefined;
    if (start.context !== context || moved(event, start)) return;
    const index = touchIndex(event);
    if (start.index !== index) return;
    if (index === undefined || current(pending) === index) {
      setPending(undefined);
      if (index !== undefined) paint(index);
    } else {
      setPending({ context, index });
    }
  }

  const clear = useCallback(() => {
    contact.current = undefined;
    hoverPoint.current = undefined;
    setHover(undefined);
    setKeyboard(undefined);
    setPending(undefined);
  }, []);

  const previewIndex = current(hover) ?? current(keyboard) ?? current(pending);
  return {
    preview: previewIndex === undefined ? undefined : lines?.get(previewIndex) ?? emptyLine,
    startTouch, moveTouch, endTouch,
    cancelTouch(pointerId: number) {
      if (contact.current?.pointerId === pointerId) contact.current = undefined;
    },
    hover(event: PointerEvent<HTMLDivElement>) {
      hoverPoint.current = { context, x: event.clientX, y: event.clientY };
      aim(setHover, indexFor(getNativeSlotTarget(projection, event.target)?.slot.id));
    },
    leaveHover,
    retargetHover(canvas: HTMLDivElement) {
      const point = hoverPoint.current;
      if (point?.context !== context) return;
      aim(setHover, indexFor(nativeSlotAt(canvas, projection, point.x, point.y)?.slot.id));
    },
    focus(id?: PositionId) {
      if (id) leaveHover();
      aim(setKeyboard, indexFor(id));
    },
    activate(id?: PositionId) {
      const index = indexFor(id);
      if (index !== undefined) paint(index);
    },
    clear,
  };
}
