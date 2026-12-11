import type { DesignSlot } from "../types/pattern";
import type { projectNativeDesign } from "./native-pattern-projection";

export function measurePaintGrid(canvas: HTMLDivElement, bands: ReturnType<typeof projectNativeDesign>["bands"]) {
  const origin = canvas.getBoundingClientRect();
  const rows = Array.from(canvas.querySelectorAll(".native-design-band"), (element, index) => {
    const rect = element.getBoundingClientRect();
    const runs = Array.from(element.querySelectorAll(".native-design-slots"), (run, runIndex) => {
      const bounds = run.getBoundingClientRect();
      const { slots } = bands[index].runs[runIndex];
      return { left: bounds.left - origin.left, right: bounds.right - origin.left, pitch: bounds.width / slots.length, slots };
    });
    return {
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      // A rounding overlap belongs to the later run, matching DOM paint order.
      runs: runs.reverse(),
    };
  });
  return { rows, gutter: canvas.querySelector(".native-row-number")?.getBoundingClientRect().width ?? 0 };
}

export type PaintGrid = ReturnType<typeof measurePaintGrid>;

export function getPaintViewport(canvas: HTMLDivElement, scroller: HTMLElement, gutter: number) {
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

export function getPaintHit(grid: PaintGrid, viewport: ReturnType<typeof getPaintViewport>, x: number, y: number) {
  if (x < viewport.left || x >= viewport.right || y < viewport.top || y >= viewport.bottom) return;
  const localY = y - viewport.originY;
  const row = grid.rows.find(({ top, bottom }) => top <= localY && localY < bottom);
  if (!row) return;
  const localX = x - viewport.originX;
  const run = row.runs.find(({ left, right }) => left <= localX && localX < right);
  if (!run) return;
  const slot: DesignSlot | undefined = run.slots[Math.floor((localX - run.left) / run.pitch)];
  if (slot?.role !== "skipped-stitch") return slot;
}
