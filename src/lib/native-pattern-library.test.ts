import { expect, test } from "vitest";
import type { NativePattern } from "../types/pattern";
import { deriveNativeArtwork } from "./native-artwork";
import { createPilotPattern, paintNativePosition, setNativeSwatch } from "./native-pattern";
import { parseNativeBackup, serializeNativeBackup } from "./native-pattern-library";
import { isLegacyPilotGeometry } from "./pilot-pattern-geometry";

const format = "bead-chart-generator:native-pattern";
const pattern = setNativeSwatch(createPilotPattern("Example"), "A", "#fa0");

test("version 2 backups round-trip the Terminal Bead with and without paint", () => {
  for (const painted of [pattern, paintNativePosition(pattern, "38:96", "A")]) {
    const json = serializeNativeBackup({ revision: "saved", version: 2, pattern: painted });
    const restored = parseNativeBackup(json);
    expect(JSON.parse(json).version).toBe(2);
    expect(restored.geometry).toEqual(painted.geometry);
    expect(restored.paint).toEqual(painted.paint);
  }
});

test("legacy backup eligibility uses exact geometry and the original marker", () => {
  const designRows = pattern.geometry.designRows.map((row) =>
    row.rowNumber === 38 ? { ...row, slots: row.slots.slice(0, 95) } : row);
  const { dimensions, firstRowMarkerId } = pattern.geometry;
  const legacy = parseNativeBackup(JSON.stringify({
    format, version: 1, pattern: { ...pattern, geometry: { dimensions, designRows, firstRowMarkerId } },
  }));
  expect(isLegacyPilotGeometry(legacy.geometry)).toBe(true);
  expect(deriveNativeArtwork(legacy).rows.flatMap(row => row.beads)).toHaveLength(3563);
  const other = { ...legacy, geometry: { ...legacy.geometry, firstRowMarkerId: "1:3" } } satisfies NativePattern;
  const backup = serializeNativeBackup({ revision: "saved", version: 1, pattern: other });
  expect(JSON.parse(backup).version).toBe(1);
  expect(isLegacyPilotGeometry(parseNativeBackup(backup).geometry)).toBe(false);
});

test("backups reject invalid Terminal Bead identity, placement and role", () => {
  const geometry = pattern.geometry;
  const backup = (version: number, geometry: NativePattern["geometry"]) =>
    JSON.stringify({ format, version, pattern: { ...pattern, geometry } });
  const terminal = geometry.terminalPlacement!;
  const designRows = geometry.designRows.map((row) => row.rowNumber === 38
    ? { ...row, slots: row.slots.map((slot) => slot.id === "38:96" ? { ...slot, role: "indicator-bead" as const } : slot) }
    : row);
  for (const malformed of [
    { ...geometry, terminalPlacement: undefined },
    { ...geometry, terminalPlacement: { ...terminal, latticeRow: 38 } },
    { ...geometry, terminalPlacement: { ...terminal, latticeSlot: 96 } },
    { ...geometry, terminalPlacement: { ...terminal, id: "37:96" as const } },
    { ...geometry, designRows },
  ]) expect(() => parseNativeBackup(backup(2, malformed))).toThrow("geometry is invalid");
  expect(() => parseNativeBackup(backup(1, geometry))).toThrow("geometry is invalid");
});
