import type { DesignSlot } from "../types/pattern";

type ProjectedRow = { slots: readonly (DesignSlot & { viewColumn: number })[] };

export function measurePaintGrid(canvas: HTMLDivElement, projectedRows: readonly ProjectedRow[]) {
  const origin = canvas.getBoundingClientRect();
  const rows = Array.from(canvas.querySelectorAll(".native-design-slots"), (element, index) => {
    const rect = element.getBoundingClientRect();
    const { slots } = projectedRows[index];
    const columns: DesignSlot[] = [];
    for (const slot of slots) columns[slot.viewColumn] = slot;
    return {
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      left: rect.left - origin.left,
      pitch: rect.width / columns.length,
      columns,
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
  const slot = row.columns[Math.floor((x - viewport.originX - row.left) / row.pitch)];
  if (slot?.role !== "skipped-stitch") return slot;
}
