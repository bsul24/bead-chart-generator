import { chartGlyphFaces, getLabelAdvance } from "./chart-typography";
import type { NativeArtwork } from "./native-artwork";
import { readVisualPreviewSettings, visualPreviewLayout, type NativeArtworkSettings } from "./native-artwork-settings";
import { getLabelColor, previewPlaceholderFill } from "./swatches";

const { columnPitch, rowPitch, stagger, rotation, radius } = visualPreviewLayout;
const ink = "#192d2a";
// The approved frame reserves space outside these centers for numbering.
const frame = { width: 996, height: 620, left: 22, right: 972, top: 99.9, bottom: 517.9 };
const intrinsicWidth = 200;
const bold = chartGlyphFaces[700];
// Keep C’s optical offsets. Balance K, Q, V and W against the tilted sides at
// minimum width. Only M and W need smaller outlines, scaled about the center.
const letterOffsets: Record<string, number> = {
  A: -0.65, B: 0.28, D: 0.28, K: -0.2, Q: -0.2, V: 0.2, W: 0.6,
};

function center(row: number, slot: number) {
  // Retain full precision. Rounding the thirds can close a valid near-limit gap.
  const x = frame.left + (slot - 1) * columnPitch + ((row - 1) % 3) * stagger;
  const y = frame.top + (row - 1) * rowPitch;
  if (x > frame.right || y > frame.bottom) {
    throw new Error("The Pattern does not fit the Visual Preview frame.");
  }
  return { x, y };
}

function round(value: number) {
  return Number(value.toFixed(5));
}

export function renderNativeVisualPreviewSvg(artwork: NativeArtwork, settings: NativeArtworkSettings["visualPreview"]) {
  const { beadWidth, beadHeight, showColumnRulers } = readVisualPreviewSettings(settings);
  const shapes: string[] = [];
  const outlines = new Map<string, string>();

  function label(value: string, x: number, baseline: number, size: number, fill: string) {
    const scale = size / bold.unitsPerEm;
    const left = round(x - getLabelAdvance(value) * scale / 2);
    shapes.push(`<g fill="${fill}" transform="translate(${left} ${round(baseline)}) scale(${scale} ${-scale})">`);
    let advance = 0;
    for (const character of value) {
      const glyph = bold.glyphs[character];
      if (!glyph) throw new Error("Missing Visual Preview glyph.");
      outlines.set(character, glyph.path);
      shapes.push(`<use xlink:href="#glyph-${character}" x="${advance}"/>`);
      advance += glyph.advance;
    }
    shapes.push("</g>");
  }

  function ruler(row: number, end: number, baseline: number) {
    for (let slot = 1; slot <= end; slot++) {
      // Reserve the last four slots for the endpoint.
      if (slot === 1 || slot === end || (slot % 5 === 0 && end - slot >= 4)) {
        label(String(slot), center(row, slot).x, baseline, 11, ink);
      }
    }
  }

  if (showColumnRulers) {
    ruler(1, artwork.rows[0].positions.length, 88.9);
    ruler(artwork.dimensions.designRowCount, artwork.dimensions.stitchesAround, 537.1);
  }
  for (const row of artwork.rows) {
    const baseline = center(row.rowNumber, 1).y + 3.4;
    for (const margin of [9, 985]) label(String(row.rowNumber), margin, baseline, 9.5, ink);
    for (const { id, latticeRow, latticeSlot, fill, beadLetter } of row.beads) {
      const { x, y } = center(latticeRow, latticeSlot);
      shapes.push(
        `<rect data-position-id="${id}" x="${-beadWidth / 2}" y="${-beadHeight / 2}" ` +
        `width="${beadWidth}" height="${beadHeight}" rx="${radius}" fill="${fill ?? previewPlaceholderFill}" ` +
        `transform="translate(${x} ${y}) rotate(${rotation})"/>`,
      );
      if (beadLetter && fill) {
        const size = beadLetter === "M" ? 7.7 : beadLetter === "W" ? 8 : 8.8;
        label(beadLetter, x + (letterOffsets[beadLetter] ?? 0), y + 3.15 * (size / 8.8), size, getLabelColor(fill));
      }
    }
  }

  // Share local outlines so even a full sheet of complex letters fits the Canva size budget.
  const paths = Array.from(outlines, ([key, path]) => `<path id="glyph-${key}" d="${path}"/>`);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" ' +
      `width="${intrinsicWidth}" height="${round(intrinsicWidth * frame.height / frame.width)}" viewBox="0 0 ${frame.width} ${frame.height}">`,
    "<title>Visual Preview</title>",
    `<defs>${paths.join("")}</defs>`,
    ...shapes,
    "</svg>",
  ].join("\n");
}
