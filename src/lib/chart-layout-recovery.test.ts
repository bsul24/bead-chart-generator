import { expect, test } from "vitest";
import { getPatternLabelConstraints } from "./chart-layout";
import { resolveChartLayout } from "./chart-layout-recovery";
import { defaultChartLayoutSettings } from "./chart-layout-settings";

function constraintsFor(count: number) {
  return getPatternLabelConstraints([{ number: 8, groups: [{ id: "r8-g1", count, color: "W" }] }]);
}

test("suggests the closest font size at the preferred dimensions and retains the preferred choice", () => {
  const preferred = { ...defaultChartLayoutSettings, groupGap: 12 };

  expect(resolveChartLayout(preferred, constraintsFor(999))).toEqual({
    preferred,
    recovery: { kind: "suggestion", settings: { ...preferred, groupLabelFontSize: 12 } },
  });
});

test("widens groups enough for the largest supported count while retaining the preferred size", () => {
  const preferred = { ...defaultChartLayoutSettings, groupLabelFontSize: 15, groupGap: 12 };
  const constraints = constraintsFor(Number.MAX_SAFE_INTEGER);

  expect(resolveChartLayout(preferred, constraints)).toEqual({
    preferred,
    recovery: { kind: "suggestion", settings: { ...preferred, groupWidth: 170 } },
  });
});

test("returns to the preferred settings automatically when they fit a later import", () => {
  const preferred = { ...defaultChartLayoutSettings, groupGap: 12 };
  const pending = resolveChartLayout(preferred, constraintsFor(999));

  expect(resolveChartLayout(pending.preferred, constraintsFor(9))).toEqual({ preferred });
});

test("retains the prior choice when Reset needs a temporary suggestion", () => {
  const preferred = { ...defaultChartLayoutSettings, groupWidth: 200, groupGap: 7 };
  const constraints = constraintsFor(Number.MAX_SAFE_INTEGER);

  expect(resolveChartLayout(preferred, constraints, defaultChartLayoutSettings)).toEqual({
    preferred,
    recovery: { kind: "suggestion", settings: { ...defaultChartLayoutSettings, groupWidth: 149 } },
  });
  expect(resolveChartLayout(preferred, constraintsFor(1), defaultChartLayoutSettings))
    .toEqual({ preferred: defaultChartLayoutSettings });
});

test("preserves the outer margin when a wider group can fit at a smaller readable size", () => {
  const preferred = { ...defaultChartLayoutSettings, margin: 294 };
  expect(resolveChartLayout(preferred, constraintsFor(Number.MAX_SAFE_INTEGER))).toEqual({
    preferred,
    recovery: { kind: "suggestion", settings: { ...preferred, groupWidth: 116, groupLabelFontSize: 10 } },
  });
});

test("identifies the limiting label and margin when no readable label fits the available width", () => {
  const preferred = { ...defaultChartLayoutSettings, margin: 299 };
  expect(resolveChartLayout(preferred, constraintsFor(Number.MAX_SAFE_INTEGER))).toEqual({
    preferred,
    recovery: {
      kind: "conflict",
      message: expect.stringMatching(/\(9007199254740991\)W in Crochet Row 8.*Reduce the outer margin/),
    },
  });
});
