import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import glyphs from "../../src/lib/chart-glyphs.generated.json" with { type: "json" };
import { chartConfig, defaultChartLayoutSettings } from "../../src/lib/chart-layout-settings.ts";
import { legacyPilotPatternGeometry } from "../../src/lib/pilot-pattern-geometry.ts";

const output = new URL("../examples/canva-artwork/", import.meta.url);
const ink = "#192d2a";
const palette: Palette = {
  A: { fill: "#f4e2b6", text: ink },
  B: { fill: "#19496a", text: "#ffffff" },
  C: { fill: "#e88571", text: ink },
  D: { fill: "#90c6b4", text: ink },
} as const;

type Projection = "reference" | "normalized";
type Glyph = { advance: number; path: string };
type Bead = { slotNumber: number; color: string; indicator: boolean };
type ChartGroup = { color: string; count: number; indicator: boolean };
type Palette = Readonly<Record<string, { fill: string; text: string }>>;
type DesignRow = (typeof legacyPilotPatternGeometry.designRows)[number];
type PaintedRow = DesignRow & { beads: Bead[] };

function round(value: number) {
  return Number(value.toFixed(5));
}

function label(
  value: string,
  x: number,
  y: number,
  size: number,
  fill: string = ink,
  { bold = false, anchor = "middle" }: { bold?: boolean; anchor?: "start" | "middle" | "end" } = {},
) {
  const face = glyphs[bold ? 700 : 400];
  const byCharacter: Partial<Record<string, Glyph>> = face.glyphs;
  const scale = size / face.unitsPerEm;
  let advance = 0;
  const paths: string[] = [];
  for (const character of value) {
    const glyph = character === " " ? glyphs[400].glyphs[" "] : byCharacter[character];
    if (!glyph) throw new Error(`Missing Roboto glyph for ${JSON.stringify(character)}`);
    if (glyph.path) {
      const offset = advance ? ` transform="translate(${advance})"` : "";
      paths.push(`<path d="${glyph.path}"${offset}/>`);
    }
    advance += glyph.advance;
  }
  const anchorOffset = anchor === "start" ? 0 : anchor === "end" ? advance : advance / 2;
  return `<g fill="${fill}" transform="translate(${round(x - anchorOffset * scale)} ${round(y)}) scale(${scale} ${-scale})">${paths.join("")}</g>`;
}

function svg(title: string, width: number, height: number, shapes: string[]) {
  // Match the 200 px intrinsic width used successfully in Canva for #11.
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="200" height="${round(200 * height / width)}" viewBox="0 0 ${width} ${height}">`,
    `<title>${title}</title>`,
    ...shapes,
    "</svg>\n",
  ].join("\n");
}

const paintedRows = legacyPilotPatternGeometry.designRows.map(row => {
  const { rowNumber, slots } = row;
  const beads: Bead[] = [];
  let indicatorIndex = 0;
  for (const { slotNumber, role } of slots) {
    if (role === "skipped-stitch") continue;
    const indicator = role === "indicator-bead";
    // Synthetic motif and paired colors. The slot positions come from the pilot fixture.
    const diamondDistance = Math.min(...[19, 48, 77].map(center => Math.abs(slotNumber - center)))
      + 2 * Math.abs(rowNumber - 17);
    let color = diamondDistance <= 8 ? "C" : diamondDistance <= 17 ? "B" : "A";
    if (indicator) {
      color = indicatorIndex % 2 === 0 ? "B" : "C";
      indicatorIndex += 1;
    }
    beads.push({ slotNumber, color, indicator });
  }
  return { ...row, beads };
});

async function loadStarCentric() {
  const source = new URL("../examples/star-with-colors.txt", import.meta.url);
  if (!existsSync(source)) return;

  // Load the application's existing parser without running the app or opening a listening port.
  const vite = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    configFile: false,
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { parsePattern } = await vite.ssrLoadModule("/src/lib/parser.ts") as typeof import("../../src/lib/parser.ts");
    const parsed = parsePattern(readFileSync(source, "utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    const { colors, metadata, rows } = parsed.pattern;
    const { designRows, dimensions } = legacyPilotPatternGeometry;
    if (metadata.width !== dimensions.stitchesAround || metadata.height !== dimensions.designRowCount
        || metadata.beadSize !== dimensions.beadSize || !metadata.bottomIncluded
        || metadata.bottomHeight !== dimensions.bottomDepth) {
      throw new Error("The Star-centric export does not match the verified pilot dimensions.");
    }

    const swatches: Record<string, Palette[string]> = {};
    const painted = designRows.map(row => {
      const slots = row.slots.filter(slot => slot.role !== "skipped-stitch");
      const instructions = rows[row.rowNumber - 1];
      const length = instructions.groups.reduce((total, group) => total + group.count, 0);
      if (length !== slots.length) throw new Error(`Star-centric bead count differs in Row ${row.rowNumber}.`);

      const letters = instructions.groups.flatMap(({ color, count }) => Array<string>(count).fill(color));
      const beads = slots.map(({ slotNumber, role }, index) => {
        const color = letters[index];
        const fill = colors[color];
        if (!fill) throw new Error(`Star-centric is missing a verified swatch for ${color}.`);
        swatches[color] ??= { fill, text: contrastingInk(fill) };
        return { slotNumber, color, indicator: role === "indicator-bead" };
      });
      return { ...row, beads };
    });
    return { rows: painted, swatches };
  } finally {
    await vite.close();
  }
}

function contrastingInk(fill: string) {
  const [red, green, blue] = [1, 3, 5].map(index => {
    const channel = Number.parseInt(fill.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.179 ? "#000000" : "#ffffff";
}

const previewLayouts = {
  comparison: {
    width: 1000, height: 490, left: 34, top: 25, rowPitch: 11.89,
    beadWidth: 9, beadHeight: 9.8, beadLetterSize: 7, beadLetterBaseline: 2.4,
    rowNumberSize: 7, rowNumberBaseline: 2.35, leftRowNumberX: 12, rightRowNumberX: undefined,
    columnNumberSize: 6.7, topRulerBaseline: 12, bottomRulerBaseline: 482, boldNumbers: false,
  },
  landscape: {
    width: 996, height: 620, left: 22, top: 22, rowPitch: 15.5,
    beadWidth: 9.2, beadHeight: 12.4, beadLetterSize: 10.2, beadLetterBaseline: 3.55,
    rowNumberSize: 9.5, rowNumberBaseline: 3.4, leftRowNumberX: 9, rightRowNumberX: 985,
    columnNumberSize: 7.5, topRulerBaseline: 10, bottomRulerBaseline: 612, boldNumbers: true,
  },
  elongated: {
    width: 996, height: 620, left: 22, top: 22, rowPitch: 15.5,
    beadWidth: 8.4, beadHeight: 14, beadLetterSize: 10.2, beadLetterBaseline: 3.55,
    rowNumberSize: 9.5, rowNumberBaseline: 3.4, leftRowNumberX: 9, rightRowNumberX: 985,
    columnNumberSize: 11, topRulerBaseline: 11, bottomRulerBaseline: 615, boldNumbers: true,
  },
} as const;

function visualPreview(
  projection: Projection,
  {
    firstSlot = 1, lastSlot = 96, layout = "comparison", columnRulers = "all",
    rows = paintedRows, swatches = palette,
  }: {
    firstSlot?: number;
    lastSlot?: number;
    layout?: keyof typeof previewLayouts;
    columnRulers?: "all" | "sparse" | "none";
    rows?: readonly PaintedRow[];
    swatches?: Palette;
  } = {},
) {
  const {
    width, height, left, top, rowPitch, beadWidth, beadHeight, beadLetterSize, beadLetterBaseline,
    rowNumberSize, rowNumberBaseline, leftRowNumberX, rightRowNumberX,
    columnNumberSize, topRulerBaseline, bottomRulerBaseline, boldNumbers,
  } = previewLayouts[layout];
  const slotPitch = 10;
  const { stitchesAround, designRowCount } = legacyPilotPatternGeometry.dimensions;
  const shapes: string[] = [];
  function slotCenter(row: number, slot: number) {
    const index = row - 1;
    // Scale the verified default-view stagger and block drift to a 10-unit slot pitch.
    const drift = projection === "reference" ? Math.floor(index / 3) * 1.261 : 0;
    return left + (slot - firstSlot) * slotPitch + (index % 3) * 2.805 - drift;
  }

  const numberStyle = { bold: boldNumbers };
  function ruler(row: number, end: number, baseline: number) {
    if (columnRulers === "none") return;
    for (let slot = firstSlot; slot <= end; slot++) {
      const landmark = slot === firstSlot || slot === end || (slot % 5 === 0 && end - slot >= 4);
      if (columnRulers === "sparse" && !landmark) continue;
      shapes.push(label(String(slot), slotCenter(row, slot), baseline, columnNumberSize, ink, numberStyle));
    }
  }
  ruler(1, lastSlot, topRulerBaseline);
  ruler(designRowCount, Math.min(lastSlot, stitchesAround), bottomRulerBaseline);
  const beadRadius = layout === "elongated" ? 2.2 : 1.25;
  for (const { rowNumber, beads } of rows) {
    const y = top + (rowNumber - 1) * rowPitch;
    const numberY = y + rowNumberBaseline;
    shapes.push(label(String(rowNumber), leftRowNumberX, numberY, rowNumberSize, ink, numberStyle));
    if (rightRowNumberX !== undefined) {
      shapes.push(label(String(rowNumber), rightRowNumberX, numberY, rowNumberSize, ink, numberStyle));
    }
    for (const { slotNumber, color } of beads) {
      if (slotNumber < firstSlot || slotNumber > lastSlot) continue;
      const x = slotCenter(rowNumber, slotNumber);
      const { fill, text } = swatches[color];
      shapes.push(
        `<rect x="${round(x - beadWidth / 2)}" y="${round(y - beadHeight / 2)}" width="${beadWidth}" height="${beadHeight}" rx="${beadRadius}" fill="${fill}"/>`,
        label(color, x, y + beadLetterBaseline, beadLetterSize, text, { bold: true }),
      );
    }
  }
  const fullWidth = firstSlot === 1 && lastSlot === stitchesAround + 1;
  const title = fullWidth
    ? layout === "comparison" ? "Pilot Visual Preview" : "Pilot Visual Preview for a landscape reference sheet"
    : `Pilot Visual Preview, Slots ${firstSlot} to ${lastSlot}`;
  return svg(title, fullWidth ? width : 526, height, shapes);
}

function decreaseCues(slots: DesignRow["slots"]) {
  const cues: number[][] = [];
  for (let i = 1; i < slots.length - 1; i++) {
    if (slots[i].role !== "skipped-stitch" || slots[i - 1].role === "skipped-stitch") continue;
    const before = slots[i - 1].slotNumber;
    while (slots[i]?.role === "skipped-stitch") i++;
    if (i === slots.length) throw new Error("A taper gap must have a bead on each side.");
    const after = slots[i].slotNumber;
    const previous = cues.at(-1);
    // A shared boundary continues the same cue. Each physical bead appears once.
    if (previous?.at(-1) === before) {
      previous.push(after);
    } else {
      cues.push([before, after]);
    }
  }
  return new Map(cues.map(cue => [cue[0], cue]));
}

function chartGroups(row: PaintedRow) {
  const cues = decreaseCues(row.slots);
  const groups: ChartGroup[] = [];
  for (let i = 0; i < row.beads.length;) {
    const bead = row.beads[i];
    const cue = cues.get(bead.slotNumber);
    if (cue) {
      if (cue.some((slot, index) => row.beads[i + index]?.slotNumber !== slot)) {
        throw new Error(`Unexpected Indicator Bead order in Row ${row.rowNumber}`);
      }
      groups.push({ color: "D", count: cue.length, indicator: true });
      i += cue.length;
    } else {
      if (bead.indicator) throw new Error(`Missing cue in Row ${row.rowNumber}, Slot ${bead.slotNumber}`);
      const previous = groups.at(-1);
      if (previous && !previous.indicator && previous.color === bead.color) {
        previous.count++;
      } else {
        groups.push({ color: bead.color, count: 1, indicator: false });
      }
      i++;
    }
  }
  return groups;
}

function stringingChart() {
  const { width, labelGutter, groupRadius } = chartConfig;
  const { groupWidth, groupHeight, groupGap, rowGap, continuationGap, groupLabelFontSize } =
    defaultChartLayoutSettings;
  const margin = 12;
  const left = labelGutter + margin;
  const shapes = [
    label("Start here", left, 20, 15, ink, { anchor: "start" }),
    `<path d="M ${left + 72} 15 H 200 L 195 11 M 200 15 L 195 19" fill="none" stroke="${ink}" stroke-width="1.6"/>`,
  ];
  let y = 33;
  const section = paintedRows.slice(-legacyPilotPatternGeometry.dimensions.bottomDepth).reverse();
  for (const row of section) {
    let x = left;
    shapes.push(label(`Row ${row.rowNumber}`, left - 8, y + groupHeight / 2 + 5.6, 15, ink, { anchor: "end" }));
    for (const { color, count, indicator } of chartGroups(row)) {
      if (x + groupWidth > width - margin) {
        x = left;
        y += groupHeight + continuationGap;
      }
      const { fill, text } = palette[color];
      const letter = indicator ? "IB" : color;
      shapes.push(
        `<rect x="${x}" y="${y}" width="${groupWidth}" height="${groupHeight}" rx="${groupRadius}" fill="${fill}"/>`,
        label(`(${count})${letter}`, x + groupWidth / 2, y + groupHeight / 2 + 4.5, groupLabelFontSize, text, { bold: true }),
      );
      x += groupWidth + groupGap;
    }
    y += groupHeight + rowGap;
  }
  shapes.push(label("End here", left, y + 3, 15, ink, { anchor: "start" }));
  return svg("Tapered Stringing Chart with embedded IB labels", width, y + 12, shapes);
}

const files: Record<string, string> = {
  "pilot-visual-preview.svg": visualPreview("reference"),
  "pilot-visual-preview-normalized.svg": visualPreview("normalized"),
  "pilot-visual-preview-slots-01-48.svg": visualPreview("normalized", { firstSlot: 1, lastSlot: 48 }),
  "pilot-visual-preview-slots-49-96.svg": visualPreview("normalized", { firstSlot: 49, lastSlot: 96 }),
  "pilot-visual-preview-landscape.svg": visualPreview("normalized", { layout: "landscape" }),
  "pilot-visual-preview-elongated.svg": visualPreview("normalized", { layout: "elongated", columnRulers: "sparse" }),
  "tapered-stringing-chart-ib-embedded.svg": stringingChart(),
};
const starCentric = await loadStarCentric();
if (starCentric) {
  files["star-centric-landscape-sparse-columns.svg"] =
    visualPreview("normalized", { ...starCentric, layout: "elongated", columnRulers: "sparse" });
  files["star-centric-landscape-row-numbers.svg"] =
    visualPreview("normalized", { ...starCentric, layout: "elongated", columnRulers: "none" });
} else {
  console.log("Star-centric samples require the local docs/examples/star-with-colors.txt source export.");
}
mkdirSync(output, { recursive: true });
for (const [name, artwork] of Object.entries(files)) {
  const bytes = Buffer.byteLength(artwork);
  if (bytes >= 3_000_000) throw new Error(`${name} exceeds Canva's SVG upload limit`);
  writeFileSync(new URL(name, output), artwork);
  console.log(`${name} (${bytes.toLocaleString("en-US")} bytes)`);
}
