import { describe, expect, test } from "vitest";
import { defaultChartLayoutSettings } from "./chart-layout-settings";
import source from "./fixtures/reordered-original-swatches.txt?raw";
import { restoreDraft, serializeDraft } from "./workspace-draft";

const record = {
  version: 1,
  source: "Unfinished correction",
  rejected: false,
  accepted: {
    source,
    swatches: { A: " #aBc ", B: "invalid", C: "" },
    outlines: { "r1-g1": "#aa2200" },
    indicatorBeadLetter: "B",
  },
  grouping: { rowsPerSection: 2, mergeFinalPartialSection: false },
  layout: { groupWidth: 60, groupHeight: 34, groupLabelFontSize: 17, groupGap: 6, continuationGap: 7, rowGap: 20, margin: 8 },
};

describe("workspace draft", () => {
  test("reconstructs the accepted Pattern and round trips the raw customizations and pending paste", () => {
    const draft = restoreDraft(JSON.stringify(record));
    expect(draft).toMatchObject({
      source: record.source,
      lastImport: {
        pattern: { name: "Palette Sample", colors: { A: " #aBc ", B: "invalid", C: "" } },
        indicatorBeadLetter: "B",
      },
      outlines: { "r1-g1": "#aa2200" },
    });
    expect(draft.error).toBeUndefined();
    expect(JSON.parse(serializeDraft(draft))).toEqual(record);
  });

  test("restores a rejected first import with default Chart Layout Settings when the saved layout is absent", () => {
    const draft = restoreDraft(JSON.stringify({ ...record, rejected: true, accepted: undefined, layout: undefined }));
    expect(draft).toMatchObject({
      source: "Unfinished correction",
      lastImport: undefined,
      outlines: {},
      layout: { preferred: defaultChartLayoutSettings },
    });
    expect(draft.error).toMatch(/Design Info/i);
  });

  test("rebuilds layout recovery while retaining the preferred Chart Layout Settings", () => {
    const layout = { ...defaultChartLayoutSettings, groupWidth: 30 };
    const draft = restoreDraft(JSON.stringify({ ...record, layout }));
    expect(draft.layout).toMatchObject({ preferred: layout, recovery: { kind: "suggestion" } });
    expect(JSON.parse(serializeDraft(draft)).layout).toEqual(layout);
  });

  test.each([
    ["unsupported version", { version: 2 }],
    ["invalid paste", { source: null }],
    ["invalid rejection marker", { rejected: "true" }],
    ["unparseable accepted source", { accepted: { ...record.accepted, source: "" } }],
    ["invalid raw Swatch type", { accepted: { ...record.accepted, swatches: { A: 123 } } }],
    ["unknown Swatch letter", { accepted: { ...record.accepted, swatches: { D: "#fff" } } }],
    ["unknown Outline position", { accepted: { ...record.accepted, outlines: { "r1-g9": "#fff" } } }],
    ["invalid Outline color", { accepted: { ...record.accepted, outlines: { "r1-g1": "invalid" } } }],
    ["unknown Indicator Bead Letter", { accepted: { ...record.accepted, indicatorBeadLetter: "D" } }],
    ["invalid grouping", { grouping: { ...record.grouping, rowsPerSection: 0 } }],
    ["invalid layout field", { layout: { ...record.layout, margin: -1 } }],
  ])("rejects a record with %s", (_description, overrides) => {
    expect(() => restoreDraft(JSON.stringify({ ...record, ...overrides }))).toThrow();
  });
});
