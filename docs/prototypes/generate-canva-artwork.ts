import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import glyphs from "../../src/lib/chart-glyphs.generated.json" with { type: "json" };
import { chartConfig, defaultChartLayoutSettings } from "../../src/lib/chart-layout-settings.ts";
import { legacyPilotPatternGeometry, pilotPatternGeometry } from "../../src/lib/pilot-pattern-geometry.ts";

const output = new URL("../examples/canva-artwork/", import.meta.url);
const ink = "#192d2a";
const slotPitch = 10;
const staggerStep = 2.805;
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
type BeadFace = { width: number; height: number; radius: number; angle: number; shear?: number } | { points: string };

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
  correctedLandscape: {
    width: 996, height: 620, left: 22, top: 22, rowPitch: 15.1,
    beadWidth: 8.8, beadHeight: 7.2, beadLetterSize: 8.8, beadLetterBaseline: 3.15,
    rowNumberSize: 9.5, rowNumberBaseline: 3.4, leftRowNumberX: 9, rightRowNumberX: 985,
    columnNumberSize: 11, topRulerBaseline: 11, bottomRulerBaseline: 615, boldNumbers: true,
  },
} as const;

function visualPreview(
  projection: Projection,
  {
    firstSlot = 1, lastSlot = 96, layout = "comparison", columnRulers = "all",
    rows = paintedRows, swatches = palette, face, terminal, lattice,
  }: {
    firstSlot?: number;
    lastSlot?: number;
    layout?: keyof typeof previewLayouts;
    columnRulers?: "all" | "sparse" | "none";
    rows?: readonly PaintedRow[];
    swatches?: Palette;
    face?: BeadFace;
    lattice?: { pitch: number; stagger: number; outline: boolean };
    terminal?: typeof pilotPatternGeometry.terminalPlacement;
  } = {},
) {
  const {
    width, height, left, top: defaultTop, rowPitch: defaultPitch, beadWidth, beadHeight, beadLetterSize, beadLetterBaseline,
    rowNumberSize, rowNumberBaseline, leftRowNumberX, rightRowNumberX,
    columnNumberSize, topRulerBaseline, bottomRulerBaseline, boldNumbers,
  } = previewLayouts[layout];
  const rowPitch = lattice?.pitch ?? defaultPitch;
  const inset = lattice ? 19 * (defaultPitch - rowPitch) : 0;
  const top = defaultTop + inset;
  const { stitchesAround, designRowCount } = legacyPilotPatternGeometry.dimensions;
  const shapes: string[] = [];
  function slotCenter(row: number, slot: number) {
    const index = row - 1;
    // Scale the verified default-view stagger and block drift to a 10-unit slot pitch.
    const drift = projection === "reference" ? Math.floor(index / 3) * 1.261 : 0;
    return left + (slot - firstSlot) * slotPitch + (index % 3) * (lattice?.stagger ?? staggerStep) - drift;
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
  ruler(1, lastSlot, topRulerBaseline + inset);
  ruler(designRowCount, Math.min(lastSlot, stitchesAround), bottomRulerBaseline - inset);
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
      const isTerminal = terminal?.id === `${rowNumber}:${slotNumber}`;
      const x = slotCenter(isTerminal ? terminal.latticeRow : rowNumber, isTerminal ? terminal.latticeSlot : slotNumber);
      const beadY = isTerminal ? top + (terminal.latticeRow - 1) * rowPitch : y;
      const { fill, text } = swatches[color];
      let beadFace;
      if (face && "points" in face) {
        beadFace = `<polygon points="${face.points}" fill="${fill}" transform="translate(${round(x)} ${round(beadY)})"/>`;
      } else if (face) {
        const position = `translate(${round(x)} ${round(beadY)})`;
        const slant = face.shear === undefined ? `rotate(${face.angle})` : `skewX(${face.shear})`;
        const edge = lattice?.outline ? ` stroke="${ink}" stroke-width="0.2"` : "";
        beadFace = `<rect x="${-face.width / 2}" y="${-face.height / 2}" width="${face.width}" height="${face.height}" rx="${face.radius}" fill="${fill}"${edge} transform="${position} ${slant}"/>`;
      } else {
        beadFace = `<rect x="${round(x - beadWidth / 2)}" y="${round(beadY - beadHeight / 2)}" width="${beadWidth}" height="${beadHeight}" rx="${beadRadius}" fill="${fill}"/>`;
      }
      // Balance the A foot and B/D stems between the tilted sides without shrinking type.
      const letterOffset = lattice ? ({ A: -0.65, B: 0.28, D: 0.28 }[color] ?? 0) : 0;
      shapes.push(
        beadFace,
        label(color, x + letterOffset, beadY + beadLetterBaseline, beadLetterSize, text, { bold: true }),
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

function chartGroups(row: PaintedRow, indicatorColor = "D") {
  const cues = decreaseCues(row.slots);
  const groups: ChartGroup[] = [];
  for (let i = 0; i < row.beads.length;) {
    const bead = row.beads[i];
    const cue = cues.get(bead.slotNumber);
    if (cue) {
      if (cue.some((slot, index) => row.beads[i + index]?.slotNumber !== slot)) {
        throw new Error(`Unexpected Indicator Bead order in Row ${row.rowNumber}`);
      }
      groups.push({ color: indicatorColor, count: cue.length, indicator: true });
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

function stringingChart(
  rows = paintedRows,
  swatches = palette,
  indicatorColor = "D",
  finalRowStyle: "breakout" | "combined" = "breakout",
) {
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
  const section = rows.slice(-legacyPilotPatternGeometry.dimensions.bottomDepth).reverse();
  for (const row of section) {
    let x = left;
    shapes.push(label(`Row ${row.rowNumber}`, left - 8, y + groupHeight / 2 + 5.6, 15, ink, { anchor: "end" }));
    let groups = chartGroups(row, indicatorColor);
    if (finalRowStyle === "combined" && row === rows.at(-1)) {
      // Combine adjacent same-letter runs for presentation. Keep the ordered bead list.
      groups = [];
      for (const { color } of row.beads) {
        const previous = groups.at(-1);
        if (previous?.color === color) previous.count++;
        else groups.push({ color, count: 1, indicator: false });
      }
    }
    for (const { color, count, indicator } of groups) {
      if (x + groupWidth > width - margin) {
        x = left;
        y += groupHeight + continuationGap;
      }
      const { fill, text } = swatches[color];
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
  const title = finalRowStyle === "combined"
    ? "Tapered Stringing Chart with Row 38 combined"
    : "Tapered Stringing Chart with embedded IB labels";
  return svg(title, width, y + 12, shapes);
}

function writeFiles(directory: URL, files: Record<string, string>) {
  mkdirSync(directory, { recursive: true });
  for (const [name, artwork] of Object.entries(files)) {
    const bytes = Buffer.byteLength(artwork);
    if (bytes >= 3_000_000) throw new Error(`${name} exceeds the #41 SVG size budget`);
    writeFileSync(new URL(name, directory), artwork);
    console.log(`${name} (${bytes.toLocaleString("en-US")} bytes)`);
  }
}

const finishedBagVariants = [
  { id: "a", label: "Square ends, gentle lean", file: "a-gentle-lean.svg", width: 8.8, height: 13, angle: 12, shape: "sheared", chamfer: 0 },
  { id: "b", label: "Square ends, close packed", file: "b-close-packed.svg", width: 9.35, height: 14.2, angle: 20, shape: "sheared", chamfer: 0 },
  { id: "c", label: "Clipped corners, close packed", file: "c-clipped-corners.svg", width: 9.65, height: 14.65, angle: 24, shape: "sheared", chamfer: 0.55 },
  { id: "d", label: "Tilted ends", file: "d-tilted-ends.svg", width: 8.9, height: 12.8, angle: 22, shape: "rotated", chamfer: 0 },
] as const;

function angularBeadFace({ width, height, angle, shape, chamfer }: {
  width: number;
  height: number;
  angle: number;
  shape: "sheared" | "rotated";
  chamfer: number;
}): BeadFace {
  const radians = angle * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  // For sheared faces the horizontal side-to-side clearance is pitch minus width.
  // The rotated face is checked in its own axes against the neighboring centers.
  const overlapsNeighbor = shape === "sheared"
    ? width >= slotPitch || height >= previewLayouts.correctedLandscape.rowPitch
    : slotPitch * cosine <= width || [staggerStep, -2 * staggerStep].some(stagger => [-slotPitch, 0, slotPitch].some(offset => {
      const dx = stagger + offset;
      const dy = previewLayouts.correctedLandscape.rowPitch;
      return Math.abs(dx * cosine + dy * sine) <= width && Math.abs(-dx * sine + dy * cosine) <= height;
    }));
  if (overlapsNeighbor) throw new Error("Reduce the bead width or height to keep neighboring faces apart");
  const x = width / 2;
  const y = height / 2;
  const corners = chamfer
    ? [[-x + chamfer, -y], [x - chamfer, -y], [x, -y + chamfer], [x, y - chamfer],
      [x - chamfer, y], [-x + chamfer, y], [-x, y - chamfer], [-x, -y + chamfer]]
    : [[-x, -y], [x, -y], [x, y], [-x, y]];
  const points = corners.map(([px, py]) => {
    const [faceX, faceY] = shape === "rotated"
      ? [px * cosine - py * sine, px * sine + py * cosine]
      : [px - py * Math.tan(radians), py];
    return `${Number(faceX.toFixed(3))},${Number(faceY.toFixed(3))}`;
  });
  return { points: points.join(" ") };
}

// Throwaway round four. Compare three true rotations on the same landscape sheet.
// One third of a slot makes the reset (-2 steps) equivalent to +1 step modulo a slot.
const tiltedVariants = [
  { id: "a", label: "Designer", file: "a-designer.svg", pitch: 11.9, angle: 33, radius: 0, gap: 0.22 },
  { id: "b", label: "Compact", file: "b-compact.svg", pitch: 10.3, angle: 32.9, radius: 0, gap: 0.24 },
  { id: "c", label: "Soft corners", file: "c-rounded.svg", pitch: 11, angle: 31.2, radius: 0.75, gap: 0.12 },
];

async function compareIssue45Artwork(roundNumber: 1 | 2 | 3 | 4) {
  // Throwaway comparison. Use one corrected, complete Pattern for both kinds of artwork.
  const star = await loadStarCentric();
  const sourceRows = star?.rows ?? paintedRows;
  const swatches = star?.swatches ?? palette;
  const indicatorColor = star ? sourceRows.at(-1)!.beads.at(-1)!.color : "D";
  const rows = pilotPatternGeometry.designRows.map((row, index): PaintedRow => {
    const source = new Map(sourceRows[index].beads.map(bead => [bead.slotNumber, bead.color]));
    const beads = row.slots.flatMap(({ role, slotNumber }) => {
      if (role === "skipped-stitch") return [];
      const indicator = role === "indicator-bead";
      const color = indicator || row.rowNumber === 38 ? indicatorColor : source.get(slotNumber);
      if (!color || !swatches[color]) throw new Error(`Missing Swatch at ${row.rowNumber}:${slotNumber}`);
      return [{ slotNumber, color, indicator }];
    });
    return { ...row, beads };
  });
  if (rows.at(-1)?.beads.length !== 72 || rows.flatMap(row => row.beads).length !== 3564) {
    throw new Error("Unexpected corrected pilot bead counts");
  }

  const layout = previewLayouts.correctedLandscape;
  const args = process.argv.slice(2);
  function dimension(flag: string, fallback: number) {
    const value = args.find(arg => arg.startsWith(`${flag}=`))?.split("=")[1];
    return value === undefined ? fallback : Number(value);
  }
  const columnRulers = args.includes("--no-column-rulers") ? "none" : "sparse";
  const firstRound = [
    { id: "a", label: "Upright", file: "a-upright.svg", angle: 0 },
    { id: "b", label: "Subtle slant", file: "b-subtle-slant.svg", angle: -8 },
    { id: "c", label: "Pronounced slant", file: "c-pronounced-slant.svg", angle: -18 },
    { id: "d", label: "Rounded upright", file: "d-rounded-upright.svg", angle: 0 },
  ];
  const bagVariants = roundNumber === 3 ? finishedBagVariants.slice(1, 3) : finishedBagVariants;
  const variants = roundNumber === 4 ? tiltedVariants.map(variant => {
    const { angle, pitch, radius, gap } = variant;
    const stagger = slotPitch / 3;
    const radians = angle * Math.PI / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    // Project the horizontal neighbor onto the short axis and the lower-left
    // neighbor onto the long axis. Check both axes again after manual overrides.
    const width = dimension("--bead-width", round(slotPitch * cos - gap));
    const height = dimension("--bead-height", round(pitch * cos + 2 * stagger * sin - gap));
    const stroke = variant.id === "a" ? 0.2 : 0;
    if (!(width >= 8 && width + stroke < slotPitch * cos && height >= 10 && height < 15)) {
      throw new Error("Keep the upright letter inside the face and leave room between columns");
    }
    for (const dx of [-2 * stagger, stagger]) {
      if (Math.abs(dx * cos + pitch * sin) <= width + stroke && pitch * cos - dx * sin <= height + stroke) {
        throw new Error("Reduce dimensions to separate adjacent rows");
      }
    }
    return { ...variant, width, height, face: { width, height, angle, radius }, lattice: { pitch, stagger, outline: stroke > 0 } };
  }) : roundNumber !== 1 ? bagVariants.map(variant => {
    const width = dimension("--bead-width", variant.width);
    const height = dimension("--bead-height", variant.height);
    if (!(width >= 7 && width < 10 && height >= 7 && height < layout.rowPitch)) {
      throw new Error("Use a bead width from 7 up to 10 and height from 7 up to 15.1, excluding the upper limits");
    }
    if (roundNumber === 3) {
      return {
        ...variant,
        label: "Softened corners",
        file: `${variant.id}-softened.svg`,
        width,
        height,
        face: { width, height, radius: 0.8, angle: 0, shear: -variant.angle },
      };
    }
    return { ...variant, width, height, face: angularBeadFace({ ...variant, width, height }) };
  }) : firstRound.map(variant => {
    const width = dimension("--bead-width", layout.beadWidth);
    const height = dimension("--bead-height", layout.beadHeight);
    if (!(width >= 7 && width <= 10 && height >= 7 && height <= 12)) {
      throw new Error("Use a bead width of 7–10 and height of 7–12 for this comparison");
    }
    const radius = variant.id === "d" ? Math.min(width, height) / 2 : 1.25;
    const radians = Math.abs(variant.angle) * Math.PI / 180;
    const outerWidth = (width - 2 * radius) * Math.cos(radians) +
      (height - 2 * radius) * Math.sin(radians) + 2 * radius;
    if (outerWidth >= slotPitch) throw new Error("Reduce the bead width or height to keep the angled faces inside the slot pitch");
    return { ...variant, width, height, face: { width, height, angle: variant.angle, radius } };
  });
  const files = Object.fromEntries(variants.map(variant => [variant.file, visualPreview("normalized", {
    rows, swatches, layout: "correctedLandscape", columnRulers,
    face: variant.face, lattice: "lattice" in variant ? variant.lattice : undefined, terminal: pilotPatternGeometry.terminalPlacement,
  })]));
  if (roundNumber === 2) {
    files["row-38-broken-out.svg"] = stringingChart(rows, swatches, indicatorColor);
    files["row-38-combined.svg"] = stringingChart(rows, swatches, indicatorColor, "combined");
    files["compare-row-38.html"] = row38Comparison(indicatorColor);
  } else if (roundNumber === 1) {
    files["row-38-worksheet-candidate.svg"] = stringingChart(rows, swatches, indicatorColor);
  }
  const chartLink = {
    1: ' · <a href="row-38-worksheet-candidate.svg">Open tapered Worksheet candidate</a>',
    2: ' · <a href="compare-row-38.html">Compare Row 38 formats</a>',
    3: "",
    4: ' · <a href="../round-3/compare.html">Round 3</a> · <a href="../round-2/compare.html">Round 2</a> · <a href="../compare.html">Round 1</a>',
  }[roundNumber];
  const customSize = args.some(arg => arg.startsWith("--bead-width=") || arg.startsWith("--bead-height="));
  const artworkLink = roundNumber >= 3
    ? '<a id="download" target="_blank" rel="noopener">Open this SVG</a>'
    : '<a id="download" download>Download this SVG</a>';
  files["compare.html"] = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Visual Preview artwork comparison</title>
<style>
  body { font: 16px system-ui, sans-serif; color: #192d2a; margin: 24px; padding-bottom: 64px; }
  h1 { font-size: 1.25rem; }
  #art { display: block; width: min(100%, 10.4in); height: auto; }
  nav { position: fixed; bottom: 1rem; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: .7em; padding: .5em; border-radius: .5em; background: #192d2a; color: white; white-space: nowrap; }
  button { font: inherit; }
  @page { size: letter landscape; margin: .3in; }
  @media print { body { margin: 0; padding: 0; } header, nav { display: none; } #art { width: 10.4in; } }
</style>
<header>
  <h1>Visual Preview artwork comparison</h1>
  <p>${star ? "Star-centric, corrected pilot comparison copy" : "Synthetic pilot Pattern"} · 3,564 beads · 10.4-inch trial width on US Letter landscape</p>
  <p id="dimensions"></p>
  <p>${artworkLink}${chartLink}</p>
</header>
<img id="art" alt="">
<nav aria-label="Compare bead styles">
  <button id="previous" aria-label="Previous style">←</button>
  <span id="variant" aria-live="polite"></span>
  <button id="next" aria-label="Next style">→</button>
</nav>
<script>
  const variants = ${JSON.stringify(roundNumber === 4 ? variants : variants.map(({ id, label, file, angle, width, height }) => ({ id, label, file, angle, width, height })))};
  let current = Math.max(0, variants.findIndex(variant => variant.id === new URLSearchParams(location.search).get("variant")));
  const artwork = document.querySelector("#art");
  const download = document.querySelector("#download");
  const status = document.querySelector("#variant");
  function setVariant() {
    const {id, label, file, angle, width, height} = variants[current];
    artwork.src = download.href = file;
    artwork.alt = "Full Visual Preview, " + label;
    status.textContent = id.toUpperCase() + " · " + label + (angle ? " (" + Math.abs(angle) + "°)" : "");
    document.querySelector("#dimensions").textContent = "Bead width " + width + " · Bead height " + height + " · Column rulers ${columnRulers === "none" ? "off" : "on"}";
${roundNumber === 4 ? `    const {pitch, radius, gap} = variants[current];
    document.querySelector("#dimensions").textContent += " · Row pitch " + pitch + " · Stagger ⅓ slot · Radius " + radius${customSize ? "" : ' + " · Gap " + gap'};
` : ""}  }
  function change(step) {
    current = (current + step + variants.length) % variants.length;
    history.replaceState(null, "", "?variant=" + variants[current].id);
    setVariant();
  }
  document.querySelector("#previous").onclick = () => change(-1);
  document.querySelector("#next").onclick = () => change(1);
  document.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") change(-1);
    if (event.key === "ArrowRight") change(1);
  });
  setVariant();
</script>
</html>
`;
  const directory = roundNumber === 1 ? "issue-45/" : `issue-45/round-${roundNumber}/`;
  writeFiles(new URL(directory, output), files);
}

function row38Comparison(letter: string) {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Row 38 format comparison</title>
<style>
  body { font: 16px system-ui, sans-serif; color: #192d2a; margin: 24px; }
  main { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr)); gap: 2rem; }
  img { display: block; width: 100%; max-width: 776px; height: auto; }
</style>
<p><a href="compare.html">Compare Visual Preview styles</a></p>
<h1>Row 38 format comparison</h1>
<p>Start stringing at the beginning of Row 38. Start crocheting at the end of Row 35.</p>
<main>
  <section>
    <h2>Broken out</h2>
    <p>(31)${letter} → (4)IB → (32)${letter} → (4)IB → (1)${letter}.</p>
    <p><a href="row-38-broken-out.svg" download>Download broken-out SVG</a></p>
    <img src="row-38-broken-out.svg" alt="Rows 38 through 35, with both Indicator Bead boxes and the Terminal Bead box shown on Row 38">
  </section>
  <section>
    <h2>Combined</h2>
    <p>(72)${letter}.</p>
    <p><a href="row-38-combined.svg" download>Download combined SVG</a></p>
    <img src="row-38-combined.svg" alt="Rows 38 through 35, with Row 38 shown as one same-color box">
  </section>
</main>
<p>With the combined chart, use the accompanying Worksheet directions for both corners.</p>
</html>
`;
}

async function generateOriginalExperiment() {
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
  writeFiles(output, files);
}

if (process.argv.includes("--issue-45")) {
  const args = process.argv.slice(2);
  const roundNumber = args.includes("--round=4") ? 4 : args.includes("--round=3") ? 3 : args.includes("--round=2") ? 2 : 1;
  await compareIssue45Artwork(roundNumber);
} else {
  await generateOriginalExperiment();
}
