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

// Touch browsers may redirect the subsequent click to a nearby button.
// Use the original contact point and the same painted SVG surface as the mouse.
export function nativeSlotAt(canvas: HTMLElement, projection: NativeProjection, x: number, y: number) {
  const element = document.elementFromPoint(x, y);
  if (element && canvas.contains(element)) return getNativeSlotTarget(projection, element);
}

type PointerPoint = { x: number; y: number };

export function visitPaintPointerTargets(
  canvas: HTMLDivElement, projection: NativeProjection, sampleSpacing: number, last: PointerPoint, event: PointerEvent, visit: (id: PositionId) => void,
) {
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of [...samples, event]) {
    const dx = sample.clientX - last.x;
    const dy = sample.clientY - last.y;
    const steps = Math.ceil(Math.hypot(dx, dy) / sampleSpacing);
    for (let step = 1; step <= steps; step++) {
      const x = last.x + dx * step / steps;
      const y = last.y + dy * step / steps;
      const slot = nativeSlotAt(canvas, projection, x, y)?.slot;
      if (slot && slot.role !== "skipped-stitch") visit(slot.id);
    }
    last = { x: sample.clientX, y: sample.clientY };
  }
  return last;
}
