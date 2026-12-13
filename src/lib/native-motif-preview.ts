import type { NativePattern, PositionId } from "../types/pattern";
import type { NativeMotifPlacement } from "./native-motif-placement";
import { projectNativeDesign, snapNativeMotifTranslation } from "./native-spatial-map";
import { previewPlaceholderFill } from "./swatches";

export function measureMotifDrag(
  canvas: HTMLDivElement, element: HTMLElement, projection: ReturnType<typeof projectNativeDesign>,
  anchor: PositionId, startX: number, startY: number,
) {
  const position = projection.getProjectedPosition(anchor);
  const scroller = canvas.parentElement;
  if (!position || !scroller) return;
  const origin = canvas.getBoundingClientRect();
  const bead = element.getBoundingClientRect();
  const pitch = bead.width;
  const bandHeight = bead.height;
  const left = bead.left - origin.left - position.slot.x * pitch;
  const top = bead.top - origin.top - position.bandIndex * bandHeight;
  if (!pitch || !bandHeight) return;

  return {
    translation(clientX: number, clientY: number) {
      const current = canvas.getBoundingClientRect();
      const bands = Math.round((clientY - startY + origin.top - current.top) / bandHeight);
      return snapNativeMotifTranslation((clientX - startX + origin.left - current.left) / pitch, bands);
    },
    draw(overlay: HTMLCanvasElement, pattern: NativePattern, placement: NativeMotifPlacement) {
      const dpr = window.devicePixelRatio;
      const { clientWidth, clientHeight, scrollLeft, scrollTop } = scroller;
      const width = Math.ceil(clientWidth * dpr);
      const height = Math.ceil(clientHeight * dpr);
      if (overlay.width !== width) overlay.width = width;
      if (overlay.height !== height) overlay.height = height;
      overlay.style.width = `${clientWidth}px`;
      overlay.style.height = `${clientHeight}px`;
      overlay.style.left = `${scrollLeft}px`;
      overlay.style.top = `${scrollTop}px`;
      overlay.hidden = false;
      const context = overlay.getContext("2d");
      if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, clientWidth, clientHeight);

      function drawBead(id: PositionId, letter: string | undefined, color: string, lineWidth: number) {
        const projected = projection.getProjectedPosition(id);
        if (!projected || !context) return;
        const x = left + projected.slot.x * pitch - scrollLeft;
        const y = top + projected.bandIndex * bandHeight - scrollTop;
        if (x + pitch < 0 || x > clientWidth || y + bandHeight < 0 || y > clientHeight) return;
        context.fillStyle = pattern.swatches[letter ?? ""] ?? previewPlaceholderFill;
        context.fillRect(x + 1, y + 1, pitch - 2, bandHeight - 2);
        context.strokeStyle = color;
        context.lineWidth = lineWidth;
        context.strokeRect(x + 1.5, y + 1.5, pitch - 3, bandHeight - 3);
      }

      if (placement.status === "valid") {
        for (const [id, letter] of placement.changes) {
          if (!placement.landed.has(id)) drawBead(id, letter, "#64756e", 1);
        }
      }
      for (const [id, letter] of placement.landed) {
        if (placement.overwrites.has(id)) drawBead(id, letter, "#a45300", 3);
        else if (placement.status === "blocked") drawBead(id, letter, "#a42525", 2);
        else drawBead(id, letter, "#25217a", 2);
      }
    },
  };
}
