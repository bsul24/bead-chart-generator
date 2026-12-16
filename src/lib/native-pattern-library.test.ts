import { afterEach, expect, test, vi } from "vitest";
import type { NativePattern } from "../types/pattern";
import { deriveNativeArtwork } from "./native-artwork";
import { beginNativeSave, commitNativeEdit, createNativeEditingSession } from "./native-editing-session";
import { createPilotPattern, paintNativePosition, setNativeSwatch } from "./native-pattern";
import {
  parseNativeBackup, readNativeLibrary, saveNativePattern, serializeNativeBackup,
} from "./native-pattern-library";
import { isLegacyPilotGeometry, legacyPilotPatternGeometry } from "./pilot-pattern-geometry";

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

test("older backups receive fresh artwork defaults only when the entire field is absent", () => {
  const backup = JSON.parse(serializeNativeBackup({ revision: "saved", version: 2, pattern }));
  delete backup.pattern.artworkSettings;
  const restored = parseNativeBackup(JSON.stringify(backup));
  expect(restored.artworkSettings).toEqual({
    visualPreview: { beadWidth: 8.43364, beadHeight: 12.74252, showColumnRulers: true },
    row38Format: "combined",
    chartLayout: {
      groupWidth: 49, groupHeight: 33, groupLabelFontSize: 16, groupGap: 5,
      continuationGap: 5, rowGap: 17, margin: 6,
    },
    sectionSettings: { rowsPerSection: 7, mergeFinalPartialSection: true },
  });
  expect(restored.artworkSettings).not.toBe(pattern.artworkSettings);
  for (const invalid of [null, {}, false, []]) {
    backup.pattern.artworkSettings = invalid;
    expect(() => parseNativeBackup(JSON.stringify(backup))).toThrow("artwork settings");
  }
});

test("backups preserve independent dimensions and reject settings outside the round-four C and chart limits", () => {
  const settings = pattern.artworkSettings;
  const backup = (artworkSettings: unknown) =>
    JSON.stringify({ format, version: 2, pattern: { ...pattern, artworkSettings } });

  const customized = {
    ...settings,
    row38Format: "broken-out",
    chartLayout: { ...settings.chartLayout, groupWidth: 63, groupLabelFontSize: 18 },
    sectionSettings: { rowsPerSection: 4, mergeFinalPartialSection: false },
  };
  for (const dimensions of [{ beadWidth: 8.1 }, { beadHeight: 12 }]) {
    const artworkSettings = {
      ...customized, visualPreview: { ...settings.visualPreview, showColumnRulers: false, ...dimensions },
    };
    expect(parseNativeBackup(backup(artworkSettings)).artworkSettings).toEqual(artworkSettings);
  }
  for (const change of [
    { beadWidth: 7.99 }, { beadWidth: 8.56 }, { beadHeight: 9.99 },
    { beadHeight: 13 }, { beadHeight: "12" }, { beadHeight: undefined }, { showColumnRulers: 0 },
  ]) {
    expect(() => parseNativeBackup(backup({
      ...customized, visualPreview: { ...settings.visualPreview, ...change },
    }))).toThrow("invalid Visual Preview");
  }
  for (const change of [
    { row38Format: "separate" },
    { chartLayout: { ...settings.chartLayout, groupWidth: 29 } },
    { chartLayout: { ...settings.chartLayout, margin: 6.5 } },
    { chartLayout: { ...settings.chartLayout, groupWidth: 703, margin: 20 } },
    { chartLayout: { ...settings.chartLayout, rowGap: 5, continuationGap: 5 } },
    { sectionSettings: { rowsPerSection: 0, mergeFinalPartialSection: true } },
    { sectionSettings: { rowsPerSection: 3.5, mergeFinalPartialSection: true } },
    { sectionSettings: { rowsPerSection: 7, mergeFinalPartialSection: "yes" } },
  ]) expect(() => parseNativeBackup(backup({ ...customized, ...change }))).toThrow("artwork settings");
});


function stubNativeLibraryStorage(initial: string | null = null) {
  let stored = initial;
  const write = vi.fn((_key: string, value: string) => { stored = value; });
  vi.stubGlobal("window", { localStorage: { getItem: () => stored, setItem: write } });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, update: () => unknown) => update() } });
  return { write, load: (value: string | null) => { stored = value; } };
}

afterEach(() => vi.unstubAllGlobals());

test("old library records load with defaults and invalid records protect the stored library", async () => {
  const legacy = { ...pattern, name: "Legacy", geometry: legacyPilotPatternGeometry };
  const older = [
    { revision: "one", version: 1, pattern: { ...legacy, artworkSettings: undefined } },
    { revision: "two", version: 2, pattern: { ...pattern, artworkSettings: undefined } },
  ];
  const storage = stubNativeLibraryStorage(JSON.stringify({ version: 1, patterns: [older[0]] }));
  expect(readNativeLibrary()[0].pattern.artworkSettings).toEqual(pattern.artworkSettings);
  expect(storage.write).not.toHaveBeenCalled();
  storage.load(JSON.stringify({ version: 2, patterns: older }));
  const [oldLegacy, oldCurrent] = readNativeLibrary();
  expect(oldLegacy.pattern.artworkSettings).toEqual(pattern.artworkSettings);
  expect(oldCurrent.pattern.artworkSettings).toEqual(pattern.artworkSettings);
  expect(oldLegacy.pattern.artworkSettings.visualPreview).not.toBe(oldCurrent.pattern.artworkSettings.visualPreview);

  const corrupt = { ...older[1], pattern: { ...pattern, artworkSettings: null } };
  storage.load(JSON.stringify({ version: 2, patterns: [older[0], corrupt] }));
  expect(() => readNativeLibrary()).toThrow("artwork settings");
  await expect(saveNativePattern(createPilotPattern("New"))).rejects.toThrow("artwork settings");
  expect(storage.write).not.toHaveBeenCalled();
});

test("a settings-only save round-trips, and saving changes to a copy leaves its source intact", async () => {
  stubNativeLibraryStorage();
  const { saved: original } = await saveNativePattern(pattern);
  const opened = createNativeEditingSession(1, original.pattern, original);
  const applied = commitNativeEdit(opened, (current) => ({
    ...current,
    artworkSettings: {
      ...current.artworkSettings,
      row38Format: "broken-out",
      sectionSettings: { rowsPerSection: 4, mergeFinalPartialSection: false },
    },
  }));
  const [, request] = beginNativeSave(applied);
  await saveNativePattern(request.pattern, { replace: request.replace });
  const [source] = readNativeLibrary();
  expect(source.pattern.artworkSettings).toEqual(applied.pattern.artworkSettings);
  expect(source.revision).not.toBe(original.revision);

  const { saved: copy } = await saveNativePattern(source.pattern, { copy: true });
  expect(copy.pattern.artworkSettings).toEqual(source.pattern.artworkSettings);
  expect(copy.pattern.artworkSettings.visualPreview).not.toBe(source.pattern.artworkSettings.visualPreview);
  const changedSettings = {
    ...copy.pattern.artworkSettings,
    visualPreview: { beadWidth: 8.1, beadHeight: 12.4, showColumnRulers: false },
  };
  await saveNativePattern({ ...copy.pattern, artworkSettings: changedSettings }, { replace: copy });
  const [readSource, readCopy] = readNativeLibrary();
  expect(readSource.revision).toBe(source.revision);
  expect(readSource.pattern.artworkSettings).toEqual(source.pattern.artworkSettings);
  expect(readCopy.pattern.artworkSettings).toEqual(changedSettings);
});

test("unchanged Save verifies the revision without rewriting, and detects a deleted Pattern", async () => {
  const storage = stubNativeLibraryStorage();
  const { saved } = await saveNativePattern(pattern);
  const verify = () => saveNativePattern(saved.pattern, { replace: saved, verifyOnly: true });
  expect((await verify()).saved).toBe(saved);
  expect(storage.write).toHaveBeenCalledTimes(1);
  storage.load(null);
  await expect(verify()).rejects.toThrow("changed");
  expect(storage.write).toHaveBeenCalledTimes(1);
});
