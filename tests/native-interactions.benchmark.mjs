import assert from "node:assert/strict";
import { cpus, release } from "node:os";
import { chromium } from "playwright-core";
import { beadCenter, createNativePainting, nativeColor, nativeSlot, startBrowserServer } from "./browser-helpers.mjs";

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

async function measureDrag(page, start, end, steps, seamReadoutSelector) {
  await page.mouse.move(...start);
  await page.evaluate((selector) => {
    const readout = selector ? document.querySelector(selector) : null;
    if (selector && !readout) throw new Error(`Seam Offset readout not found: ${selector}`);
    delete window.interactionMeasurement;
    const offsets = new Set();
    const frames = [];
    let moves = 0;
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
        if (releasedAt === undefined) {
          requestAnimationFrame(sampleFrame);
        } else {
          window.interactionMeasurement = { frames, moves, durationMs: releasedAt - startedAt, observedOffsets: offsets.size };
        }
      }
      requestAnimationFrame(sampleFrame);
    }, { once: true, capture: true });
  }, seamReadoutSelector);

  await page.mouse.down();
  await page.mouse.move(...end, { steps });
  await page.mouse.up();
  const measurement = await page.waitForFunction(() => window.interactionMeasurement);
  const { frames, moves, durationMs, observedOffsets } = await measurement.jsonValue();
  return {
    requestedMoves: steps,
    deliveredMoves: moves,
    durationMs: Number(durationMs.toFixed(1)),
    ...summarizeFrames(frames),
    ...(seamReadoutSelector ? { observedOffsets } : {}),
  };
}

async function paintWithPointer(page, id) {
  await nativeSlot(page, id).scrollIntoViewIfNeeded();
  const point = await beadCenter(page, id);
  assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.dataset.positionId, point), id);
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
    ".native-view-controls > span");

  assert.equal(await slider.inputValue(), "94");
  const wrapped = await nativeSlot(page, "1:2").boundingBox();
  const unwrapped = await nativeSlot(page, "1:95").boundingBox();
  assert.ok(Math.abs((wrapped.y - unwrapped.y) / wrapped.height - 1) < 0.01, "wrapped run moves down one band");
  assert.ok(Math.abs((wrapped.x - unwrapped.x) / wrapped.width - (2 + 4.8 / 16.55)) < 0.01,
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
      for (const workload of [dragPaint, dragLinkedPaint, dragSeamOffset]) {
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
