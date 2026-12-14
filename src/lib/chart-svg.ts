import { createSvgBlob, SvgExportError } from "./file-download";
import { chartGlyphFaces, chartTypography } from "./chart-typography";

const intrinsicWidth = 200;

function outlineLabel(label: SVGTextElement, artwork: SVGSVGElement) {
  const weight = Number(label.getAttribute("font-weight") ?? chartTypography.fixedLabelWeight);
  const fontSize = Number(label.getAttribute("font-size") ?? chartTypography.fixedLabelFontSize);
  const face = weight === 400 || weight === 700 ? chartGlyphFaces[weight] : undefined;
  if (!face) throw new SvgExportError(`Roboto weight ${weight} is unavailable. Reload the page and try again.`);

  const glyphs = [...(label.textContent ?? "")].map((character) => {
    const glyph = face.glyphs[character];
    if (!glyph) {
      throw new SvgExportError(`Roboto ${weight} is missing the chart label glyph ${JSON.stringify(character)}. Reload the page and try again.`);
    }
    return glyph;
  });
  const advance = glyphs.reduce((total, glyph) => total + glyph.advance, 0);
  const anchor = label.getAttribute("text-anchor");
  const anchorOffset = anchor === "end" ? advance : anchor === "middle" ? advance / 2 : 0;
  const scale = fontSize / face.unitsPerEm;
  const x = Number(label.getAttribute("x")) - anchorOffset * scale;
  const y = Number(label.getAttribute("y"));

  const group = artwork.ownerDocument.createElementNS(artwork.namespaceURI, "g");
  group.setAttribute("transform", `translate(${x} ${y}) scale(${scale} ${-scale})`);
  const fill = label.getAttribute("fill");
  if (fill !== null) group.setAttribute("fill", fill);

  let position = 0;
  for (const glyph of glyphs) {
    if (glyph.path) {
      const path = artwork.ownerDocument.createElementNS(artwork.namespaceURI, "path");
      path.setAttribute("d", glyph.path);
      if (position) path.setAttribute("transform", `translate(${position})`);
      group.append(path);
    }
    position += glyph.advance;
  }

  label.replaceWith(group);
}

export function serializeChartSvg(artwork: SVGSVGElement) {
  const { width, height } = artwork.viewBox.baseVal;
  artwork.setAttribute("version", "1.1");
  artwork.setAttribute("width", String(intrinsicWidth));
  artwork.setAttribute("height", String(intrinsicWidth * height / width));
  for (const attribute of [
    "data-section-number", "role", "aria-label", "font-family", "font-size", "font-weight",
    "dominant-baseline", "text-rendering", "style",
  ]) {
    artwork.removeAttribute(attribute);
  }
  for (const label of artwork.querySelectorAll("text")) outlineLabel(label, artwork);

  const markup = new XMLSerializer().serializeToString(artwork);
  return createSvgBlob(markup,
    "This SVG is too large to upload to Canva. Use fewer Crochet Rows per Stringing Section and try again.");
}
