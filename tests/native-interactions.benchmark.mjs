import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cpus, release } from "node:os";
import { chromium } from "playwright-core";
import { beadCenter, createNativePainting, nativeColor, nativeHit, nativeSlot, startBrowserServer } from "./browser-helpers.mjs";

const viewport = { width: 1920, height: 1080 };
const measuredRuns = 3;
const warmupRuns = 1;

function summarizeFrames(frames) {
  const intervals = frames.slice(1).map((time, index) => time - frames[index]).sort((a, b) => a - b);
  const percentile = (fraction) => {
    const interval = intervals[Math.ceil(intervals.length * fraction) - 1];
    return interval === undefined ? null : Number(interval.toFixed(1));
  };
  return {
    frameIntervals: intervals.length,
    p50FrameMs: percentile(0.50),
    p95FrameMs: percentile(0.95),
    maxFrameMs: percentile(1),
  };
}

async function measureDrag(page, start, end, steps, { seamReadoutSelector, motif = false } = {}) {
  await page.mouse.move(...start);
  await page.evaluate(({ selector, motif }) => {
    const readout = selector ? document.querySelector(selector) : null;
    if (selector && !readout) throw new Error(`Seam Offset readout not found: ${selector}`);
    const preview = motif ? document.querySelector(".native-motif-preview") : null;
    delete window.interactionMeasurement;
    const offsets = new Set();
    const frames = [];
    let moves = 0;
    let previewFrames = 0;
    let releasedAt;
    document.addEventListener("pointerdown", () => {
      const startedAt = performance.now();
      const countMove = () => { moves += 1; };
      document.addEventListener("pointermove", countMove, { capture: true });
      document.addEventListener("pointerup", () => {
        releasedAt = performance.now();
        document.removeEventListener("pointermove", countMove, { capture: true });
      }, { once: true, capture: true });

      function sampleFrame(timestamp) {
        frames.push(timestamp);
        if (readout) offsets.add(readout.textContent);
        if (preview && !preview.hidden) previewFrames++;
        if (releasedAt === undefined) {
          requestAnimationFrame(sampleFrame);
        } else {
          window.interactionMeasurement = { frames, moves, durationMs: releasedAt - startedAt, observedOffsets: offsets.size, previewFrames };
        }
      }
      requestAnimationFrame(sampleFrame);
    }, { once: true, capture: true });
  }, { selector: seamReadoutSelector, motif });

  await page.mouse.down();
  await page.mouse.move(...end, { steps });
  await page.mouse.up();
  const measurement = await page.waitForFunction(() => window.interactionMeasurement);
  const { frames, moves, durationMs, observedOffsets, previewFrames } = await measurement.jsonValue();
  return {
    requestedMoves: steps,
    deliveredMoves: moves,
    durationMs: Number(durationMs.toFixed(1)),
    ...summarizeFrames(frames),
    ...(seamReadoutSelector ? { observedOffsets } : {}),
    ...(motif ? { previewFrames } : {}),
  };
}

async function measureClick(page, id, attribute, value, shift = false) {
  const slot = nativeSlot(page, id);
  await slot.scrollIntoViewIfNeeded();
  const point = await beadCenter(page, id);
  assert.equal(await nativeHit(page, point), id);
  await slot.evaluate((node, { attribute, value }) => {
    delete window.interactionClickMs;
    node.addEventListener("click", () => {
      const startedAt = performance.now();
      function sampleFrame() {
        if (node.getAttribute(attribute) === value) {
          window.interactionClickMs = performance.now() - startedAt;
        } else {
          requestAnimationFrame(sampleFrame);
        }
      }
      requestAnimationFrame(sampleFrame);
    }, { once: true, capture: true });
  }, { attribute, value });
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.click(...point);
  if (shift) await page.keyboard.up("Shift");
  const measurement = await page.waitForFunction(() =>
    window.interactionClickMs === undefined ? false : { elapsedMs: window.interactionClickMs });
  const { elapsedMs } = await measurement.jsonValue();
  return Number(elapsedMs.toFixed(1));
}

async function clickConnectedFill(page) {
  await page.getByRole("button", { name: "Fill connected area", exact: true }).click();
  const clickToFrameMs = await measureClick(page, "1:1", "aria-description", "Bead Letter B");
  const paintedPositions = await page.locator('[data-position-id][aria-description="Bead Letter B"]').count();
  assert.equal(paintedPositions, 3564);
  return { clickToFrameMs, paintedPositions };
}

async function paintLine(page, tool, id, expected) {
  await page.getByRole("button", { name: tool, exact: true }).click();
  const slot = nativeSlot(page, id);
  await slot.scrollIntoViewIfNeeded();
  const point = await beadCenter(page, id);
  assert.equal(await nativeHit(page, point), id);
  await slot.evaluate(node => {
    const selector = `[data-line-preview="${node.dataset.positionId}"]`;
    node.addEventListener("pointermove", () => {
      const startedAt = performance.now();
      function sampleFrame() {
        if (document.querySelector(selector)) {
          window.linePreviewMs = performance.now() - startedAt;
        } else {
          requestAnimationFrame(sampleFrame);
        }
      }
      requestAnimationFrame(sampleFrame);
    }, { capture: true, once: true });
  });
  await page.mouse.move(...point);
  const hoverToFrameMs = await (await page.waitForFunction(() => window.linePreviewMs)).jsonValue();
  const preview = await page.locator("[data-line-preview]").evaluateAll(nodes =>
    nodes.map(node => node.dataset.linePreview).sort());
  assert.deepEqual(preview, [...expected].sort());
  assert.equal(await nativeColor(page, id), "Unassigned");
  const clickToFrameMs = await measureClick(page, id, "aria-description", "Bead Letter B");
  await assertPaintedIds(page, expected);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await assertPaintedIds(page, []);
  return { hoverToFrameMs: Number(hoverToFrameMs.toFixed(1)), clickToFrameMs, paintedPositions: expected.length };
}

async function paintRow(page) {
  return paintLine(page, "Paint Row", "1:35", rectangle(1, 1, 1, 96));
}

async function paintColumn(page) {
  return paintLine(page, "Paint Column", "1:35", rectangle(1, 35, 34, 1));
}

async function measureMotif(page, seed, expectedCount, checkSelection) {
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await page.getByRole("group", { name: "Background Bead Letters" }).getByRole("checkbox", { name: "Bead Letter A" }).check();
  const selected = page.locator(".native-canvas button[aria-pressed=true]");
  const clickToFrameMs = await measureClick(page, seed, "aria-pressed", "true");
  assert.equal(await selected.count(), expectedCount);
  await checkSelection(selected);
  const shiftClickToFrameMs = await measureClick(page, seed, "aria-pressed", null, true);
  assert.equal(await selected.count(), 0);
  return { clickToFrameMs, shiftClickToFrameMs, selectedPositions: expectedCount };
}

async function selectSmallMotif(page) {
  for (const id of ["1:1", "1:96", "2:95"]) await nativeSlot(page, id).click();
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "1:2").click();
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  return measureMotif(page, "1:1", 3, async (selected) => {
    const actual = await selected.evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId));
    assert.deepEqual(actual.sort(), ["1:1", "1:96", "2:95"]);
  });
}

async function selectLargeMotif(page) {
  await page.getByRole("button", { name: "Fill all", exact: true }).click();
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "1:5").click();
  return measureMotif(page, "1:1", 3455, async (selected) => {
    assert.equal(await selected.and(page.locator('[data-position-id="1:5"], [data-position-id^="38:"], .native-indicator')).count(), 0);
    assert.equal(await selected.and(page.locator('[aria-description="Bead Letter B"]')).count(), 3455);
  });
}

function rectangle(top, left, height, width) {
  return Array.from({ length: height }, (_, row) =>
    Array.from({ length: width }, (_, column) => `${top + row}:${left + column}`)).flat();
}

async function restoreDragFixture(page, sources, overwritten) {
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download saved backup", exact: true }).click();
  const backup = JSON.parse(await readFile(await (await pending).path(), "utf8"));
  backup.pattern.name = "Motif drag benchmark";
  backup.pattern.paint = Object.fromEntries([...sources.map((id) => [id, "B"]), [overwritten, "A"]]);
  await page.getByRole("button", { name: "Restore a backup" }).click();
  await page.getByLabel("Editable Pattern backup", { exact: true }).setInputFiles({
    name: "motif-drag.pattern.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole("button", { name: "Restore Pattern", exact: true }).click();
  await page.getByRole("heading", { name: backup.pattern.name, exact: true }).waitFor();
}

async function dragMotifs(page, components, columns, duplicate = false) {
  const sources = components.flat();
  const landed = sources.map((id) => {
    const [row, column] = id.split(":").map(Number);
    return `${row}:${column + columns}`;
  });
  const overwritten = landed.at(-1);
  await restoreDragFixture(page, sources, overwritten);
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await page.getByRole("checkbox", { name: "Bead Letter A" }).check();
  await page.getByRole("combobox", { name: "Restore with" }).selectOption("");
  await nativeSlot(page, sources[0]).click();
  for (const component of components.slice(1)) {
    await nativeSlot(page, component[0]).click({ modifiers: ["Shift"] });
  }
  if (duplicate) await page.getByRole("button", { name: "Duplicate", exact: true }).click();
  const selected = page.locator(".native-canvas button[aria-pressed=true]");
  const ids = () => selected.evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId).sort());
  assert.deepEqual(await ids(), [...sources].sort());
  await nativeSlot(page, sources[0]).scrollIntoViewIfNeeded();
  const start = await beadCenter(page, sources[0]);
  const end = await beadCenter(page, landed[0]);
  const timing = await measureDrag(page, start, end, 45, { motif: true });

  assert.equal(timing.deliveredMoves, 45);
  assert.ok(timing.previewFrames > 0);
  assert.deepEqual(await ids(), [...landed].sort());
  await assertPaintedIds(page, duplicate ? [...sources, ...landed] : landed);
  assert.equal(await nativeColor(page, overwritten), "Bead Letter B");
  return { ...timing, selectedPositions: landed.length, overwrittenPositions: 1 };
}

function dragSmallMotif(page) {
  return dragMotifs(page, [["5:10", "5:11", "6:10"]], 45);
}

function dragLargeMotif(page) {
  return dragMotifs(page, [rectangle(5, 10, 24, 60)], 24);
}

function dragMultiSelectedMotifs(page) {
  return dragMotifs(page, [rectangle(5, 10, 10, 25), rectangle(17, 10, 10, 25)], 35, true);
}

async function paintWithPointer(page, id) {
  await nativeSlot(page, id).scrollIntoViewIfNeeded();
  const point = await beadCenter(page, id);
  assert.equal(await nativeHit(page, point), id);
  await page.mouse.click(...point);
  assert.equal(await nativeColor(page, id), "Bead Letter B");
}

async function assertPaintedIds(page, expected) {
  const positions = page.locator('[data-position-id][aria-description="Bead Letter B"]');
  const actual = await positions.evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId));
  assert.deepEqual(actual.sort(), [...expected].sort());
}

// Fixture facts from the corrected synthetic pilot. Keep the expected edit
// independent of the editor's linked color membership.
async function assertLinkedPaint(page, additionalIds = []) {
  const indicators = page.locator(".native-indicator[data-position-id]");
  const finalRow = page.locator('button[data-position-id^="38:"]');
  assert.equal(await indicators.count(), 44);
  assert.equal(await finalRow.count(), 72);
  const ids = await indicators.or(finalRow).evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId));
  assert.equal(ids.length, 108);
  await assertPaintedIds(page, [...new Set([...ids, ...additionalIds])]);
  return ids.length;
}

async function dragPaint(page) {
  await nativeSlot(page, "1:3").scrollIntoViewIfNeeded();
  const start = await beadCenter(page, "1:3");
  const end = await beadCenter(page, "1:93");
  const timing = await measureDrag(page, start, end, 45);

  await page.mouse.move(...await beadCenter(page, "1:94"));
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "1");
  const expected = Array.from({ length: 91 }, (_, index) => `1:${index + 3}`);
  await assertPaintedIds(page, expected);
  return { ...timing, paintedPositions: expected.length };
}

async function dragLinkedPaint(page) {
  await nativeSlot(page, "38:3").scrollIntoViewIfNeeded();
  const start = await beadCenter(page, "38:3");
  const end = await beadCenter(page, "38:31");
  const timing = await measureDrag(page, start, end, 28);
  return { ...timing, paintedPositions: await assertLinkedPaint(page) };
}

async function dragSeamOffset(page) {
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  await swatch.selectOption("A");
  await nativeSlot(page, "1:2").click();
  await swatch.selectOption("B");
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  await slider.scrollIntoViewIfNeeded();
  assert.equal(await slider.inputValue(), "0");
  const track = await slider.boundingBox();
  const y = track.y + track.height / 2;
  const timing = await measureDrag(page, [track.x + 8, y], [track.x + track.width - 8, y], 94,
    { seamReadoutSelector: ".native-view-controls > span" });

  assert.equal(await slider.inputValue(), "94");
  const wrapped = await nativeSlot(page, "1:2").boundingBox();
  const unwrapped = await nativeSlot(page, "1:95").boundingBox();
  assert.ok(Math.abs((wrapped.y - unwrapped.y) / wrapped.height - 1) < 0.01, "wrapped run moves down one band");
  assert.ok(Math.abs((wrapped.x - unwrapped.x) / wrapped.width - (2 + 1 / 3)) < 0.01,
    "display matches the accepted offset-94 geometry");
  assert.equal(await nativeColor(page, "1:2"), "Bead Letter A", "Seam Offset preserves existing paint");
  const targets = ["1:2", "1:95", "38:96"];
  for (const id of targets) await paintWithPointer(page, id);
  const linkedPositions = await assertLinkedPaint(page, targets);
  return { ...timing, finalOffset: 94, hitTargets: targets, linkedPositions };
}

async function runSample(browser, url, workload) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  try {
    await createNativePainting(page, url, "Synthetic interaction benchmark");
    await page.getByText(/95 stitches around · 38 Design Rows/).waitFor();
    const canvas = page.getByRole("region", { name: "Design canvas" });
    assert.equal(await canvas.locator("[data-position-id]").count(), 3624);
    assert.equal(await canvas.locator("button[data-position-id]").count(), 3564);
    assert.equal(await nativeColor(page, "38:96"), "Unassigned");
    assert.equal(await page.getByRole("combobox", { name: "Cell size" }).inputValue(), "standard");
    await page.evaluate(() => document.fonts.ready);
    return await workload(page);
  } finally {
    await page.close();
  }
}

const workloads = [
  dragPaint, dragLinkedPaint, dragSeamOffset, clickConnectedFill, paintRow, paintColumn, selectSmallMotif, selectLargeMotif,
  dragSmallMotif, dragLargeMotif, dragMultiSelectedMotifs,
];
const requestedWorkloads = process.argv.slice(2);
const unknownWorkloads = requestedWorkloads.filter((name) => !workloads.some((workload) => workload.name === name));
if (unknownWorkloads.length) {
  console.error(`Unknown benchmark workload(s): ${unknownWorkloads.join(", ")}. Available: ${workloads.map(({ name }) => name).join(", ")}.`);
  process.exit(1);
}
const selectedWorkloads = requestedWorkloads.length
  ? workloads.filter(({ name }) => requestedWorkloads.includes(name))
  : workloads;

for (const mode of ["development", "production"]) {
  const server = await startBrowserServer(mode);
  try {
    const browser = await chromium.launch();
    try {
      console.log(JSON.stringify({
        mode, viewport, deviceScaleFactor: 1, headless: true, warmupRuns, measuredRuns,
        chromium: browser.version(), node: process.version, os: `${process.platform} ${release()}`,
        arch: process.arch, cpu: cpus()[0]?.model, logicalCpus: cpus().length,
      }));
      for (const workload of selectedWorkloads) {
        for (let run = 1; run <= warmupRuns + measuredRuns; run++) {
          const sample = await runSample(browser, server.url, workload);
          if (run > warmupRuns) {
            console.log(JSON.stringify({ mode, workload: workload.name, run: run - warmupRuns, ...sample }));
          }
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
