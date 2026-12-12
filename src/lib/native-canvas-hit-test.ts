import type { PositionId } from "../types/pattern";
import type { projectNativeDesign } from "./native-spatial-map";

type NativeProjection = ReturnType<typeof projectNativeDesign>;

export function getNativeSlotTarget(projection: NativeProjection, target: EventTarget) {
  const element = target instanceof Element ? target.closest<HTMLElement>(".native-slot") : null;
  const id = element?.dataset.positionId as PositionId | undefined;
  const position = id && projection.getProjectedPosition(id);
  if (element && position) return { element, slot: position.slot };
}

export function observePaintGridWidth(canvas: HTMLDivElement, onChange: () => void) {
  let width = canvas.getBoundingClientRect().width;
  const observer = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width !== width) onChange();
    width = entry.contentRect.width;
  });
  observer.observe(canvas);
  return () => observer.disconnect();
}

export function measurePaintGrid(canvas: HTMLDivElement, projection: NativeProjection, start: HTMLElement) {
  const sampleSpacing = start.getBoundingClientRect().width / 3;
  const origin = canvas.getBoundingClientRect();
  const rows = Array.from(canvas.querySelectorAll(".native-design-band"), (element, index) => {
    const rect = element.getBoundingClientRect();
    const runs = Array.from(element.querySelectorAll(".native-design-slots"), (run, runIndex) => {
      const bounds = run.getBoundingClientRect();
      const { slots } = projection.bands[index].runs[runIndex];
      return { left: bounds.left - origin.left, right: bounds.right - origin.left, pitch: bounds.width / slots.length, runIndex };
    });
    return {
      bandIndex: index,
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      // A rounding overlap belongs to the later run, matching DOM paint order.
      runs: runs.reverse(),
    };
  });
  return { projection, rows, sampleSpacing, gutter: canvas.querySelector(".native-row-number")?.getBoundingClientRect().width ?? 0 };
}

export type PaintGrid = ReturnType<typeof measurePaintGrid>;

function getPaintViewport(canvas: HTMLDivElement, scroller: HTMLElement, gutter: number) {
  const origin = canvas.getBoundingClientRect();
  const viewport = scroller.getBoundingClientRect();
  const left = viewport.left + scroller.clientLeft;
  const top = viewport.top + scroller.clientTop;
  return {
    originX: origin.left,
    originY: origin.top,
    // The sticky row numbers cover beads when the canvas is scrolled horizontally.
    left: Math.max(0, left + gutter),
    right: Math.min(window.innerWidth, left + scroller.clientWidth),
    top: Math.max(0, top),
    bottom: Math.min(window.innerHeight, top + scroller.clientHeight),
  };
}

function getPaintHit(grid: PaintGrid, viewport: ReturnType<typeof getPaintViewport>, x: number, y: number) {
  if (x < viewport.left || x >= viewport.right || y < viewport.top || y >= viewport.bottom) return;
  const localY = y - viewport.originY;
  const row = grid.rows.find(({ top, bottom }) => top <= localY && localY < bottom);
  if (!row) return;
  const localX = x - viewport.originX;
  const run = row.runs.find(({ left, right }) => left <= localX && localX < right);
  if (!run) return;
  const column = Math.floor((localX - run.left) / run.pitch);
  const slot = grid.projection.getTarget(row.bandIndex, run.runIndex, column);
  if (slot?.role !== "skipped-stitch") return slot;
}

type PointerPoint = { x: number; y: number };

export function visitPaintPointerTargets(
  canvas: HTMLDivElement, grid: PaintGrid, last: PointerPoint, event: PointerEvent, visit: (id: PositionId) => void,
) {
  const scroller = canvas.parentElement;
  if (!scroller) return last;
  const viewport = getPaintViewport(canvas, scroller, grid.gutter);
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of [...samples, event]) {
    const dx = sample.clientX - last.x;
    const dy = sample.clientY - last.y;
    const steps = Math.ceil(Math.hypot(dx, dy) / grid.sampleSpacing);
    for (let step = 1; step <= steps; step++) {
      const x = last.x + dx * step / steps;
      const y = last.y + dy * step / steps;
      const slot = getPaintHit(grid, viewport, x, y);
      if (slot) visit(slot.id);
    }
    last = { x: sample.clientX, y: sample.clientY };
  }
  return last;
}
