import type { NativePattern, PositionId } from "../types/pattern";
import { defaultBeadFace, visualPreviewLayout } from "./native-artwork-settings";
import type { NativeMotifPlacement } from "./native-motif-placement";
import type { projectNativeDesign } from "./native-spatial-map";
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

  const { beadWidth, beadHeight } = defaultBeadFace;
  const { rotation, radius, columnPitch } = visualPreviewLayout;
  const scale = pitch / columnPitch;
  // A large move can draw thousands of repeated faces every frame. Rasterize
  // each Swatch and cue once at this drag's scale and reuse it until release.
  const faces = new Map<string, HTMLCanvasElement>();
  const size = 2 * pitch;
  function previewFace(fill: string, color: string, lineWidth: number, dpr: number) {
    const key = `${fill}/${color}/${lineWidth}/${dpr}`;
    const cached = faces.get(key);
    if (cached) return cached;
    const tile = document.createElement("canvas");
    tile.width = tile.height = Math.ceil(size * Math.max(2, dpr));
    const context = tile.getContext("2d");
    if (!context) return;
    const pixels = scale * tile.width / size;
    context.translate(tile.width / 2, tile.height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.scale(pixels, pixels);
    context.roundRect(-beadWidth / 2, -beadHeight / 2, beadWidth, beadHeight, radius);
    context.fillStyle = fill;
    context.fill();
    context.clip();
    context.strokeStyle = color;
    context.lineWidth = 2 * lineWidth / scale;
    context.stroke();
    faces.set(key, tile);
    return tile;
  }

  return {
    translation(clientX: number, clientY: number) {
      const current = canvas.getBoundingClientRect();
      const bands = (clientY - startY + origin.top - current.top) / bandHeight;
      return projection.snapPlacement(position, (clientX - startX + origin.left - current.left) / pitch, bands);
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
        const x = left + (projected.slot.x + 0.5) * pitch - scrollLeft;
        const y = top + (projected.bandIndex + 0.5) * bandHeight - scrollTop;
        if (x + pitch < 0 || x - pitch > clientWidth || y + pitch < 0 || y - pitch > clientHeight) return;
        const tile = previewFace(pattern.swatches[letter ?? ""] ?? previewPlaceholderFill, color, lineWidth, dpr);
        if (tile) context.drawImage(tile, x - pitch, y - pitch, size, size);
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
