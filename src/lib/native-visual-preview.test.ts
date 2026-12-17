import { expect, test } from "vitest";
import { deriveNativeArtwork } from "./native-artwork";
import { readNativeArtworkSettings } from "./native-artwork-settings";
import { createPilotPattern, fillNativePattern, setNativeSwatch } from "./native-pattern";
import { legacyPilotPatternGeometry } from "./pilot-pattern-geometry";
import { nativeBandPitch, projectNativeDesign } from "./native-spatial-map";
import { renderNativeVisualPreviewSvg } from "./native-visual-preview";

const filled = fillNativePattern(setNativeSwatch(createPilotPattern("Synthetic"), "A", "#123"), "A");
const settings = filled.artworkSettings.visualPreview;

test("round-four C preserves every physical identity in order, including the Terminal Bead below Row 38", () => {
  const artwork = deriveNativeArtwork(filled);
  const svg = renderNativeVisualPreviewSvg(artwork, settings);
  expect(svg).toContain('viewBox="0 0 996 620"');
  const faces = [...svg.matchAll(/<rect data-position-id="([^"]+)"[^>]+>/g)];
  expect(faces).toHaveLength(3564);
  expect(faces.map(match => match[1])).toEqual(artwork.rows.flatMap(row => row.beads.map(bead => bead.id)));
  expect(faces[0][0]).toContain('width="8.43364" height="12.74252" rx="0.75" fill="#112233"');
  expect(faces[0][0]).toContain('translate(22 99.9) rotate(31.2)');
  expect(faces.at(-1)?.[0]).toMatch(/translate\(968\.6666\d+ 517\.9\) rotate\(31\.2\)/);
  expect(svg.match(/href="#glyph-A"/g)).toHaveLength(3564);
});

test("independent face dimensions use the same fit limits for applied settings and SVG", () => {
  const artwork = deriveNativeArtwork(filled);
  for (const override of [{ beadWidth: 8 }, { beadHeight: 10 }, { beadWidth: 8.54951, beadHeight: 12.86252 }]) {
    const visualPreview = { ...settings, ...override };
    const applied = readNativeArtworkSettings({ ...filled.artworkSettings, visualPreview });
    const svg = renderNativeVisualPreviewSvg(artwork, applied.visualPreview);
    expect(svg).toContain(`width="${visualPreview.beadWidth}" height="${visualPreview.beadHeight}"`);
  }
  for (const override of [{ beadWidth: 7.99 }, { beadHeight: 9.99 }, { beadWidth: 8.54952 }, { beadHeight: 12.86253 }]) {
    const visualPreview = { ...settings, ...override };
    expect(() => readNativeArtworkSettings({ ...filled.artworkSettings, visualPreview })).toThrow(/Visual Preview/);
    expect(() => renderNativeVisualPreviewSvg(artwork, visualPreview)).toThrow(/Visual Preview/);
  }
});

test("sparse rulers stop at 96 above and 95 below, with bilateral Design Row numbers even when hidden", () => {
  const artwork = deriveNativeArtwork(filled);
  function numbers(showColumnRulers: boolean) {
    const svg = renderNativeVisualPreviewSvg(artwork, { ...settings, showColumnRulers });
    return [...svg.matchAll(/<g fill="#192d2a" transform="translate\(([^ ]+) ([^)]+)\)[^>]*>([^]*?)<\/g>/g)]
      .map(([, x, y, paths]) => ({
        x: Number(x), y: Number(y), value: [...paths.matchAll(/#glyph-(\d)/g)].map(match => match[1]).join(""),
      }));
  }
  const rows = numbers(false);
  expect(rows).toHaveLength(76);
  expect(rows.map(number => number.value)).toEqual(artwork.rows.flatMap(row => [String(row.rowNumber), String(row.rowNumber)]));
  expect(rows.every(({ x }, index) => index % 2 ? x > 979 : x < 9)).toBe(true);
  const enabled = numbers(true);
  expect(enabled.slice(40)).toEqual(rows);
  const sparse = ["1", "5", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55", "60", "65", "70", "75", "80", "85", "90"];
  expect(enabled.filter(n => n.y === 88.9).map(n => n.value)).toEqual([...sparse, "96"]);
  expect(enabled.filter(n => n.y === 537.1).map(n => n.value)).toEqual([...sparse, "95"]);
});

test("an unassigned Terminal Bead has a visible placeholder and no letter, while Skipped Stitches stay empty", () => {
  const paint = { ...filled.paint };
  delete paint["38:96"];
  const svg = renderNativeVisualPreviewSvg(deriveNativeArtwork({ ...filled, paint }), settings);
  expect(svg.match(/<rect /g)).toHaveLength(3564);
  expect(svg).not.toContain('data-position-id="38:94"');
  expect(svg.match(/href="#glyph-A"/g)).toHaveLength(3563);
  expect(svg.match(/<rect data-position-id="38:96"[^>]+>/)?.[0]).toContain('fill="#dbe5df"');
});

test("rejects a Pattern that would put beads outside the landscape frame", () => {
  const artwork = deriveNativeArtwork(filled);
  const row = artwork.rows[0];
  for (const override of [{ latticeSlot: 100 }, { latticeRow: 50 }]) {
    const outside = { ...row.beads[0], ...override };
    const rows = [{ ...row, positions: [outside], beads: [outside] }];
    expect(() => renderNativeVisualPreviewSvg({ ...artwork, rows }, settings)).toThrow(/frame/);
  }
});

test("mixed Swatches and the approved optical offsets survive Seam Offset changes", () => {
  const pattern = {
    ...filled,
    swatches: { A: "#112233", B: "#ffffff", C: "#000000", D: "#ffeeaa" },
    paint: { ...filled.paint, "1:2": "B", "1:3": "C", "1:4": "D", "38:96": "C" },
  };
  const svg = renderNativeVisualPreviewSvg(deriveNativeArtwork(pattern), settings);
  const first = svg.slice(svg.indexOf("<rect"), svg.indexOf('data-position-id="1:5"'));
  expect([...first.matchAll(/<g fill="([^"]+)" transform="translate\(([^)]+)\)/g)].map(m => m.slice(1))).toEqual([
    ["#fff", "18.39375 103.05"], ["#000", "29.47199 103.05"],
    ["#fff", "39.12109 103.05"], ["#000", "49.42043 103.05"],
  ]);
  const terminal = svg.slice(svg.lastIndexOf("<rect"));
  expect(terminal).toContain('fill="#000000"');
  expect(terminal).toContain('href="#glyph-C"');
  for (const offset of [1, 47, 94]) {
    expect(projectNativeDesign(pattern.geometry, offset).bands[0].slots[0].id).toBe(`1:${offset + 1}`);
    expect(renderNativeVisualPreviewSvg(deriveNativeArtwork(pattern), settings) === svg).toBe(true);
  }
});

test("trailing Skipped Stitches cannot push a ruler endpoint outside the frame", () => {
  const dimensions = { ...legacyPilotPatternGeometry.dimensions, stitchesAround: 100 };
  const designRows = legacyPilotPatternGeometry.designRows.map(row => {
    const slots = [...row.slots];
    while (slots.length < 100) {
      const slotNumber = slots.length + 1;
      slots.push({ id: `${row.rowNumber}:${slotNumber}`, role: "skipped-stitch", slotNumber });
    }
    return { ...row, slots };
  });
  const geometry = { ...legacyPilotPatternGeometry, dimensions, designRows };
  const artwork = deriveNativeArtwork({ ...createPilotPattern("Wide taper"), geometry });
  expect(() => renderNativeVisualPreviewSvg(artwork, settings)).toThrow(/frame/);
});

test("every physical Designer center at zero Seam Offset matches the default Visual Preview", () => {
  const svg = renderNativeVisualPreviewSvg(deriveNativeArtwork(filled), settings);
  const centers = new Map<string, number[]>();
  for (const [, id, x, y] of svg.matchAll(/<rect data-position-id="([^"]+)"[^>]+translate\((\S+) ([^)]+)\)/g)) {
    centers.set(id, [Number(x), Number(y)]);
  }
  expect(centers.size).toBe(3564);
  for (const { index, slots } of projectNativeDesign(filled.geometry).bands) {
    for (const slot of slots) {
      if (slot.role === "skipped-stitch") continue;
      const center = centers.get(slot.id);
      expect(center?.[0], slot.id).toBeCloseTo(22 + slot.x * 10, 11);
      expect(center?.[1], slot.id).toBeCloseTo(99.9 + index * nativeBandPitch * 10, 11);
      centers.delete(slot.id);
    }
  }
  expect(centers.size).toBe(0);
});
