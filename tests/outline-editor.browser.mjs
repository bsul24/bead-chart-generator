import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";
import { createServer } from "vite";

let server;
let browser;
let url;

before(async () => {
  server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false } });
  await server.listen();
  url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openPattern(t, rows = ["2A 2A"], viewport = { width: 1366, height: 768 }, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(url);
  const source = [
    "Download PDF", "Synthetic Outline editor", "Design Info", `Height: ${rows.length} rows`, "Instructions",
    ...rows.flatMap((groups, index) => [`Section ${index + 1}`, groups]),
  ].join("\n");
  await page.getByLabel("Bead-n-String webpage text").fill(source);
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
  return page;
}

const group = (page, position, row = 1) => page.getByRole("button", {
  name: `Crochet Row ${row}, Bead Group ${position}, (2)A`,
  exact: true,
});
const editor = (page) => page.getByRole("form", { name: "Edit Bead Group Outline" });
const input = (page) => page.getByRole("textbox", { name: "Outline color" });
const artwork = (page) => page.locator(".chart-preview svg").evaluateAll((charts) => charts.map((chart) => chart.outerHTML));
const stroke = (page, color) => page.locator(`.chart-preview svg rect[stroke="${color}"]`);
const marker = (page) => page.locator(".bead-group-selection-marker");
const isFocused = (locator) => locator.evaluate((node) => node === document.activeElement);
const hasFocusRing = (locator) => locator.evaluate((node) => node.matches(":focus-visible"));

async function assertClosed(page) {
  assert.equal(await editor(page).count(), 0);
  assert.equal(await page.getByRole("button", { pressed: true }).count(), 0);
  assert.equal(await marker(page).count(), 0);
  assert.ok(await page.getByText("Select a Bead Group in a Chart Preview to edit its Outline.").isVisible());
}

test("pointer editing applies, switches, cancels, toggles off, and removes independently", async (t) => {
  const page = await openPattern(t);
  const first = group(page, 1);
  const second = group(page, 2);
  await first.click();
  await input(page).fill("#a20");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();
  await assertClosed(page);
  assert.equal(await stroke(page, "#aa2200").count(), 1);
  assert.ok(await isFocused(first));
  await first.hover();
  assert.equal(await first.evaluate((node) => getComputedStyle(node).outlineStyle), "none");

  const applied = await artwork(page);
  await first.click();
  assert.ok(await marker(page).isVisible());
  assert.deepEqual(await artwork(page), applied);
  await input(page).fill("#abc123");
  await second.click();
  assert.equal(await first.getAttribute("aria-pressed"), "false");
  assert.equal(await second.getAttribute("aria-pressed"), "true");
  assert.equal(await input(page).inputValue(), "");
  await input(page).fill("#555555");
  await second.click();
  await assertClosed(page);
  assert.deepEqual(await artwork(page), applied);

  await first.click();
  assert.equal(await input(page).inputValue(), "#aa2200");
  await input(page).fill("#111111");
  await editor(page).getByRole("button", { name: "Cancel", exact: true }).click();
  await assertClosed(page);
  assert.deepEqual(await artwork(page), applied);
  await first.click();
  await editor(page).getByRole("button", { name: "Remove Outline" }).click();
  await assertClosed(page);
  assert.equal(await stroke(page, "#aa2200").count(), 0);
  assert.ok(await isFocused(first));
});

test("keyboard editing keeps invalid input active and restores visible focus after Escape or Apply", async (t) => {
  const page = await openPattern(t);
  const first = group(page, 1);
  const second = group(page, 2);
  await page.getByRole("region", { name: "Preview of Stringing Section 1" }).focus();
  await page.keyboard.press("Tab");
  assert.ok(await isFocused(first));
  assert.ok(await hasFocusRing(first));
  await assertClosed(page);

  await page.keyboard.press("Space");
  assert.ok(await isFocused(input(page)));
  await input(page).fill("invalid");
  await page.keyboard.press("Enter");
  assert.equal(await input(page).getAttribute("aria-invalid"), "true");
  assert.equal(await first.getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await assertClosed(page);
  assert.ok(await isFocused(first));
  assert.ok(await hasFocusRing(first));

  await page.keyboard.press("Tab");
  assert.ok(await isFocused(second));
  await page.keyboard.press("Enter");
  await input(page).fill("123ABC");
  await page.keyboard.press("Enter");
  await assertClosed(page);
  assert.ok(await isFocused(second));
  assert.ok(await hasFocusRing(second));
  assert.equal(await stroke(page, "#123abc").count(), 1);
  await second.click();
  await page.keyboard.press("Escape");
  await assertClosed(page);
  assert.equal(await stroke(page, "#123abc").count(), 1);
});

test("the stacked editor stays near the chart and the marker fits the minimum line gap", async (t) => {
  const row = Array(16).fill("2A").join(" ");
  const page = await openPattern(t, Array(8).fill(row), { width: 390, height: 700 });
  await page.getByText("Chart Layout", { exact: true }).click();
  const continuationGap = page.getByRole("spinbutton", { name: "Continuation line gap" });
  await continuationGap.fill("3");
  await continuationGap.press("Enter");

  const target = group(page, 1, 8);
  const wrapped = group(page, 14, 8);
  await target.evaluate((node) => node.scrollIntoView({ block: "center", inline: "center" }));
  const targetBefore = await target.boundingBox();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  const before = await artwork(page);
  await target.click();
  assert.deepEqual(await target.boundingBox(), targetBefore);
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
  assert.equal(await isFocused(input(page)), false);
  const mark = await marker(page).boundingBox();
  assert.ok(mark.y >= targetBefore.y + targetBefore.height);
  assert.ok(mark.y + mark.height <= (await wrapped.boundingBox()).y);

  await input(page).fill("#aa2200");
  await wrapped.click();
  assert.equal(await target.getAttribute("aria-pressed"), "false");
  assert.equal(await wrapped.getAttribute("aria-pressed"), "true");
  assert.equal(await input(page).inputValue(), "");
  assert.deepEqual(await artwork(page), before);
  await wrapped.click();
  await assertClosed(page);
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);

  assert.ok(await isFocused(wrapped));
  await page.keyboard.press("Enter");
  assert.ok(await isFocused(input(page)));
  await page.keyboard.press("Escape");
  await assertClosed(page);
  assert.ok(await isFocused(wrapped));
  assert.ok(await hasFocusRing(wrapped));
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
});

test("Chart Preview loads bundled Roboto and fits Bold and Regular text in the artwork", async (t) => {
  const page = await openPattern(t, ["99G 2A 6A"]);
  await page.getByText("Indicator Beads", { exact: true }).click();
  await page.getByLabel("Indicator Bead Letter").selectOption("A");
  const first = page.getByRole("button", { name: "Crochet Row 1, Bead Group 1, (99)G" });
  await first.click();
  await input(page).fill("#a20");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();

  const chart = page.getByRole("group", { name: "Stringing Section 1" });
  await chart.waitFor();
  const measureArtworkText = () => chart.evaluate(async (svg) => {
    await document.fonts.ready;
    const canvas = document.createElement("canvas").getContext("2d");
    canvas.textRendering = "geometricPrecision";
    const firstGroup = svg.querySelector("rect");
    const groupX = +firstGroup.getAttribute("x");
    const groupY = +firstGroup.getAttribute("y");
    const groupHeight = +firstGroup.getAttribute("height");
    const arrow = svg.querySelector("path");
    const { x: arrowX, y: arrowY } = arrow.getPointAtLength(0);
    const texts = Array.from(svg.querySelectorAll("text"), (text) => {
      const { fontFamily, fontSize, fontWeight } = getComputedStyle(text);
      canvas.fontKerning = "none";
      // Measure at export scale so 1× Canvas hinting does not round the ink bounds to pixels.
      canvas.font = `${fontWeight} ${4 * parseFloat(fontSize)}px ${fontFamily}`;
      canvas.textAlign = ({ end: "right", middle: "center" })[text.getAttribute("text-anchor")] ?? "left";
      const ink = canvas.measureText(text.textContent);
      const x = text.x.baseVal.getItem(0).value;
      const y = text.y.baseVal.getItem(0).value;
      const rect = text.parentElement.querySelector(":scope > rect");
      const bounds = rect
        ? { x: +rect.getAttribute("x") + 4, y: +rect.getAttribute("y") + 3,
          width: +rect.getAttribute("width") - 8, height: +rect.getAttribute("height") - 6 }
        : { x: 6, y: 6, width: svg.viewBox.baseVal.width - 12, height: svg.viewBox.baseVal.height - 12 };
      const inkLeft = x - ink.actualBoundingBoxLeft / 4;
      const inkRight = x + ink.actualBoundingBoxRight / 4;
      const inkTop = y - ink.actualBoundingBoxAscent / 4;
      const inkBottom = y + ink.actualBoundingBoxDescent / 4;
      const inkCenter = (inkTop + inkBottom) / 2;
      const supportingTextAligned = {
        "Start here": arrowX - inkRight - 0.8 >= 5 && Math.abs(inkCenter - arrowY) < 1,
        "Row 1": groupX - inkRight >= 8 && Math.abs(inkCenter - groupY - groupHeight / 2) < 1,
        "End here": inkTop >= groupY + groupHeight + 5,
      };
      return {
        label: text.textContent, fontFamily, fontSize, fontWeight,
        aligned: supportingTextAligned[text.textContent] ?? true,
        ink: [inkTop, inkBottom], bounds: [bounds.y, bounds.y + bounds.height],
        fits: inkLeft >= bounds.x && inkRight <= bounds.x + bounds.width &&
          inkTop >= bounds.y && inkBottom <= bounds.y + bounds.height,
      };
    });
    return {
      texts, family: texts[0].fontFamily.replaceAll('"', ""),
      faces: Array.from(document.fonts, ({ family, weight, status }) => ({ family, weight, status })),
    };
  });
  const result = await measureArtworkText();
  assert.match(result.family, /Roboto/);
  const interfaceFamily = await page.getByRole("heading", { level: 1 }).evaluate((heading) => getComputedStyle(heading).fontFamily);
  assert.doesNotMatch(interfaceFamily, /ChartRoboto/);
  assert.deepEqual(result.faces.filter(({ family }) => family === result.family)
    .map(({ weight, status }) => [weight, status]).sort(), [["400", "loaded"], ["700", "loaded"]]);
  assert.deepEqual(result.texts.map(({ label, fontSize, fontWeight, fits, aligned }) => [label, fontSize, fontWeight, fits, aligned]), [
    ["Start here", "15px", "400", true, true], ["Row 1", "15px", "400", true, true],
    ["(99)G", "16px", "700", true, true], ["(2)IB", "16px", "700", true, true],
    ["(6)IB", "16px", "700", true, true], ["End here", "15px", "400", true, true],
  ]);

  await page.getByText("Chart Layout", { exact: true }).click();
  const height = page.getByRole("spinbutton", { name: "Bead Group height", exact: true });
  assert.equal(await height.getAttribute("min"), "23");
  await height.fill("23");
  const atMinimumHeight = await measureArtworkText();
  assert.ok(atMinimumHeight.texts.every(({ fits, aligned }) => fits && aligned), JSON.stringify(atMinimumHeight.texts));
  assert.equal(await stroke(page, "#aa2200").count(), 1);
  await height.fill("22");
  assert.equal(await height.getAttribute("aria-invalid"), "true");
  assert.equal(await chart.locator("rect").first().getAttribute("height"), "23");
});

async function downloadChart(page, number) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 4000 }),
    page.getByRole("button", { name: `Download PNG for Stringing Section ${number}` }).click(),
  ]);
  assert.equal(await download.failure(), null);
  return download;
}

test("a Stringing Section downloads a fixed-width transparent PNG once all Swatches are valid", async (t) => {
  const page = await openPattern(t, ["2A 6B"]);
  const button = page.getByRole("button", { name: "Download PNG for Stringing Section 1" });
  await button.waitFor();
  assert.ok(await button.isDisabled());
  await setSwatches(page, { A: "#abcdef", B: "invalid" });
  assert.ok(await button.isDisabled());
  await setSwatches(page, { B: "#123456" });
  const download = await downloadChart(page, 1);
  assert.equal(download.suggestedFilename(), "synthetic-outline-editor-section-1.png");
  const png = await readFile(await download.path());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 4656);
  assert.equal(png.readUInt32BE(20), 528);
  const samples = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return [[0, 0], [80, 36], [134, 36]].map(([x, y]) =>
      [...ctx.getImageData(x * 6, y * 6, 1, 1).data]);
  }, png.toString("base64"));
  assert.deepEqual(samples, [[0, 0, 0, 0], [171, 205, 239, 255], [18, 52, 86, 255]]);
});

async function setSwatches(page, values) {
  const swatches = page.getByText("Swatches", { exact: true });
  if (!await swatches.evaluate((summary) => summary.parentElement.open)) await swatches.click();
  for (const [letter, value] of Object.entries(values)) {
    await page.getByLabel(`Hex for Bead Letter ${letter}`).fill(value);
  }
}

async function screenshotArtwork(page, number) {
  const chart = page.getByRole("group", { name: `Stringing Section ${number}`, exact: true });
  await chart.evaluate((svg) => {
    const snapshot = svg.cloneNode(true);
    snapshot.id = "artwork-snapshot";
    Object.assign(snapshot.style, { position: "absolute", top: "0", left: "0", display: "block" });
    document.body.prepend(snapshot);
  });
  const css = await page.addStyleTag({ content: ":root { background: transparent !important; } #root { visibility: hidden; }" });
  const snapshot = page.locator("#artwork-snapshot");
  try {
    return await snapshot.screenshot({ omitBackground: true });
  } finally {
    await snapshot.evaluate((svg) => svg.remove());
    await css.evaluate((style) => style.remove());
  }
}

async function comparePngs(page, actual, expected, compareRegions = []) {
  assert.equal(actual.readUInt32BE(16), expected.readUInt32BE(16));
  assert.equal(actual.readUInt32BE(20), expected.readUInt32BE(20));
  return page.evaluate(async ({ inputs, regions }) => {
    const bitmaps = await Promise.all(inputs.map(async (base64) => {
      const response = await fetch(`data:image/png;base64,${base64}`);
      return createImageBitmap(await response.blob());
    }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmaps[0].width;
    canvas.height = bitmaps[0].height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const pixels = bitmaps.map((bitmap) => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    });
    return (regions.length ? regions : [[0, 0, canvas.width, canvas.height]])
      .map(([x, y, width, height]) => {
        let mismatch = 0;
        for (let py = y; py < y + height; py++) {
          for (let px = x; px < x + width; px++) {
            const index = 4 * (py * canvas.width + px);
            if ([0, 1, 2, 3].some((c) => Math.abs(pixels[0][index + c] - pixels[1][index + c]) > 15)) {
              mismatch++;
            }
          }
        }
        return mismatch / (width * height);
      });
  }, { inputs: [actual, expected].map((bytes) => bytes.toString("base64")), regions: compareRegions });
}

test("customized PNGs preserve both Roboto weights, wrapping, Outlines, and applied layout at any viewport", async (t) => {
  const row = ["2A", "6A", "97B", ...Array(13).fill("1A")].join(" ");
  const page = await openPattern(t, ["2A", row], { width: 1366, height: 768 }, 6);
  await setSwatches(page, { A: "#abcdef", B: "#123456" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  await page.getByLabel("Merge final partial section").uncheck();
  await page.getByText("Indicator Beads", { exact: true }).click();
  await page.getByLabel("Indicator Bead Letter").selectOption("A");
  await page.getByText("Chart Layout", { exact: true }).click();
  const groupWidth = page.getByRole("spinbutton", { name: "Bead Group width" });
  await groupWidth.fill("60");
  await groupWidth.press("Enter");
  const fontSize = page.getByRole("spinbutton", { name: "Bead Group label font size" });
  await fontSize.fill("15");
  await fontSize.press("Enter");

  const outlined = page.getByRole("button", { name: "Crochet Row 2, Bead Group 1, (2)IB", exact: true });
  await outlined.click();
  await input(page).fill("#ae2012");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();
  await outlined.click();
  assert.ok(await marker(page).isVisible());
  assert.ok(await isFocused(outlined));
  const expected = await screenshotArtwork(page, 2);
  const actual = await readFile(await (await downloadChart(page, 2)).path());
  const short = await readFile(await (await downloadChart(page, 1)).path());
  assert.equal(actual.readUInt32BE(16), 4656);
  assert.equal(short.readUInt32BE(16), 4656);
  assert.equal(short.readUInt32BE(20), 528);
  assert.equal(actual.readUInt32BE(20), 756);
  // Tight comparison regions for the two weights, plus the entire chart including margins and Outlines.
  const mismatches = await comparePngs(page, actual, expected, [
    [73 * 6, 6 * 6, 62 * 6, 14 * 6],
    [14 * 6, 38 * 6, 51 * 6, 15 * 6],
    [78 * 6, 38 * 6, 50 * 6, 16 * 6],
    [143 * 6, 38 * 6, 50 * 6, 16 * 6],
    [208 * 6, 38 * 6, 50 * 6, 16 * 6],
    [390 * 6, 105 * 6, 65 * 6, 15 * 6],
    [0, 0, 4656, 756],
  ]);
  assert.ok(mismatches.slice(0, -1).every((fraction) => fraction < 0.06), JSON.stringify(mismatches));
  assert.ok(mismatches.at(-1) < 0.01, JSON.stringify(mismatches));

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 700, deviceScaleFactor: 1, mobile: false,
  });
  assert.equal(await page.evaluate(() => window.devicePixelRatio), 1);
  await page.evaluate(() => { document.body.style.zoom = "0.8"; });
  await groupWidth.fill("1");
  await groupWidth.press("Enter");
  assert.equal(await groupWidth.getAttribute("aria-invalid"), "true");
  const pending = await readFile(await (await downloadChart(page, 2)).path());
  assert.deepEqual(pending, actual);
});

test("Original Swatches enable export after a wider recovery layout is explicitly applied", async (t) => {
  const page = await openPattern(t, ["2A"], { width: 1366, height: 768 }, 6);
  const source = await readFile(new URL("../src/lib/fixtures/reordered-original-swatches.txt", import.meta.url), "utf8");
  await page.getByLabel("Bead-n-String webpage text").fill(
    source.replace("Palette Sample", "Étoile / Cat: Pattern?").replace("4C 3A", "4C 9007199254740991A"),
  );
  await page.getByRole("button", { name: /Re-import/ }).click();
  const download = page.getByRole("button", { name: "Download PNG for Stringing Section 1" });
  await download.waitFor();
  assert.ok(await download.isDisabled());
  assert.ok(await batchButton(page).isDisabled());
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width" });
  assert.ok(Number(await width.inputValue()) > 100);
  await page.getByRole("button", { name: "Apply suggested layout" }).click();
  assert.ok(await batchButton(page).isEnabled());
  const label = page.getByText("(9007199254740991)A", { exact: true });
  const labelRegion = await label.evaluate((text) => {
    const bounds = text.getBBox();
    const group = text.parentElement.querySelector("rect").getBBox();
    return {
      fits: bounds.x >= group.x + 4 && bounds.x + bounds.width <= group.x + group.width - 4,
      pixels: [group.x * 6, group.y * 6, group.width * 6, group.height * 6],
    };
  });
  assert.ok(labelRegion.fits);
  const file = await downloadChart(page, 1);
  assert.equal(file.suggestedFilename(), "etoile-cat-pattern-section-1.png");
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(archive.suggestedFilename(), "etoile-cat-pattern-stringing-charts.zip");
  assert.deepEqual(Object.keys(await readZip(archive)), [file.suggestedFilename()]);
  const expected = await screenshotArtwork(page, 1);
  const actual = await readFile(await file.path());
  const [difference] = await comparePngs(page, actual, expected, [labelRegion.pixels]);
  assert.ok(difference < 0.01, String(difference));
});

test("a failed PNG encoding explains the failure and allows retry", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  await page.evaluate(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = toBlob;
      callback(null);
    };
  });
  await page.getByRole("button", { name: "Download PNG for Stringing Section 1" }).click();
  const error = page.getByRole("alert").filter({ hasText: "Could not download the PNG for Stringing Section 1" });
  await error.waitFor();
  assert.match(await error.textContent(), /browser could not render.*6×.*fewer Crochet Rows/i);
  await downloadChart(page, 1);
  assert.equal(await error.count(), 0);
});

const batchButton = (page) => page.getByRole("button", { name: "Download All PNGs", exact: true });

async function readZip(download) {
  assert.equal(await download.failure(), null);
  return unzipSync(await readFile(await download.path()));
}

test("individual and ZIP requests share a queue and keep their click-time artwork", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  const individual = (number) => page.getByRole("button", { name: `Download PNG for Stringing Section ${number}` });
  const originals = new Map();
  for (const number of [1, 2]) {
    const file = await downloadChart(page, number);
    originals.set(file.suggestedFilename(), await readFile(await file.path()));
  }

  await page.evaluate(() => {
    const decode = Image.prototype.decode;
    Image.prototype.decode = function () {
      window.decodeCalls = (window.decodeCalls ?? 0) + 1;
      return decode.call(this);
    };
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      window.releaseExport = () => {
        window.releaseExport = undefined;
        encode.call(this, callback, ...options);
      };
    };
  });

  const downloads = [];
  page.on("download", (download) => downloads.push(download));
  await individual(1).click();
  await page.waitForFunction(() => window.releaseExport);
  await batchButton(page).click();
  await individual(2).click();
  await setSwatches(page, { A: "#123456" });
  assert.equal(await page.evaluate(() => window.decodeCalls), 1);

  for (const expectedCalls of [2, 3, 4]) {
    await page.evaluate(() => window.releaseExport());
    await page.waitForFunction((count) => window.decodeCalls === count && window.releaseExport, expectedCalls);
  }
  const [lastDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => window.releaseExport()),
  ]);
  assert.deepEqual(downloads.map((file) => file.suggestedFilename()), [
    "synthetic-outline-editor-section-1.png",
    "synthetic-outline-editor-stringing-charts.zip",
    "synthetic-outline-editor-section-2.png",
  ]);
  const archive = await readZip(downloads[1]);
  for (const file of [downloads[0], lastDownload]) {
    const name = file.suggestedFilename();
    assert.deepEqual(await readFile(await file.path()), originals.get(name));
    assert.deepEqual(Buffer.from(archive[name]), originals.get(name));
  }
});

test("Download All PNGs archives each eligible section with its individual filename and pixels", async (t) => {
  const page = await openPattern(t, ["2A", "6B 2B", "4A"]);
  const batch = batchButton(page);
  await batch.waitFor();
  assert.ok(await batch.isDisabled());
  await setSwatches(page, { A: "#abcdef", B: "invalid" });
  assert.ok(await batch.isDisabled());
  await setSwatches(page, { B: "#123456" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  const expected = new Map();
  for (const number of [1, 2, 3]) {
    const download = await downloadChart(page, number);
    expected.set(download.suggestedFilename(), await readFile(await download.path()));
  }

  const [archive] = await Promise.all([page.waitForEvent("download"), batch.click()]);
  assert.equal(archive.suggestedFilename(), "synthetic-outline-editor-stringing-charts.zip");
  const entries = await readZip(archive);
  assert.deepEqual(Object.keys(entries), [...expected.keys()]);
  for (const [name, png] of expected) {
    assert.deepEqual(Buffer.from(entries[name]), png);
  }
});

test("a batch renders sequentially from the chart snapshot even while settings change", async (t) => {
  const page = await openPattern(t, ["2A 6A", "3A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  const group = page.getByRole("button", { name: "Crochet Row 1, Bead Group 1, (2)A" });
  await group.click();
  await input(page).fill("#ae2012");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();
  await page.getByText("Indicator Beads", { exact: true }).click();
  await page.getByLabel("Indicator Bead Letter").selectOption("A");
  const files = new Map();
  for (const number of [1, 2]) {
    const file = await downloadChart(page, number);
    files.set(file.suggestedFilename(), await readFile(await file.path()));
  }

  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    window.batchEncodeCalls = 0;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      window.batchEncodeCalls++;
      if (window.batchEncodeCalls === 1) {
        window.releaseFirstBatchPng = () => original.call(this, callback, ...options);
      } else {
        original.call(this, callback, ...options);
      }
    };
  });

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await batchButton(page).click();
  await page.waitForFunction(() => window.releaseFirstBatchPng);
  await page.getByText("Generating PNG 1 of 2…", { exact: true }).waitFor();
  assert.ok(await batchButton(page).isDisabled());
  await batchButton(page).evaluate((button) => button.click());

  await setSwatches(page, { A: "#5c4d73" });
  await page.getByLabel("Indicator Bead Letter").selectOption("");
  await page.getByLabel("Crochet Rows per Stringing Section").fill("2");
  assert.equal(await page.getByRole("button", { name: /Download PNG for Stringing Section/ }).count(), 1);
  assert.equal(await page.evaluate(() => window.batchEncodeCalls), 1);

  const [archive] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => window.releaseFirstBatchPng()),
  ]);
  const entries = await readZip(archive);
  assert.equal(await page.evaluate(() => window.batchEncodeCalls), 2);
  assert.equal(downloads.length, 1);
  assert.deepEqual(Object.keys(entries), [...files.keys()]);
  for (const [name, png] of files) assert.deepEqual(Buffer.from(entries[name]), png);
});

test("a failed batch identifies the failed section, saves no partial ZIP, and allows retry", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    let calls = 0;
    HTMLCanvasElement.prototype.getContext = function (...options) {
      if (++calls === 2) {
        HTMLCanvasElement.prototype.getContext = original;
        return null;
      }
      return original.apply(this, options);
    };
  });

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await batchButton(page).click();
  const error = page.getByRole("alert").filter({ hasText: "Could not generate Stringing Section 2" });
  await error.waitFor();
  assert.match(await error.textContent(), /browser could not render.*6×.*fewer Crochet Rows/i);
  assert.equal(downloads.length, 0);
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(Object.keys(await readZip(archive)).length, 2);
  assert.equal(downloads.length, 1);
  assert.equal(await error.count(), 0);
});

test("a silent canvas drawing failure produces no blank PNG and can be retried", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  await page.evaluate(() => {
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function () {
      CanvasRenderingContext2D.prototype.drawImage = drawImage;
    };
  });
  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await page.getByRole("button", { name: "Download PNG for Stringing Section 1" }).click();
  await page.getByRole("alert").filter({ hasText: "The browser could not render the chart at 6×" }).waitFor();
  assert.equal(downloads.length, 0);
  await downloadChart(page, 1);
  assert.equal(downloads.length, 1);
});

test("oversized charts fail before rasterization and can be exported after regrouping", async (t) => {
  const row = Array(27).fill("1A").join(" ");
  const page = await openPattern(t, Array(28).fill(row));
  await setSwatches(page, { A: "#abcdef" });
  const grouping = page.getByLabel("Crochet Rows per Stringing Section");
  await grouping.fill("28");
  await page.evaluate(() => {
    const decode = Image.prototype.decode;
    window.decodeCalls = 0;
    Image.prototype.decode = function () {
      window.decodeCalls++;
      return decode.call(this);
    };
  });
  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await page.getByRole("button", { name: "Download PNG for Stringing Section 1" }).click();
  const individualError = page.getByRole("alert").filter({ hasText: "Could not download the PNG for Stringing Section 1" });
  await individualError.waitFor();
  assert.match(await individualError.textContent(), /too large.*6×.*fewer Crochet Rows/i);
  await batchButton(page).click();
  const batchError = page.getByRole("alert").filter({ hasText: "Could not generate Stringing Section 1" });
  await batchError.waitFor();
  assert.match(await batchError.textContent(), /too large.*6×.*fewer Crochet Rows/i);
  assert.equal(await page.evaluate(() => window.decodeCalls), 0);
  assert.equal(downloads.length, 0);

  await grouping.fill("7");
  const file = await downloadChart(page, 1);
  assert.equal((await readFile(await file.path())).readUInt32BE(16), 4656);
  assert.equal(downloads.length, 1);
});

test("native steppers, keyboard arrows, typing, and sliders update the layout immediately", async (t) => {
  const page = await openPattern(t, ["2A 6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const slider = page.getByRole("slider", { name: "Bead Group width", exact: true });
  const rect = page.locator(".chart-preview svg rect").first();
  async function assertWidth(value) {
    assert.equal(await width.inputValue(), String(value));
    assert.equal(await slider.inputValue(), String(value));
    assert.equal(await rect.getAttribute("width"), String(value));
  }
  async function nativeStepper(direction) {
    await width.scrollIntoViewIfNeeded();
    const box = await width.boundingBox();
    await page.mouse.move(box.x + box.width - 16, box.y + box.height / 2 + direction * 5);
    await page.mouse.click(box.x + box.width - 16, box.y + box.height / 2 + direction * 5);
    assert.ok(await isFocused(width));
  }

  await assertWidth(49);
  await nativeStepper(-1);
  await assertWidth(50);
  await nativeStepper(1);
  await assertWidth(49);
  await width.press("ArrowUp");
  await assertWidth(50);
  assert.ok(await isFocused(width));
  await width.fill("062");
  assert.equal(await width.inputValue(), "062");
  assert.equal(await rect.getAttribute("width"), "62");
  assert.equal(await slider.inputValue(), "62");
  assert.ok(await isFocused(width));

  const file = await downloadChart(page, 1);
  const expected = await readFile(await file.path());
  await width.fill("");
  assert.equal(await width.inputValue(), "");
  assert.equal(await slider.inputValue(), "62");
  assert.equal(await rect.getAttribute("width"), "62");
  assert.equal(await width.getAttribute("aria-invalid"), "true");
  assert.ok(await isFocused(width));
  await width.pressSequentially("6e");
  assert.equal(await rect.getAttribute("width"), "62");
  await width.fill("6");
  assert.equal(await width.inputValue(), "6");
  assert.equal(await rect.getAttribute("width"), "62");
  assert.equal(await slider.inputValue(), "62");
  assert.ok(await isFocused(width));
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.deepEqual(Buffer.from(Object.values(await readZip(archive))[0]), expected);
  assert.equal(await width.inputValue(), "6");

  await slider.press("ArrowRight");
  await assertWidth(63);
  await width.fill("68");
  await assertWidth(68);
  assert.equal(await width.getAttribute("aria-invalid"), null);
  assert.ok(await isFocused(width));
});

test("live layout edits preserve re-import recovery and New Pattern preferences", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const artworkWidth = () => page.locator(".chart-preview svg rect").first().getAttribute("width");
  await width.fill("60");
  assert.equal(await artworkWidth(), "60");
  await group(page, 1).click();
  await input(page).fill("#ae2012");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();

  const paste = page.getByLabel("Bead-n-String webpage text");
  const original = await paste.inputValue();
  await paste.fill("invalid");
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  assert.ok(await batchButton(page).isEnabled());
  assert.equal(await stroke(page, "#ae2012").count(), 1);
  assert.equal(await artworkWidth(), "60");
  await paste.fill(original.replace("6A", "9007199254740991A"));
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  assert.ok(await batchButton(page).isDisabled());
  assert.equal(await stroke(page, "#ae2012").count(), 1);
  const suggestionWidth = Number(await width.inputValue()) + 5;
  await width.fill(String(suggestionWidth));
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.ok(await batchButton(page).isDisabled());

  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.ok(await batchButton(page).isDisabled());
  await page.getByRole("button", { name: "Apply suggested layout" }).click();
  assert.ok(await batchButton(page).isEnabled());

  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  await dialog.getByRole("button", { name: "Discard and start New Pattern" }).click();
  assert.equal(await batchButton(page).count(), 0);
  assert.equal(await paste.inputValue(), "");
  await paste.fill(original);
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.equal(await page.getByLabel("Crochet Rows per Stringing Section").inputValue(), "1");
  assert.equal(await stroke(page, "#ae2012").count(), 0);
  assert.ok(await batchButton(page).isDisabled());
  await setSwatches(page, { A: "#123456" });
  assert.ok(await batchButton(page).isEnabled());
});
