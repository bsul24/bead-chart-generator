import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";
import { beadCenter, createNativePainting, nativeColor, nativeFill, nativeHit, nativeSlot, startBrowserServer } from "./browser-helpers.mjs";

let server;
let browser;
let url;

before(async () => {
  server = await startBrowserServer();
  url = server.url;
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

async function applyOutline(page, beadGroup, color) {
  await beadGroup.click();
  await input(page).fill(color);
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();
}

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
    page.getByRole("button", { name: `Download SVG for Stringing Section ${number}` }).click(),
  ]);
  assert.equal(await download.failure(), null);
  return download;
}

test("a Stringing Section downloads a standalone, transparent SVG once all Swatches are valid", async (t) => {
  const page = await openPattern(t, ["2A 6B"]);
  const button = page.getByRole("button", { name: "Download SVG for Stringing Section 1" });
  await button.waitFor();
  assert.ok(await button.isDisabled());
  await setSwatches(page, { A: "#abcdef", B: "invalid" });
  assert.ok(await button.isDisabled());
  await setSwatches(page, { B: "#123456" });
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  assert.equal(await download.failure(), null);
  assert.equal(download.suggestedFilename(), "synthetic-outline-editor-section-1.svg");
  const svg = await readFile(await download.path(), "utf8");
  const result = await page.evaluate(async (source) => {
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const image = new Image();
    const viewBox = root.getAttribute("viewBox");
    const drawing = root.cloneNode(true);
    drawing.setAttribute("width", "776");
    drawing.setAttribute("height", "88");
    image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(drawing));
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 776;
    canvas.height = 88;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return {
      namespace: root.namespaceURI,
      version: root.getAttribute("version"),
      viewBox,
      width: root.getAttribute("width"),
      height: Number(root.getAttribute("height")),
      tags: [...new Set([...root.querySelectorAll("*")].map((node) => node.localName))].sort(),
      samples: [[0, 0], [80, 36], [134, 36]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]),
    };
  }, svg);
  assert.deepEqual(result, {
    namespace: "http://www.w3.org/2000/svg",
    version: "1.1",
    viewBox: "0 0 776 88",
    width: "200",
    height: 200 * 88 / 776,
    tags: ["g", "path", "rect"],
    samples: [[0, 0, 0, 0], [171, 205, 239, 255], [18, 52, 86, 255]],
  });
  assert.doesNotMatch(svg, /font-|data:|href=|aria-|<style|<text|style=/);
});

async function setSwatches(page, values) {
  const swatches = page.getByText("Swatches", { exact: true });
  if (!await swatches.evaluate((summary) => summary.parentElement.open)) await swatches.click();
  for (const [letter, value] of Object.entries(values)) {
    await page.getByLabel(`Hex for Bead Letter ${letter}`).fill(value);
  }
}

async function screenshotArtwork(page, number, source) {
  const chart = page.getByRole("group", { name: `Stringing Section ${number}`, exact: true });
  await chart.evaluate((svg, source) => {
    const snapshot = source
      ? new DOMParser().parseFromString(source, "image/svg+xml").documentElement
      : svg.cloneNode(true);
    snapshot.setAttribute("width", svg.getAttribute("width"));
    snapshot.setAttribute("height", svg.getAttribute("height"));
    snapshot.id = "artwork-snapshot";
    Object.assign(snapshot.style, { position: "absolute", top: "0", left: "0", display: "block" });
    document.body.prepend(snapshot);
  }, source);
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

test("customized SVGs preserve both Roboto weights, wrapping, Outlines, and applied layout at any viewport", async (t) => {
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
  const svg = await readFile(await (await downloadChart(page, 2)).path(), "utf8");
  const short = await readFile(await (await downloadChart(page, 1)).path(), "utf8");
  assert.match(short, /viewBox="0 0 776 88"/);
  assert.match(svg, /viewBox="0 0 776 126"/);
  assert.match(svg, /stroke="#ae2012" stroke-width="2"/);
  const actual = await screenshotArtwork(page, 2, svg);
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
  // Font hinting and path antialiasing affect a few pixels along the same outlines.
  assert.ok(mismatches.slice(0, -1).every((fraction) => fraction < 0.07), JSON.stringify(mismatches));
  assert.ok(mismatches.at(-1) < 0.01, JSON.stringify(mismatches));

  await page.setViewportSize({ width: 390, height: 700 });
  const narrowPreview = await screenshotArtwork(page, 2);
  const narrowSvg = await readFile(await (await downloadChart(page, 2)).path(), "utf8");
  assert.equal(narrowSvg, svg);
  const [narrowMismatch] = await comparePngs(page, await screenshotArtwork(page, 2, narrowSvg), narrowPreview);
  assert.ok(narrowMismatch < 0.01, String(narrowMismatch));
  await page.evaluate(() => { document.body.style.zoom = "0.8"; });
  await groupWidth.fill("1");
  await groupWidth.press("Enter");
  assert.equal(await groupWidth.getAttribute("aria-invalid"), "true");
  const pending = await readFile(await (await downloadChart(page, 2)).path(), "utf8");
  assert.equal(pending, svg);
});

test("Original Swatches enable export after a wider recovery layout is explicitly applied", async (t) => {
  const page = await openPattern(t, ["2A"], { width: 1366, height: 768 }, 6);
  const source = await readFile(new URL("../src/lib/fixtures/reordered-original-swatches.txt", import.meta.url), "utf8");
  await page.getByLabel("Bead-n-String webpage text").fill(
    source.replace("Palette Sample", "Étoile / Cat: Pattern?").replace("4C 3A", "4C 9007199254740991A"),
  );
  await page.getByRole("button", { name: /Re-import/ }).click();
  const download = page.getByRole("button", { name: "Download SVG for Stringing Section 1" });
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
  assert.equal(file.suggestedFilename(), "etoile-cat-pattern-section-1.svg");
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(archive.suggestedFilename(), "etoile-cat-pattern-stringing-charts.zip");
  assert.deepEqual(Object.keys(await readZip(archive)), [file.suggestedFilename()]);
  const expected = await screenshotArtwork(page, 1);
  const svg = await readFile(await file.path(), "utf8");
  const actual = await screenshotArtwork(page, 1, svg);
  const [difference] = await comparePngs(page, actual, expected, [labelRegion.pixels]);
  assert.ok(difference < 0.025, String(difference));
});

test("a missing glyph identifies the Stringing Section, saves no SVG, and allows retry", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  const label = page.locator(".chart-preview svg text").first();
  await label.evaluate((node) => { node.textContent = "★"; });
  const downloads = [];
  page.on("download", (download) => downloads.push(download));
  await page.getByRole("button", { name: "Download SVG for Stringing Section 1" }).click();
  const error = page.getByRole("alert").filter({ hasText: "Could not download the SVG for Stringing Section 1" });
  await error.waitFor();
  assert.match(await error.textContent(), /Roboto 400 is missing.*★.*Reload the page and try again/i);
  assert.equal(downloads.length, 0);
  await label.evaluate((node) => { node.textContent = "Start here"; });
  await downloadChart(page, 1);
  assert.equal(await error.count(), 0);
});

const batchButton = (page) => page.getByRole("button", { name: "Download All SVGs", exact: true });

async function readZip(download, entryNames) {
  assert.equal(await download.failure(), null);
  const archive = await readFile(await download.path());
  return unzipSync(archive, {
    filter: ({ name }) => {
      entryNames?.push(name);
      return true;
    },
  });
}

test("Download All SVGs archives each eligible Stringing Section with the same SVG as its individual download", async (t) => {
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
  for (const [name, svg] of expected) {
    assert.deepEqual(Buffer.from(entries[name]), svg);
  }
});

test("individual and ZIP requests share a queue while the Pattern and preferences change", async (t) => {
  const page = await openPattern(t, ["2A 6A", "3A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  const firstGroup = page.getByRole("button", { name: "Crochet Row 1, Bead Group 1, (2)A" });
  await firstGroup.click();
  await input(page).fill("#ae2012");
  await editor(page).getByRole("button", { name: "Apply Outline" }).click();
  await page.getByText("Indicator Beads", { exact: true }).click();
  await page.getByLabel("Indicator Bead Letter").selectOption("A");
  const files = new Map();
  for (const number of [1, 2]) {
    const file = await downloadChart(page, number);
    files.set(file.suggestedFilename(), await readFile(await file.path()));
  }

  // Hold the browser's byte reads to simulate slow work and observe both progress states.
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    window.svgReads = 0;
    Blob.prototype.arrayBuffer = function () {
      if (!this.type.startsWith("image/svg+xml")) return read.call(this);
      window.svgReads++;
      return new Promise((resolve) => {
        window.releaseSvg = () => resolve(read.call(this));
      });
    };
  });

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await batchButton(page).click();
  await page.waitForFunction(() => window.svgReads === 1);
  await page.getByText("Generating SVG 1 of 2…", { exact: true }).waitFor();
  assert.ok(await batchButton(page).isDisabled());
  await batchButton(page).evaluate((button) => button.click());
  const individual = page.getByRole("button", { name: "Download SVG for Stringing Section 2" });
  await individual.click();
  const preparing = page.getByRole("button", { name: "Download SVG for Stringing Section 2" });
  assert.ok(await preparing.isDisabled());
  await preparing.evaluate((button) => button.click());

  const paste = page.getByLabel("Bead-n-String webpage text");
  await paste.fill((await paste.inputValue()).replace("Synthetic Outline editor", "Renamed Pattern"));
  await page.getByRole("button", { name: /Re-import/ }).click();
  await setSwatches(page, { A: "#5c4d73" });
  await page.getByLabel("Indicator Bead Letter").selectOption("");
  await page.getByLabel("Crochet Rows per Stringing Section").fill("2");
  assert.equal(await page.getByRole("button", { name: /Download SVG for Stringing Section/ }).count(), 1);
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  assert.ok(await individual.isDisabled());
  await individual.evaluate((button) => button.click());
  assert.equal(await page.evaluate(() => window.svgReads), 1);
  assert.equal(downloads.length, 0);

  await page.evaluate(() => { window.releaseSvg(); });
  await page.waitForFunction(() => window.svgReads === 2);
  await page.getByText("Generating SVG 2 of 2…", { exact: true }).waitFor();
  assert.equal(downloads.length, 0);
  await Promise.all([
    page.waitForEvent("download", { predicate: (file) => file.suggestedFilename().endsWith("section-2.svg") }),
    page.evaluate(() => { window.releaseSvg(); }),
  ]);
  assert.deepEqual(downloads.map((file) => file.suggestedFilename()), [
    "synthetic-outline-editor-stringing-charts.zip",
    "synthetic-outline-editor-section-2.svg",
  ]);
  const entries = await readZip(downloads[0]);
  assert.deepEqual(Object.keys(entries), [...files.keys()]);
  for (const [name, svg] of files) assert.deepEqual(Buffer.from(entries[name]), svg);
  assert.deepEqual(await readFile(await downloads[1].path()), files.get(downloads[1].suggestedFilename()));
  const updated = await downloadChart(page, 1);
  assert.equal(updated.suggestedFilename(), "renamed-pattern-section-1.svg");
});

async function importNextPattern(page, source) {
  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  await page.getByRole("button", { name: "Discard and start New Pattern" }).click();
  await page.getByLabel("Bead-n-String webpage text").fill(source);
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
}

test("a failed SVG request from the previous Pattern leaves the new Pattern ready to export", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  const paste = page.getByLabel("Bead-n-String webpage text");
  const newSource = (await paste.inputValue()).replace("Synthetic Outline editor", "Next Pattern");
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      if (!this.type.startsWith("image/svg+xml")) return read.call(this);
      Blob.prototype.arrayBuffer = read;
      return new Promise((resolve) => { window.releaseSvg = () => resolve(read.call(this)); });
    };
  });
  await batchButton(page).click();
  await page.waitForFunction(() => window.releaseSvg);

  await page.locator(".chart-preview svg text").first().evaluate((text) => { text.textContent = "★"; });
  const button = page.getByRole("button", { name: "Download SVG for Stringing Section 1" });
  await button.click();
  await importNextPattern(page, newSource);
  await setSwatches(page, { A: "#123456" });

  await Promise.all([page.waitForEvent("download"), page.evaluate(() => { window.releaseSvg(); })]);
  await page.waitForFunction(() => !document.querySelector(".chart-preview-heading button[aria-label]").disabled);
  assert.equal(await page.getByRole("alert").filter({ hasText: "Could not download the SVG" }).count(), 0);
  const file = await downloadChart(page, 1);
  assert.equal(file.suggestedFilename(), "next-pattern-section-1.svg");
});

test("a failed ZIP request from the previous Pattern leaves the new Pattern ready to export", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  const paste = page.getByLabel("Bead-n-String webpage text");
  const newSource = (await paste.inputValue()).replace("Synthetic Outline editor", "Next Pattern");
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      if (!this.type.startsWith("image/svg+xml")) return read.call(this);
      Blob.prototype.arrayBuffer = read;
      return new Promise((_, reject) => {
        window.failSvgRead = () => reject(new Error("Could not read the SVG bytes"));
      });
    };
  });

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  const batch = batchButton(page);
  await batch.click();
  await page.waitForFunction(() => window.failSvgRead);
  const progress = page.getByText("Generating SVG 1 of 1…", { exact: true });
  await progress.waitFor();

  await importNextPattern(page, newSource);
  await setSwatches(page, { A: "#123456" });
  assert.ok(await batch.isDisabled());
  await progress.waitFor();

  await page.evaluate(() => { window.failSvgRead(); });
  await batch.and(page.locator("button:enabled")).waitFor();
  assert.equal(await progress.count(), 0);
  assert.equal(await downloads.length, 0);
  const error = page.getByRole("alert").filter({ hasText: "Could not export Stringing Section 1" });
  assert.equal(await error.count(), 0, await error.allTextContents());

  const [archive] = await Promise.all([page.waitForEvent("download"), batch.click()]);
  assert.equal(archive.suggestedFilename(), "next-pattern-stringing-charts.zip");
  assert.deepEqual(Object.keys(await readZip(archive)), ["next-pattern-section-1.svg"]);
  assert.equal(downloads.length, 1);
});

test("a generation failure identifies the failed Stringing Section, saves no partial ZIP, and allows retry", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  await page.evaluate(() => {
    const serialize = XMLSerializer.prototype.serializeToString;
    let sections = 0;
    XMLSerializer.prototype.serializeToString = function (node) {
      if (node.getAttribute("version") === "1.1" && ++sections === 2) {
        XMLSerializer.prototype.serializeToString = serialize;
        throw new Error("SVG serialization failed");
      }
      return serialize.call(this, node);
    };
  });

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await batchButton(page).click();
  const error = page.getByRole("alert").filter({ hasText: "Could not export Stringing Section 2" });
  await error.waitFor();
  assert.match(await error.textContent(), /could not generate the SVG.*try downloading again/i);
  assert.equal(downloads.length, 0);
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(Object.keys(await readZip(archive)).length, 2);
  assert.equal(downloads.length, 1);
  assert.equal(await error.count(), 0);
});

test("a ZIP entry failure identifies the Stringing Section and allows retry without a partial file", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      if (!this.type.startsWith("image/svg+xml")) return read.call(this);
      Blob.prototype.arrayBuffer = read;
      return Promise.reject(new Error("Could not read the SVG bytes"));
    };
  });
  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await batchButton(page).click();
  const error = page.getByRole("alert").filter({ hasText: "Could not export Stringing Section 1" });
  await error.waitFor();
  assert.match(await error.textContent(), /could not add the SVG to the ZIP.*try downloading all SVGs again/i);
  assert.equal(downloads.length, 0);
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(Object.keys(await readZip(archive)).length, 1);
  assert.equal(await error.count(), 0);
});

test("the SVG limit uses serialized UTF-8 bytes and rejects 3,000,000 bytes and above", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.evaluate(() => {
    const serialize = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (node) {
      const source = serialize.call(this, node);
      if (!window.svgByteTarget || node.getAttribute("version") !== "1.1") return source;
      const padding = window.svgByteTarget - new TextEncoder().encode(source).length - 7;
      return source + "<!--" + "é".repeat(Math.floor(padding / 2)) + " ".repeat(padding % 2) + "-->";
    };
  });
  const button = page.getByRole("button", { name: "Download SVG for Stringing Section 1" });
  await page.evaluate(() => { window.svgByteTarget = 2_999_999; });
  const allowed = await downloadChart(page, 1);
  assert.equal((await readFile(await allowed.path())).length, 2_999_999);

  const downloads = [];
  page.on("download", (file) => downloads.push(file));
  await page.evaluate(() => { window.svgByteTarget = 3_000_000; });
  await button.click();
  const individualError = page.getByRole("alert").filter({ hasText: "Could not download the SVG for Stringing Section 1" });
  await individualError.waitFor();
  assert.match(await individualError.textContent(), /too large.*fewer Crochet Rows/i);

  await page.evaluate(() => { window.svgByteTarget = 3_000_001; });
  await batchButton(page).click();
  const batchError = page.getByRole("alert").filter({ hasText: "Could not export Stringing Section 1" });
  await batchError.waitFor();
  assert.match(await batchError.textContent(), /too large.*fewer Crochet Rows/i);
  assert.equal(downloads.length, 0);

  await page.evaluate(() => { window.svgByteTarget = undefined; });
  await page.getByLabel("Crochet Rows per Stringing Section").fill("1");
  const [archive] = await Promise.all([page.waitForEvent("download"), batchButton(page).click()]);
  assert.equal(Object.keys(await readZip(archive)).length, 2);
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

test("a failed Re-import keeps the paste editable and the last successful Pattern available", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  await page.getByText("Chart Layout", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "Bead Group width", exact: true }).fill("60");
  await applyOutline(page, group(page, 1), "#ae2012");
  const retainedArtwork = await artwork(page);

  const paste = page.getByLabel("Bead-n-String webpage text");
  const original = await paste.inputValue();
  const corrected = original.replace("Synthetic Outline editor", "Corrected Pattern").replace("6A", "5A");
  const invalid = corrected.replace("5A", "5?");
  const reimport = page.getByRole("button", { name: "Re-import Pattern", exact: true });
  const review = page.getByRole("region", { name: "Pattern review" });
  const preview = page.getByRole("region", { name: "Chart Previews" });
  const pendingReview = review.getByText(/Showing the last successfully imported Pattern/);
  const pendingPreview = preview.getByText(/These charts show the last successfully imported Pattern/);
  const error = page.getByRole("alert");

  await paste.fill(invalid);
  assert.ok(await pendingReview.isVisible());
  assert.ok(await pendingPreview.isVisible());
  await reimport.click();
  assert.equal(await paste.inputValue(), invalid);
  assert.equal(await paste.getAttribute("aria-invalid"), "true");
  assert.match(await error.innerText(), /row 2.*5\?/);
  assert.ok(await review.getByRole("heading", { name: "Synthetic Outline editor" }).isVisible());
  assert.ok(await pendingReview.isVisible());
  assert.ok(await pendingPreview.isVisible());
  assert.deepEqual(await artwork(page), retainedArtwork);
  assert.ok(await batchButton(page).isEnabled());

  await page.reload();
  assert.equal(await paste.inputValue(), invalid);
  assert.match(await error.innerText(), /row 2.*5\?/);
  assert.deepEqual(await artwork(page), retainedArtwork);
  assert.ok(await pendingPreview.isVisible());

  const invalidRetry = corrected.replace("5A", "0A");
  await paste.fill(invalidRetry);
  await page.reload();
  assert.equal(await paste.inputValue(), invalidRetry);
  assert.equal(await paste.getAttribute("aria-invalid"), null);
  assert.equal(await error.count(), 0);
  assert.ok(await pendingReview.isVisible());
  assert.ok(await pendingPreview.isVisible());
  await reimport.click();
  assert.match(await error.innerText(), /row 2.*0A.*positive/);
  assert.equal(await paste.inputValue(), invalidRetry);
  assert.deepEqual(await artwork(page), retainedArtwork);

  await paste.fill(corrected);
  await reimport.click();
  assert.equal(await paste.inputValue(), corrected);
  assert.ok(await review.getByRole("heading", { name: "Corrected Pattern" }).isVisible());
  assert.ok(await review.getByText("2 Crochet Rows imported.", { exact: true }).isVisible());
  assert.equal(await pendingReview.count(), 0);
  assert.equal(await pendingPreview.count(), 0);
  assert.equal(await stroke(page, "#ae2012").count(), 1);
  assert.equal(await page.locator(".chart-preview svg rect").first().getAttribute("width"), "60");
  assert.ok(await batchButton(page).isEnabled());
});

test("Re-import retains compatible customizations and reflows the corrected Crochet Rows", async (t) => {
  const page = await openPattern(t, ["2A 2A", "3A 2B", "2A", "2A"]);
  await setSwatches(page, { A: "#abcdef", B: "#123456" });
  for (const [row, color] of [[1, "#ae2012"], [2, "#005f73"], [4, "#ca6702"]]) {
    const firstGroup = page.getByRole("button", { name: new RegExp(`^Crochet Row ${row}, Bead Group 1,`) });
    await applyOutline(page, firstGroup, color);
  }
  await page.getByText("Indicator Beads", { exact: true }).click();
  const indicator = page.getByLabel("Indicator Bead Letter");
  await indicator.selectOption("B");
  assert.ok(await page.getByText("(2)IB", { exact: true }).isVisible());
  const sectionSize = page.getByLabel("Crochet Rows per Stringing Section");
  const merge = page.getByRole("checkbox", { name: "Merge final partial section" });
  await sectionSize.fill("2");
  await merge.uncheck();
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  await width.fill("80");

  const paste = page.getByLabel("Bead-n-String webpage text");
  const corrected = (await paste.inputValue())
    .replace("Height: 4 rows", "Height: 3 rows")
    .replace("2A 2A", "02A  \n  2 A")
    .replace("3A 2B", `3A ${"2A ".repeat(7)}4C`)
    .replace("\nSection 4\n2A", "");
  await paste.fill("Edit Colors\nOriginal\n#abcdef\n#abcdef\nNew\nSubmit\n" + corrected);
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();

  assert.ok(await page.getByText("3 Crochet Rows imported.", { exact: true }).isVisible());
  assert.ok(await page.getByText("Outlines were cleared from changed Crochet Row 2.", { exact: true }).isVisible());
  assert.equal(await stroke(page, "#ae2012").count(), 1);
  assert.equal(await stroke(page, "#005f73").count(), 0);
  assert.equal(await stroke(page, "#ca6702").count(), 0);
  assert.ok(await page.getByText(/Original colors could not be matched.*Assign any unfilled Swatches manually/).isVisible());
  assert.equal(await indicator.inputValue(), "");
  assert.equal(await indicator.locator("option", { hasText: /^B$/ }).count(), 0);
  assert.equal(await page.getByLabel("Hex for Bead Letter A").inputValue(), "#abcdef");
  assert.equal(await page.getByLabel("Hex for Bead Letter B").count(), 0);
  assert.equal(await page.getByLabel("Hex for Bead Letter C").inputValue(), "");
  assert.ok(await batchButton(page).isDisabled());
  await setSwatches(page, { C: "#987654" });
  assert.ok(await batchButton(page).isEnabled());

  assert.equal(await sectionSize.inputValue(), "2");
  assert.equal(await merge.isChecked(), false);
  const previews = page.getByRole("region", { name: /Preview of Stringing Section/ });
  assert.equal(await previews.count(), 2);
  assert.ok(await previews.nth(0).getByText("Row 2", { exact: true }).isVisible());
  assert.ok(await previews.nth(1).getByText("Row 3", { exact: true }).isVisible());
  assert.equal(await width.inputValue(), "80");
  assert.equal(await page.getByRole("button", { name: "Apply suggested layout" }).count(), 0);
  const firstLabel = previews.nth(0).getByText("(3)A", { exact: true });
  const wrappedLabel = previews.nth(0).getByText("(4)C", { exact: true });
  assert.equal(await firstLabel.getAttribute("x"), await wrappedLabel.getAttribute("x"));
  assert.ok(Number(await wrappedLabel.getAttribute("y")) > Number(await firstLabel.getAttribute("y")));
  await page.reload();
  assert.equal(await page.getByText(/Outlines were cleared from changed Crochet Row/).count(), 0);
  assert.ok(await page.getByText(/Original colors could not be matched.*Assign any unfilled Swatches manually/).isVisible());
});

test("Re-import previews a smaller label font at the preferred Bead Group width until Apply", async (t) => {
  const page = await openPattern(t, ["1W"]);
  await setSwatches(page, { W: "#abcdef" });
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const fontSize = page.getByRole("spinbutton", { name: "Bead Group label font size", exact: true });
  const paste = page.getByLabel("Bead-n-String webpage text");
  const original = await paste.inputValue();
  const reimport = page.getByRole("button", { name: "Re-import Pattern", exact: true });
  const apply = page.getByRole("button", { name: "Apply suggested layout" });
  const temporary = page.getByText(/These charts use a temporary layout/);
  const download = page.getByRole("button", { name: "Download SVG for Stringing Section 1" });

  await paste.fill(original.replace("1W", "999W"));
  await reimport.click();
  assert.equal(await width.inputValue(), "49");
  assert.equal(await fontSize.inputValue(), "12");
  const label = page.getByText("(999)W", { exact: true });
  assert.equal(await label.getAttribute("font-size"), "12");
  assert.ok(await temporary.isVisible());
  assert.ok(await download.isDisabled());
  assert.ok(await batchButton(page).isDisabled());

  await paste.fill(original);
  await reimport.click();
  assert.equal(await fontSize.inputValue(), "16");
  assert.equal(await temporary.count(), 0);
  assert.ok(await download.isEnabled());

  await paste.fill(original.replace("1W", "999W"));
  await reimport.click();
  const storedSuggestion = await savedDraft(page);
  await fontSize.fill("11");
  assert.equal(await label.getAttribute("font-size"), "11");
  assert.equal(await savedDraft(page), storedSuggestion);
  await page.reload();
  await page.getByText("Chart Layout", { exact: true }).click();
  assert.equal(await fontSize.inputValue(), "12");
  assert.ok(await download.isDisabled());
  assert.ok(await batchButton(page).isDisabled());
  await apply.click();
  assert.equal(await label.getAttribute("font-size"), "12");
  assert.equal(await temporary.count(), 0);
  assert.ok(await download.isEnabled());
  assert.ok(await batchButton(page).isEnabled());
  await page.reload();
  assert.equal(await label.getAttribute("font-size"), "12");
  assert.equal(await temporary.count(), 0);
  await batchButton(page).and(page.locator("button:enabled")).waitFor();
});

test("Re-import accepts valid Crochet Rows and offers Reset when no readable layout fits", async (t) => {
  const page = await openPattern(t, ["1W", "2W"]);
  await setSwatches(page, { W: "#abcdef" });
  await page.getByText("Chart Layout", { exact: true }).click();
  const margin = page.getByRole("spinbutton", { name: "Outer margin", exact: true });
  await margin.fill("299");
  assert.equal(await margin.getAttribute("aria-invalid"), null);
  const paste = page.getByLabel("Bead-n-String webpage text");
  await paste.fill((await paste.inputValue()).replace("2W", "9007199254740991W"));
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  await page.reload();

  assert.ok(await page.getByText("2 Crochet Rows imported.", { exact: true }).isVisible());
  const preview = page.getByRole("region", { name: "Chart Previews" });
  assert.match(await preview.getByRole("alert").innerText(),
    /\(9007199254740991\)W in Crochet Row 2.*Reduce the outer margin.*Reset layout/);
  assert.equal(await preview.getByRole("region", { name: /Preview of Stringing Section/ }).count(), 0);
  assert.ok(await batchButton(page).isDisabled());

  await page.getByText("Chart Layout", { exact: true }).click();
  await page.getByRole("button", { name: "Reset layout", exact: true }).click();
  assert.equal(await preview.getByRole("alert").count(), 0);
  assert.ok(await page.getByText("(9007199254740991)W", { exact: true }).isVisible());
  assert.ok(await page.getByRole("button", { name: "Apply suggested layout" }).isVisible());
  assert.ok(await batchButton(page).isDisabled());
});

test("live layout edits preserve re-import recovery and New Pattern preferences", async (t) => {
  const page = await openPattern(t, ["2A", "6A"]);
  await setSwatches(page, { A: "#abcdef" });
  const sectionSize = page.getByLabel("Crochet Rows per Stringing Section");
  const merge = page.getByRole("checkbox", { name: "Merge final partial section" });
  await sectionSize.fill("1");
  await merge.uncheck();
  await page.getByText("Chart Layout", { exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const artworkWidth = () => page.locator(".chart-preview svg rect").first().getAttribute("width");
  await width.fill("60");
  assert.equal(await artworkWidth(), "60");
  await applyOutline(page, group(page, 1), "#ae2012");

  const paste = page.getByLabel("Bead-n-String webpage text");
  const original = await paste.inputValue();
  await paste.fill(original.replace("6A", "9007199254740991A"));
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  assert.ok(await batchButton(page).isDisabled());
  assert.equal(await stroke(page, "#ae2012").count(), 1);
  const suggestionWidth = Number(await width.inputValue()) + 5;
  await width.fill(String(suggestionWidth));
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.ok(await batchButton(page).isDisabled());
  await sectionSize.fill("0");
  const invalid = original.replace("6A", "0A");
  await paste.fill(invalid);
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  assert.equal(await paste.getAttribute("aria-invalid"), "true");

  const beforeCancel = await savedDraft(page);
  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await savedDraft(page), beforeCancel);
  assert.equal(await paste.inputValue(), invalid);
  assert.equal(await paste.getAttribute("aria-invalid"), "true");
  assert.equal(await sectionSize.inputValue(), "0");
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.ok(await batchButton(page).isDisabled());
  await page.getByRole("button", { name: "Apply suggested layout" }).click();
  assert.ok(await batchButton(page).isEnabled());

  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  await dialog.getByRole("button", { name: "Discard and start New Pattern" }).click();
  await page.reload();
  assert.equal(await batchButton(page).count(), 0);
  assert.equal(await paste.inputValue(), "");
  assert.equal(await paste.getAttribute("aria-invalid"), null);
  await paste.fill(original);
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
  assert.equal(await artworkWidth(), String(suggestionWidth));
  assert.equal(await sectionSize.inputValue(), "1");
  assert.equal(await merge.isChecked(), false);
  assert.equal(await stroke(page, "#ae2012").count(), 0);
  assert.ok(await batchButton(page).isDisabled());
  await setSwatches(page, { A: "#123456" });
  assert.ok(await batchButton(page).isEnabled());
});

const draftKey = "bead-chart-generator:draft";
const savedDraft = (page) => page.evaluate((key) => localStorage.getItem(key), draftKey);
const seedDraft = (page, value) => page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
  key: draftKey, value,
});

function interceptDraftStorage({ key, denyReads = false }) {
  const { getItem, setItem } = Storage.prototype;
  window.denyDraftReads = denyReads;
  Storage.prototype.getItem = function (name) {
    if (name === key && window.denyDraftReads) throw new DOMException("Read denied", "SecurityError");
    return getItem.call(this, name);
  };
  Storage.prototype.setItem = function (name, value) {
    if (name === key && window.denyDraftWrites) throw new DOMException("Storage full", "QuotaExceededError");
    return setItem.call(this, name, value);
  };
}

test("a draft restores raw Swatches, Outlines, the Indicator Bead Letter, and Layout and Grouping Preferences across sessions", async (t) => {
  const page = await openPattern(t);
  const paste = page.getByLabel("Bead-n-String webpage text");
  const source = await readFile(new URL("../src/lib/fixtures/reordered-original-swatches.txt", import.meta.url), "utf8");
  await paste.fill(source);
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  const clearedSwatch = page.getByLabel("Hex for Bead Letter C");
  await setSwatches(page, {});
  assert.equal(await clearedSwatch.inputValue(), "#bee123");
  await setSwatches(page, { A: " #aBc ", B: "invalid", C: "" });
  await applyOutline(page, page.getByRole("button", { name: "Crochet Row 1, Bead Group 1, (2)B" }), "#a20");
  await page.getByText("Indicator Beads", { exact: true }).click();
  await page.getByLabel("Indicator Bead Letter").selectOption("B");
  const rowsPerSection = page.getByLabel("Crochet Rows per Stringing Section");
  await rowsPerSection.fill("1");
  await page.getByRole("checkbox", { name: "Merge final partial section" }).uncheck();
  await page.getByText("Chart Layout", { exact: true }).click();
  const layoutFields = [
    ["Bead Group width", "60"], ["Bead Group height", "34"], ["Bead Group label font size", "17"],
    ["Horizontal group gap", "6"], ["Continuation line gap", "7"], ["Crochet Row gap", "20"], ["Outer margin", "8"],
  ];
  for (const [name, value] of layoutFields) {
    await page.getByRole("spinbutton", { name, exact: true }).fill(value);
  }
  const stored = await savedDraft(page);
  await rowsPerSection.fill("0");
  await page.getByRole("spinbutton", { name: "Bead Group width", exact: true }).fill("1");
  await page.getByRole("button", { name: "Crochet Row 1, Bead Group 1, (2)IB" }).click();
  await input(page).fill("pending");
  assert.equal(await savedDraft(page), stored);

  // Differently formatted JSON exposes any rewrite on mount in Strict Mode.
  const seeded = JSON.stringify(JSON.parse(stored), null, 2);
  await seedDraft(page, seeded);
  const pendingSource = source.replace("Palette Sample", "Unsubmitted change");
  await page.reload();
  assert.equal(await savedDraft(page), seeded);
  await paste.fill(pendingSource);
  await page.reload();
  assert.equal(await paste.inputValue(), pendingSource);
  assert.equal(await paste.getAttribute("aria-invalid"), null);

  const storageState = await page.context().storageState();
  await page.close();
  const reopened = await browser.newPage({ storageState });
  t.after(() => reopened.close());
  await reopened.goto(url);
  assert.equal(await reopened.getByLabel("Bead-n-String webpage text").inputValue(), pendingSource);
  assert.ok(await reopened.getByRole("heading", { name: "Palette Sample" }).isVisible());
  assert.ok(await reopened.getByText(/These charts show the last successfully imported Pattern/).isVisible());
  await reopened.getByText("Swatches", { exact: true }).click();
  for (const [letter, value] of Object.entries({ A: " #aBc ", B: "invalid", C: "" })) {
    assert.equal(await reopened.getByLabel(`Hex for Bead Letter ${letter}`).inputValue(), value);
  }
  assert.ok(await batchButton(reopened).isDisabled());
  assert.equal(await stroke(reopened, "#aa2200").count(), 1);
  assert.ok(await reopened.getByText("(2)IB", { exact: true }).isVisible());
  await reopened.getByText("Indicator Beads", { exact: true }).click();
  assert.equal(await reopened.getByLabel("Indicator Bead Letter").inputValue(), "B");
  assert.equal(await reopened.getByLabel("Crochet Rows per Stringing Section").inputValue(), "1");
  assert.equal(await reopened.getByRole("checkbox", { name: "Merge final partial section" }).isChecked(), false);
  await reopened.getByText("Chart Layout", { exact: true }).click();
  for (const [name, value] of layoutFields) {
    assert.equal(await reopened.getByRole("spinbutton", { name, exact: true }).inputValue(), value);
  }
  await assertClosed(reopened);
  assert.ok(await reopened.getByRole("table", { name: "Shopping list discrepancies" }).isVisible());
});

test("a rejected first import and a draft without Chart Layout Settings both reopen", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(url);
  assert.equal(await savedDraft(page), null);
  const paste = page.getByLabel("Bead-n-String webpage text");
  const valid = "Download PDF\nFirst Pattern\nDesign Info\nHeight: 1 row\nInstructions\nSection 1\n2A";
  const invalid = valid.replace("2A", "0A");
  const submit = page.getByRole("button", { name: "Import Pattern", exact: true });
  await paste.fill(invalid);
  await submit.click();
  await page.reload();
  assert.equal(await paste.inputValue(), invalid);
  assert.match(await page.getByRole("alert").innerText(), /row 1.*0A.*positive/);
  assert.equal(await batchButton(page).count(), 0);

  await paste.fill(valid);
  await submit.click();
  const draft = JSON.parse(await savedDraft(page));
  delete draft.layout;
  const legacy = JSON.stringify(draft);
  await seedDraft(page, legacy);
  await page.reload();
  assert.ok(await page.getByRole("heading", { name: "First Pattern" }).isVisible());
  await page.getByText("Chart Layout", { exact: true }).click();
  assert.equal(await page.getByRole("spinbutton", { name: "Bead Group width", exact: true }).inputValue(), "49");
  assert.equal(await savedDraft(page), legacy);
});

test("an ordinary write failure leaves the older draft intact and retries on the next durable edit", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abc" });
  const previous = await savedDraft(page);
  await page.evaluate(interceptDraftStorage, { key: draftKey });
  await page.evaluate(() => { window.denyDraftWrites = true; });
  await setSwatches(page, { A: "#def" });
  const unsaved = page.getByRole("alert").filter({ hasText: /Recent changes are unsaved/ });
  assert.ok(await unsaved.isVisible());
  assert.equal(await savedDraft(page), previous);
  assert.equal(await page.getByLabel("Hex for Bead Letter A").inputValue(), "#def");

  await page.evaluate(() => { window.denyDraftWrites = false; });
  const rows = page.getByLabel("Crochet Rows per Stringing Section");
  await rows.fill("0");
  assert.equal(await savedDraft(page), previous);
  assert.ok(await unsaved.isVisible());
  await rows.fill("2");
  assert.equal(await unsaved.count(), 0);
  await page.reload();
  await page.getByText("Swatches", { exact: true }).click();
  assert.equal(await page.getByLabel("Hex for Bead Letter A").inputValue(), "#def");
  assert.equal(await rows.inputValue(), "2");
});

test("malformed, unsupported, and unreconstructable drafts are protected until explicit replacement", async (t) => {
  const page = await openPattern(t);
  const valid = JSON.parse(await savedDraft(page));
  const unusableDrafts = [
    "{ ",
    JSON.stringify({ ...valid, version: 2 }),
    JSON.stringify({ ...valid, accepted: { ...valid.accepted, source: "" } }),
  ];
  const paste = page.getByLabel("Bead-n-String webpage text");
  const replace = page.getByRole("button", { name: "Replace saved draft with current workspace" });
  for (const value of unusableDrafts) {
    await seedDraft(page, value);
    await page.reload();
    assert.equal(await paste.inputValue(), "");
    assert.ok(await page.getByRole("alert").filter({ hasText: /Automatic saving is paused/ }).isVisible());
    await paste.fill(valid.source);
    await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
    assert.ok(await page.getByRole("heading", { name: "Synthetic Outline editor" }).isVisible());
    assert.equal(await savedDraft(page), value);
    await replace.click();
    assert.equal(await replace.count(), 0);
    await page.reload();
    assert.equal(await paste.inputValue(), valid.source);
    assert.ok(await page.getByRole("heading", { name: "Synthetic Outline editor" }).isVisible());
  }
});

test("a denied read stays protected through Discard anyway and a failed explicit replacement", async (t) => {
  const page = await openPattern(t);
  const previous = await savedDraft(page);
  await page.addInitScript(interceptDraftStorage, { key: draftKey, denyReads: true });
  await page.reload();
  const paste = page.getByLabel("Bead-n-String webpage text");
  assert.equal(await paste.inputValue(), "");
  await page.evaluate(() => { window.denyDraftReads = false; });
  await paste.fill("In-memory paste");
  assert.equal(await savedDraft(page), previous);

  await page.evaluate(() => { window.denyDraftWrites = true; });
  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Replace saved draft and start New Pattern" }).click();
  assert.ok(await dialog.getByRole("alert").filter({ hasText: /empty draft could not be saved/ }).isVisible());
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  assert.ok(await dialog.getByRole("alert").filter({ hasText: /empty draft could not be saved/ }).isVisible());
  assert.equal(await savedDraft(page), previous);
  await page.evaluate(() => { window.denyDraftWrites = false; });
  await dialog.getByRole("button", { name: "Discard anyway" }).click();
  const older = page.getByRole("alert").filter({ hasText: /older draft may reappear/ });
  assert.ok(await older.isVisible());
  assert.equal(await paste.inputValue(), "");
  assert.equal(await savedDraft(page), previous);

  await paste.fill("Replacement paste");
  assert.equal(await savedDraft(page), previous);
  const replace = page.getByRole("button", { name: "Replace saved draft with current workspace" });
  await page.evaluate(() => { window.denyDraftWrites = true; });
  await replace.click();
  assert.ok(await page.getByRole("alert").filter({ hasText: /could not be replaced/ }).isVisible());
  assert.equal(await paste.inputValue(), "Replacement paste");
  assert.equal(await savedDraft(page), previous);
  await page.evaluate(() => { window.denyDraftWrites = false; });
  await replace.click();
  assert.equal(await replace.count(), 0);
  assert.equal(JSON.parse(await savedDraft(page)).source, "Replacement paste");
  await paste.fill("Autosave resumed");
  assert.equal(JSON.parse(await savedDraft(page)).source, "Autosave resumed");
});

test("confirmed New Pattern replaces a protected draft and restores autosave", async (t) => {
  const page = await openPattern(t);
  const { source } = JSON.parse(await savedDraft(page));
  const unreadable = "{ ";
  const paste = page.getByLabel("Bead-n-String webpage text");
  const rows = page.getByLabel("Crochet Rows per Stringing Section");
  const merge = page.getByRole("checkbox", { name: "Merge final partial section" });
  const width = page.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const replace = page.getByRole("button", { name: "Replace saved draft with current workspace" });
  const newPattern = page.getByRole("button", { name: "New Pattern", exact: true });
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Replace saved draft and start New Pattern" });
  const importPattern = page.getByRole("button", { name: "Import Pattern", exact: true });

  for (const retry of [false, true]) {
    await seedDraft(page, unreadable);
    await page.reload();
    await paste.fill(source);
    await importPattern.click();
    await rows.fill("2");
    await merge.uncheck();
    await page.getByText("Chart Layout", { exact: true }).click();
    await width.fill("60");
    assert.equal(await savedDraft(page), unreadable);

    await newPattern.click();
    await confirm.waitFor();
    assert.equal(await savedDraft(page), unreadable);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(await paste.inputValue(), source);
    assert.equal(await savedDraft(page), unreadable);

    await page.evaluate(interceptDraftStorage, { key: draftKey });
    await page.evaluate((denyWrites) => { window.denyDraftWrites = denyWrites; }, retry);
    await newPattern.click();
    await confirm.click();
    if (retry) {
      assert.equal(await savedDraft(page), unreadable);
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      assert.equal(await paste.inputValue(), source);
      assert.equal(await width.inputValue(), "60");
      await newPattern.click();
      await confirm.click();
      await page.evaluate(() => { window.denyDraftWrites = false; });
      await dialog.getByRole("button", { name: "Retry", exact: true }).click();
    }
    assert.equal(await paste.inputValue(), "");
    assert.equal(await replace.count(), 0);
    const resetDraft = JSON.parse(await savedDraft(page));
    assert.equal(resetDraft.source, "");
    assert.equal(resetDraft.accepted, undefined);
    assert.deepEqual(resetDraft.grouping, { rowsPerSection: 2, mergeFinalPartialSection: false });
    assert.equal(resetDraft.layout.groupWidth, 60);
    await paste.fill("Autosave resumed");
    assert.equal(JSON.parse(await savedDraft(page)).source, "Autosave resumed");
    await page.reload();
    assert.equal(await paste.inputValue(), "Autosave resumed");
    assert.equal(await batchButton(page).count(), 0);
    await paste.fill(source);
    await importPattern.click();
    await page.getByText("Chart Layout", { exact: true }).click();
    assert.equal(await rows.inputValue(), "2");
    assert.equal(await merge.isChecked(), false);
    assert.equal(await width.inputValue(), "60");
  }
});

test("New Pattern preserves the current workspace on a failed write and Retry saves the reset", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abc" });
  await applyOutline(page, group(page, 1), "#a20");
  await page.getByText("Chart Layout", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "Bead Group width", exact: true }).fill("32");
  const previous = await savedDraft(page);
  const paste = page.getByLabel("Bead-n-String webpage text");
  const accepted = await paste.inputValue();
  await page.evaluate(interceptDraftStorage, { key: draftKey });
  await page.evaluate(() => { window.denyDraftWrites = true; });
  const dialog = page.getByRole("dialog");
  const newPattern = page.getByRole("button", { name: "New Pattern", exact: true });
  const confirm = dialog.getByRole("button", { name: "Discard and start New Pattern" });
  await newPattern.click();
  await confirm.click();
  assert.ok(await dialog.getByRole("alert").filter({ hasText: /empty draft could not be saved/ }).isVisible());
  assert.equal(await savedDraft(page), previous);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await paste.inputValue(), accepted);
  assert.equal(await stroke(page, "#aa2200").count(), 1);
  assert.ok(await batchButton(page).isEnabled());

  await newPattern.click();
  await confirm.click();
  await page.evaluate(() => { window.denyDraftWrites = false; });
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await page.reload();
  assert.equal(await paste.inputValue(), "");
  assert.equal(await batchButton(page).count(), 0);
  const nextSource = await readFile(new URL("../src/lib/fixtures/reordered-original-swatches.txt", import.meta.url), "utf8");
  await paste.fill(nextSource.replace("4C 3A", "4C 9007199254740991A"));
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
  await setSwatches(page, {});
  assert.equal(await page.getByLabel("Hex for Bead Letter A").inputValue(), "#0000ab");
  assert.equal(await stroke(page, "#aa2200").count(), 0);
  assert.ok(await page.getByText(/These charts use a temporary layout/).isVisible());
  assert.ok(await batchButton(page).isDisabled());
});

test("Discard anyway clears only the current workspace and autosave resumes after a durable edit", async (t) => {
  const page = await openPattern(t);
  const previous = await savedDraft(page);
  await page.evaluate(interceptDraftStorage, { key: draftKey });
  await page.evaluate(() => { window.denyDraftWrites = true; });
  await page.getByRole("button", { name: "New Pattern", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Discard and start New Pattern" }).click();
  await page.evaluate(() => { window.denyDraftWrites = false; });
  await dialog.getByRole("button", { name: "Discard anyway" }).click();

  const paste = page.getByLabel("Bead-n-String webpage text");
  assert.equal(await paste.inputValue(), "");
  assert.equal(await batchButton(page).count(), 0);
  assert.ok(await isFocused(paste));
  const warning = page.getByRole("alert").filter({ hasText: /older draft may reappear/ });
  assert.ok(await warning.isVisible());
  assert.equal(await savedDraft(page), previous);

  await paste.fill("Fresh paste");
  assert.equal(await warning.count(), 0);
  await page.reload();
  assert.equal(await paste.inputValue(), "Fresh paste");
  assert.equal(await batchButton(page).count(), 0);
});

test("Re-import with identical durable values leaves the saved draft alone", async (t) => {
  const page = await openPattern(t);
  await applyOutline(page, group(page, 2), "#123");
  await applyOutline(page, group(page, 1), "#abc");
  const previous = await savedDraft(page);
  await page.evaluate(interceptDraftStorage, { key: draftKey });
  await page.evaluate(() => { window.denyDraftWrites = true; });
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();

  assert.equal(await page.getByRole("alert").filter({ hasText: /Recent changes are unsaved/ }).count(), 0);
  assert.equal(await savedDraft(page), previous);
  assert.equal(await stroke(page, "#112233").count(), 1);
  assert.equal(await stroke(page, "#aabbcc").count(), 1);
});

test("a large Crochet Rows per Stringing Section preference reopens as editable digits", async (t) => {
  const page = await openPattern(t);
  const rows = page.getByLabel("Crochet Rows per Stringing Section");
  const largeValue = "1000000000000000000000";
  await rows.fill(largeValue);
  await page.reload();
  assert.equal(await rows.inputValue(), largeValue);
  assert.equal(await rows.getAttribute("aria-invalid"), null);
});

test("creates and paints a native Pattern while retaining the import workspace and its draft", async (t) => {
  const page = await openPattern(t);
  const source = page.getByLabel("Bead-n-String webpage text");
  const imported = await source.inputValue();
  const native = page.getByRole("button", { name: "Native Pattern editor", exact: true });
  const importWorkspace = page.getByRole("button", { name: "Import workspace", exact: true });
  await native.click();

  const name = page.getByRole("textbox", { name: "Pattern name" });
  const create = page.getByRole("button", { name: "Create Pattern", exact: true });
  await name.fill("   ");
  await create.click();
  assert.equal(await page.getByRole("alert").textContent(), "Enter a Pattern name.");
  await name.fill("Seam motif");
  await create.click();
  await page.getByRole("heading", { name: "Seam motif" }).waitFor();
  assert.ok(await isFocused(page.getByRole("heading", { name: "Seam motif" })));
  assert.ok(await page.getByText("95 stitches around · 38 Design Rows · 8/0 beads · 4-row taper").isVisible());

  const slot = (id) => page.locator('[data-position-id="' + id + '"]');
  const color = (id) => slot(id).getAttribute("aria-description");
  const guide = page.getByRole("checkbox", { name: "Center guide" });
  assert.ok(await guide.isChecked());
  await guide.uncheck();
  assert.equal(await page.locator(".native-center-guide").count(), 0);
  await guide.check();
  assert.equal(await color("1:2"), "Unassigned");
  assert.match(await slot("1:2").getAttribute("aria-label"), /First-Row Marker/);

  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("invalid");
  await page.getByRole("button", { name: "Add Swatch" }).click();
  assert.equal(await page.getByRole("alert").textContent(), "Use #RGB or #RRGGBB.");
  for (const hex of ["#abc", "#b25", "#194"]) {
    await page.getByRole("textbox", { name: "Swatch hex color" }).fill(hex);
    await page.getByRole("button", { name: "Add Swatch" }).click();
  }
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  await swatch.selectOption("A");
  await page.getByRole("button", { name: "Fill all" }).click();
  assert.equal(await color("38:95"), "Bead Letter A");
  assert.match(await slot("35:35").getAttribute("aria-label"), /Skipped Stitch/);
  await slot("35:35").click();
  assert.equal(await color("35:35"), null);

  await swatch.selectOption("B");
  await slot("1:1").click();
  await page.keyboard.press("ArrowRight");
  assert.ok(await isFocused(slot("1:2")));
  await page.keyboard.press("Space");
  for (const id of ["1:96", "2:1", "1:5"]) await slot(id).click();
  await page.getByRole("combobox", { name: "Indicator Bead Swatch" }).selectOption("B");
  assert.equal(await color("35:34"), "Bead Letter B");
  assert.equal(await color("38:37"), "Bead Letter B");
  assert.equal(await color("38:96"), "Bead Letter B");

  const offset = page.getByRole("slider", { name: "Seam Offset" });
  await offset.focus();
  await offset.press("ArrowRight");
  await offset.press("ArrowRight");
  const firstRowOrder = () => page.locator('[data-position-id^="1:"]').evaluateAll((positions) =>
    positions.map((position) => position.dataset.positionId));
  assert.deepEqual((await firstRowOrder()).slice(-3), ["1:96", "1:1", "1:2"]);
  assert.equal(await color("1:2"), "Bead Letter B");
  const x = (id) => slot(id).evaluate((node) => node.getBoundingClientRect().x);
  assert.ok(Math.abs(await x("1:1") - await x("2:1")) < Math.abs(await x("1:1") - await x("2:2")));
  await slot("1:1").focus();
  await page.keyboard.press("ArrowDown");
  assert.ok(await isFocused(slot("2:1")));

  await swatch.selectOption("C");
  await page.getByRole("button", { name: "Fill connected area" }).click();
  await slot("1:96").click();
  for (const id of ["1:1", "1:2", "1:96", "2:1"]) assert.equal(await color(id), "Bead Letter C");
  assert.equal(await color("1:5"), "Bead Letter B");
  await page.getByRole("button", { name: "Paint bead" }).click();
  await slot("35:34").click();
  assert.match(await slot("35:34").getAttribute("aria-label"), /Indicator Bead/);
  assert.equal(await color("38:37"), "Bead Letter C");
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#269");
  await page.getByRole("button", { name: "Update Swatch" }).click();
  for (const id of ["35:34", "38:1", "38:96"]) {
    assert.equal(await nativeFill(slot(id)), "rgb(34, 102, 153)");
  }

  await page.getByRole("button", { name: "Create another Pattern" }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.ok(await isFocused(page.getByRole("button", { name: "Create another Pattern" })));
  assert.equal(await color("1:2"), "Bead Letter C");

  await importWorkspace.click();
  assert.equal(await source.inputValue(), imported);
  await source.fill(imported.replace("2A 2A", "3A 2A"));
  await page.getByRole("button", { name: "Re-import Pattern", exact: true }).click();
  await page.getByRole("button", { name: /Crochet Row 1, Bead Group 1, \(3\)A/ }).waitFor();
  await native.click();
  assert.equal(await color("1:2"), "Bead Letter C");
  assert.equal(await offset.inputValue(), "2");
  assert.equal(await nativeFill(slot("1:2")), "rgb(34, 102, 153)");
  await swatch.selectOption("A");
  await page.getByRole("button", { name: "Fill all" }).click();
  assert.equal(await color("1:2"), "Bead Letter A");
  assert.equal(await color("38:37"), "Bead Letter A");

  await page.getByRole("button", { name: "Create another Pattern" }).click();
  await name.fill("Fresh Pattern");
  await create.click();
  await page.getByRole("heading", { name: "Fresh Pattern" }).waitFor();
  assert.equal(await color("1:2"), "Unassigned");
  assert.equal(await offset.inputValue(), "0");
  assert.ok(await swatch.isDisabled());

  await page.reload();
  assert.equal(await source.inputValue(), imported.replace("2A 2A", "3A 2A"));
  await page.getByRole("button", { name: /Crochet Row 1, Bead Group 1, \(3\)A/ }).waitFor();
});

async function openNativePainting(t, viewport = { width: 1920, height: 1080 }, name) {
  const page = await browser.newPage({ viewport });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await createNativePainting(page, url, name);
  return page;
}

const waitForNativePaint = (page, id) =>
  page.locator('[data-position-id="' + id + '"][aria-description="Bead Letter B"]').waitFor({ state: "attached" });

const linePaintIds = (page) => page.locator("[data-line-preview]").evaluateAll(nodes =>
  nodes.map(node => node.dataset.linePreview).sort());

test("Paint Row previews an entire shifted Display Band and applies one undoable edit", async (t) => {
  const page = await browser.newPage({ viewport: { width: 820, height: 900 } });
  t.after(() => page.close());
  page.setDefaultTimeout(3000);
  await createNativePainting(page, url);
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  await swatch.selectOption("A");
  await nativeSlot(page, "1:1").click();
  await swatch.selectOption("B");
  const slider = page.getByLabel("Seam Offset");
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  await nativeButton(page, "Paint Row").click();

  const expected = ["1:1", "1:2", ...Array.from({ length: 93 }, (_, index) => `2:${index + 3}`)].sort();
  await nativeSlot(page, "2:3").hover();
  assert.deepEqual(await linePaintIds(page), expected);
  assert.ok(await page.getByText("95 eligible beads", { exact: true }).isVisible());
  await nativeSlot(page, "1:2").hover();
  assert.deepEqual(await linePaintIds(page), expected);
  assert.equal(await nativeColor(page, "1:1"), "Bead Letter A");
  assert.equal(await nativeColor(page, "2:95"), "Unassigned");
  const bead = await nativeSlot(page, "1:2").boundingBox();
  const outline = await page.locator('[data-line-preview="1:2"]').boundingBox();
  assert.ok(Math.abs(bead.x - outline.x) < 0.1 && Math.abs(bead.y - outline.y) < 0.1);

  await nativeSlot(page, "1:2").click();
  const painted = () => page.locator('.native-bead[aria-description="Bead Letter B"]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.positionId).sort());
  assert.deepEqual(await painted(), expected);
  await nativeSlot(page, "1:2").click();
  await nativeButton(page, "Undo").click();
  assert.deepEqual(await painted(), []);
  assert.equal(await nativeColor(page, "1:1"), "Bead Letter A");
  assert.equal(await nativeColor(page, "2:3"), "Unassigned");
  await nativeButton(page, "Redo").click();
  assert.deepEqual(await painted(), expected);
});

test("Paint Column previews from a Skipped Stitch and supports keyboard activation across stagger phases", async (t) => {
  const page = await openNativePainting(t);
  await page.getByRole("combobox", { name: "Indicator Bead Swatch" }).selectOption("A");
  await nativeButton(page, "Paint Column").click();
  const expected = Array.from({ length: 34 }, (_, index) => `${index + 1}:35`).sort();
  await nativeSlot(page, "35:35").hover();
  assert.deepEqual(await linePaintIds(page), expected);
  assert.ok(await page.getByText("34 eligible beads", { exact: true }).isVisible());
  await nativeSlot(page, "35:35").click();
  assert.equal(await nativeColor(page, "1:35"), "Bead Letter B");
  assert.equal(await nativeColor(page, "35:35"), null);
  const linked = page.locator('.native-indicator, button[data-position-id^="38:"]');
  assert.deepEqual(await linked.evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute("aria-description")))]), ["Bead Letter A"]);
  await nativeButton(page, "Undo").click();

  await nativeSlot(page, "35:34").press("ArrowRight");
  assert.ok(await isFocused(nativeSlot(page, "35:36")));
  await nativeSlot(page, "32:35").press("ArrowDown");
  assert.ok(await isFocused(nativeSlot(page, "33:35")));
  assert.deepEqual(await linePaintIds(page), expected);
  await page.keyboard.press("Enter");
  assert.equal(await nativeColor(page, "1:35"), "Bead Letter B");
  await nativeButton(page, "Undo").click();
  await nativeSlot(page, "32:35").press("ArrowDown");
  await nativeSlot(page, "33:37").hover();
  assert.ok((await linePaintIds(page)).includes("33:37"));
  await page.keyboard.down("Space");
  assert.deepEqual(await linePaintIds(page), expected);
  assert.equal(await nativeColor(page, "1:35"), "Unassigned");
  await nativeSlot(page, "33:38").hover();
  await page.keyboard.up("Space");
  assert.deepEqual(await linePaintIds(page), expected);
  assert.equal(await nativeColor(page, "1:35"), "Bead Letter B");
  await nativeButton(page, "Undo").click();
  assert.equal(await nativeColor(page, "1:35"), "Unassigned");
  assert.deepEqual(await linePaintIds(page), []);
});

test("Paint Column uses fitted centers in a restored 3/4/3 Pattern and preserves history for empty lines", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(url);
  await nativeButton(page, "Native Pattern editor").click();
  await nativeButton(page, "Restore a backup").click();
  await chooseNativeBackup(page, {
    format: "bead-chart-generator:native-pattern",
    version: 1,
    pattern: {
      name: "Fitted columns",
      geometry: {
        dimensions: { stitchesAround: 3, designRowCount: 3, beadSize: "8/0", bottomDepth: 0 },
        firstRowMarkerId: "1:2",
        designRows: [3, 4, 3].map((width, index) => ({
          rowNumber: index + 1,
          slots: Array.from({ length: width }, (_, column) => ({
            id: `${index + 1}:${column + 1}`, slotNumber: column + 1, role: "bead",
          })),
        })),
      },
      swatches: { A: "#aabbcc" },
      paint: {},
      showFirstRowMarker: true,
    },
  });
  await nativeButton(page, "Restore Pattern").click();
  await page.getByRole("slider", { name: "Seam Offset" }).press("ArrowRight");
  await nativeButton(page, "Paint Column").click();
  const left = await nativeSlot(page, "2:4").boundingBox();
  const right = await nativeSlot(page, "1:1").boundingBox();
  assert.equal(right.y, left.y);
  assert.ok(Math.abs(right.x - left.x - left.width) < 0.1);

  for (const [id, expected] of [["2:4", ["2:1", "2:4"]], ["1:1", ["1:1"]]]) {
    await nativeSlot(page, id).hover();
    assert.deepEqual(await linePaintIds(page), expected);
    await nativeSlot(page, id).click();
    assert.equal(await nativeColor(page, id), "Bead Letter A");
  }
  await nativeButton(page, "Undo").click();
  await nativeSlot(page, "2:4").click(); // Already A, with a Redo available.
  assert.ok(await nativeButton(page, "Redo").isEnabled());
  await nativeButton(page, "Paint Row").click();
  await nativeSlot(page, "3:1").hover();
  assert.deepEqual(await linePaintIds(page), []);
  assert.ok(await page.getByText("No eligible beads in this line", { exact: true }).isVisible());
  await nativeSlot(page, "3:1").click();
  assert.ok(await nativeButton(page, "Redo").isEnabled());
  await nativeButton(page, "Redo").click();
  assert.equal(await nativeColor(page, "1:1"), "Bead Letter A");
  await nativeButton(page, "Save Pattern").click();
  await nativeSlot(page, "3:1").click();
  assert.ok(await page.getByText("Saved to this browser", { exact: true }).isVisible());
});

test("line paint waits for a Swatch and clears mouse previews in gaps or outside the canvas", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(url);
  await nativeButton(page, "Native Pattern editor").click();
  await page.getByLabel("Pattern name").fill("Line preview");
  await nativeButton(page, "Create Pattern").click();
  await nativeButton(page, "Paint Column").click();
  const target = nativeSlot(page, "1:10");
  await target.hover();
  assert.ok(await page.getByText("Add a Swatch to paint a line.", { exact: true }).isVisible());
  assert.deepEqual(await linePaintIds(page), []);
  await page.getByLabel("Swatch hex color").fill("#abc");
  await nativeButton(page, "Add Swatch").click();
  await target.hover();
  assert.ok((await linePaintIds(page)).includes("1:10"));
  const [x, y] = await beadCenter(page, "1:10");
  const { width } = await target.boundingBox();
  const gap = [x + width / 2, y];
  assert.equal(await nativeHit(page, gap), undefined);
  await page.mouse.move(...gap);
  assert.deepEqual(await linePaintIds(page), []);
  await target.hover();
  await nativeButton(page, "Paint Column").hover();
  assert.deepEqual(await linePaintIds(page), []);
});

test("touch line confirmation survives a pan, cancellation and saving, and expires when the view or Swatch changes", async (t) => {
  const page = await openExtraLargeTouchCanvas(t);
  await page.clock.install();
  await nativeButton(page, "Paint Row").click();
  const centerOf = async (id) => {
    // A bead inside the scrollport can still be under the sticky row label.
    await nativeSlot(page, id).evaluate(node => node.scrollIntoView({ block: "center", inline: "center" }));
    const center = await beadCenter(page, id);
    assert.equal(await nativeHit(page, center), id);
    return center;
  };
  const tap = async (id) => page.touchscreen.tap(...await centerOf(id));
  const cdp = await page.context().newCDPSession(page);
  const id = "21:30";
  const [x, y] = await centerOf(id);
  await page.touchscreen.tap(x, y);
  const pending = await linePaintIds(page);
  assert.ok(pending.includes(id));
  const scroller = page.getByRole("region", { name: "Design canvas" });
  const startScroll = await scroller.evaluate(node => node.scrollLeft);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let step = 1; step <= 5; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: x - step * 30, y }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForFunction(start => document.querySelector(".native-canvas-scroll").scrollLeft > start, startScroll);
  assert.deepEqual(await linePaintIds(page), pending);
  assert.equal(await nativeColor(page, id), "Unassigned");

  const [cancelX, cancelY] = await centerOf(id);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cancelX, y: cancelY }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  assert.deepEqual(await linePaintIds(page), pending);
  await nativeButton(page, "Save Pattern").click();
  assert.deepEqual(await linePaintIds(page), pending);
  assert.deepEqual((await storedPatterns(page))[0].pattern.paint, {});

  await tap("22:30");
  assert.ok((await linePaintIds(page)).includes("22:30"));
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");

  await page.getByLabel("Swatch hex color").fill("#123456");
  await nativeButton(page, "Update Swatch").click();
  assert.deepEqual(await linePaintIds(page), []);
  await tap("22:30");
  const afterUpdate = await linePaintIds(page);
  assert.ok(afterUpdate.includes("22:30"));
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");
  await page.clock.fastForward(30_000);
  assert.equal((await storedPatterns(page))[0].pattern.swatches.B, "#123456");
  assert.deepEqual((await storedPatterns(page))[0].pattern.paint, {});
  assert.deepEqual(await linePaintIds(page), afterUpdate);
  await page.keyboard.press("Escape");
  assert.deepEqual(await linePaintIds(page), []);
  await tap("22:30");
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");

  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  assert.deepEqual(await linePaintIds(page), []);
  await tap("22:30");
  await page.getByRole("slider", { name: "Seam Offset" }).press("ArrowLeft");
  assert.deepEqual(await linePaintIds(page), []);
  await tap("22:30");
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");
  await nativeButton(page, "Import workspace").click();
  await nativeButton(page, "Native Pattern editor").click();
  await tap("22:30");
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");
  await tap("22:30");
  assert.deepEqual(await linePaintIds(page), []);
  assert.equal(await nativeColor(page, "22:30"), "Bead Letter A");
  assert.equal(await nativeColor(page, id), "Unassigned");
  await nativeButton(page, "Undo").click();
  assert.equal(await nativeColor(page, "22:30"), "Unassigned");
});

test("rotated tips resolve at every size and support clicks, touch and sampled strokes at offset 94", async (t) => {
  const page = await browser.newPage({ viewport: { width: 1150, height: 900 }, hasTouch: true });
  t.after(() => page.close());
  await createNativePainting(page, url);
  await nativeSlot(page, "1:1").press("ArrowRight");
  assert.ok(await nativeSlot(page, "1:2").evaluate(node =>
    node.matches(":focus-visible.native-marker") && getComputedStyle(node, "::after").content !== "none"));
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  const size = page.getByRole("combobox", { name: "Cell size" });
  const bead = nativeSlot(page, "21:11");
  for (const key of ["Home", "ArrowRight", "End"]) {
    await slider.press(key);
    for (const value of ["small", "standard", "large", "extra-large"]) {
      await size.selectOption(value);
      await bead.evaluate(node => node.scrollIntoView({ block: "center", inline: "center" }));
      const hits = await bead.evaluate(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [[0, 0], [0.57, -0.28], [-0.57, 0.28], [0.05, -0.66], [-0.05, 0.66], [0.5, 0]].map(([dx, dy]) =>
          document.elementFromPoint(x + width * (0.5 + dx), y + height / 2 + width * dy)
            ?.closest(".native-slot")?.dataset.positionId ?? null);
      });
      assert.deepEqual(hits, [...Array(5).fill("21:11"), null], key + " " + value);
    }
  }
  const [x, y] = await beadCenter(page, "21:11");
  const { width } = await bead.boundingBox();
  await page.mouse.click(x + width / 2, y);
  const gutter = await page.locator(".native-row-number").first().boundingBox();
  assert.equal(await nativeHit(page, [gutter.x + gutter.width / 2, y]), undefined);
  assert.equal(await nativeColor(page, "21:11"), "Unassigned");
  await page.mouse.click(x + width * 0.57, y - width * 0.28);
  assert.equal(await nativeColor(page, "21:11"), "Bead Letter B");
  assert.equal(await nativeColor(page, "21:12"), "Unassigned");
  // A second contact must not redirect the primary tap. Cancellation retires
  // the contact even if the browser subsequently dispatches a click.
  await bead.evaluate(node => {
    function send(type, id, pointerId) {
      const target = document.querySelector(`[data-position-id="${id}"]`);
      const box = target.getBoundingClientRect();
      node.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerType: "touch", pointerId, isPrimary: pointerId === 7,
        clientX: box.x + box.width / 2, clientY: box.y + box.height / 2,
      }));
    }
    send("pointerdown", "21:8", 7);
    send("pointerdown", "21:9", 8);
    send("click", "21:8", 7);
    send("pointerdown", "21:9", 7);
    send("pointercancel", "21:9", 7);
    send("click", "21:9", 7);
  });
  assert.equal(await nativeColor(page, "21:8"), "Bead Letter B");
  assert.equal(await nativeColor(page, "21:9"), "Unassigned");
  await page.touchscreen.tap(x - width * 1.57, y + width * 0.28);
  assert.equal(await nativeColor(page, "21:10"), "Bead Letter B");
  await page.mouse.move(...await beadCenter(page, "21:12"));
  await page.mouse.down();
  await page.mouse.move(x + width * 1.57, y - width * 0.28);
  await page.mouse.up();
  assert.equal(await nativeColor(page, "21:13"), "Unassigned");
  await page.mouse.move(...await beadCenter(page, "21:12"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "21:16"));
  await page.mouse.up();
  for (let slot = 12; slot <= 16; slot++) assert.equal(await nativeColor(page, "21:" + slot), "Bead Letter B");
});

async function openExtraLargeTouchCanvas(t) {
  const page = await browser.newPage({ viewport: { width: 1150, height: 900 }, hasTouch: true });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await createNativePainting(page, url);
  await page.getByRole("combobox", { name: "Cell size" }).selectOption("extra-large");
  await page.getByRole("slider", { name: "Seam Offset" }).press("End");
  return page;
}

async function touchSource(page, id = "21:30") {
  const bead = nativeSlot(page, id);
  await bead.evaluate(node => node.scrollIntoView({ block: "center", inline: "center" }));
  const [x, y] = await beadCenter(page, id);
  const { width } = await bead.boundingBox();
  const tip = [x + width * 0.57, y - width * 0.28];
  assert.equal(await nativeHit(page, tip), id);
  return { center: [x, y], tip };
}

test("#60 touch tap paints and focuses the same projecting bead", async (t) => {
  const page = await openExtraLargeTouchCanvas(t);
  const { tip } = await touchSource(page);
  await page.touchscreen.tap(...tip);
  assert.equal(await nativeColor(page, "21:30"), "Bead Letter B");
  assert.equal(await nativeColor(page, "21:31"), "Unassigned");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.positionId), "21:30");
});

test("#60 touch pans from an unselected tip beside a selected bead", async (t) => {
  const page = await openExtraLargeTouchCanvas(t);
  const selected = nativeSlot(page, "21:30");
  await selected.click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await selected.click();
  assert.deepEqual(await motifSelectionIds(page), ["21:30"]);

  const { tip: [x, y] } = await touchSource(page, "21:29");
  const scroller = page.getByRole("region", { name: "Design canvas" });
  const startScroll = await scroller.evaluate(node => node.scrollLeft);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let step = 1; step <= 6; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: x - step * 30, y }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForFunction(start => document.querySelector(".native-canvas-scroll").scrollLeft > start, startScroll);
  assert.deepEqual(await motifSelectionIds(page), ["21:30"]);
  assert.equal(await nativeColor(page, "21:29"), "Unassigned");
  assert.equal(await nativeColor(page, "21:30"), "Bead Letter B");
});

for (const operation of ["Move", "Duplicate"]) {
  test(`#60 touch ${operation} works from the center and projecting tip`, async (t) => {
    for (const origin of ["center", "tip"]) {
      await t.test(origin, async (t) => {
        const page = await openExtraLargeTouchCanvas(t);
        await nativeSlot(page, "21:30").click();
        await page.getByRole("button", { name: "Select motif", exact: true }).click();
        await nativeSlot(page, "21:30").click();
        assert.deepEqual(await motifSelectionIds(page), ["21:30"]);
        if (operation === "Duplicate") await page.getByRole("button", { name: operation, exact: true }).click();

        const source = await touchSource(page);
        const [x, y] = source[origin];
        const [endX] = await beadCenter(page, "21:36");
        const cdp = await page.context().newCDPSession(page);
        const preview = page.locator(".native-motif-preview");
        async function dragToPreview() {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
          for (let step = 1; step <= 6; step++) {
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchMove", touchPoints: [{ x: x + (endX - source.center[0]) * step / 6, y }],
            });
          }
          await preview.waitFor();
        }

        await dragToPreview();
        if (operation === "Duplicate" && origin === "tip") {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
          await preview.waitFor({ state: "hidden" });
          assert.deepEqual(await motifSelectionIds(page), ["21:30"]);
          assert.equal(await nativeColor(page, "21:30"), "Bead Letter B");
          assert.equal(await nativeColor(page, "21:36"), "Unassigned");
          assert.equal(await page.getByRole("button", { name: operation, exact: true }).getAttribute("aria-pressed"), "true");
          await dragToPreview();
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await preview.waitFor({ state: "hidden" });
        assert.deepEqual(await motifSelectionIds(page), ["21:36"]);
        assert.equal(await nativeColor(page, "21:36"), "Bead Letter B");
        assert.equal(await nativeColor(page, "21:30"), operation === "Move" ? "Unassigned" : "Bead Letter B");

        if (operation === "Duplicate" && origin === "tip") {
          const scroller = page.getByRole("region", { name: "Design canvas" });
          const startScroll = await scroller.evaluate(node => node.scrollLeft);
          const [panX, panY] = await beadCenter(page, "21:41");
          assert.equal(await nativeHit(page, [panX, panY]), "21:41");
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: panX, y: panY }] });
          for (let step = 1; step <= 6; step++) {
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchMove", touchPoints: [{ x: panX - step * 30, y: panY }],
            });
          }
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await page.waitForFunction(start => document.querySelector(".native-canvas-scroll").scrollLeft > start, startScroll);
          assert.deepEqual(await motifSelectionIds(page), ["21:36"]);
        }
      });
    }
  });
}

test("Designer faces match the default Visual Preview at 6× by ID, center, rotation and fill", async (t) => {
  const page = await openNativePainting(t);
  await page.getByRole("button", { name: "Fill all" }).click();
  const result = await page.evaluate(async () => {
    const { createPilotPattern, fillNativePattern, setNativeSwatch } = await import("/src/lib/native-pattern.ts");
    const { deriveNativeArtwork } = await import("/src/lib/native-artwork.ts");
    const { renderNativeVisualPreviewSvg } = await import("/src/lib/native-visual-preview.ts");
    const pattern = fillNativePattern(setNativeSwatch(createPilotPattern("Synthetic"), "B", "#b25"), "B");
    const svg = renderNativeVisualPreviewSvg(deriveNativeArtwork(pattern), pattern.artworkSettings.visualPreview);
    const preview = new DOMParser().parseFromString(svg, "image/svg+xml");
    const canvas = document.querySelector(".native-canvas");
    canvas.style.setProperty("--bead-pitch", "60px");
    const first = canvas.querySelector(".native-slot rect").getScreenCTM();
    const sample = document.createElement("span");
    const failures = [];
    for (let row = 11; row <= 19; row++) {
      for (let slot = 2; slot <= 10; slot++) {
        const selector = `[data-position-id="${row}:${slot}"]`;
        const expected = preview.querySelector(selector);
        const face = canvas.querySelector(selector + " rect");
        sample.style.color = expected.getAttribute("fill");
        const a = expected.transform.baseVal.consolidate().matrix;
        const b = face.getScreenCTM();
        if (["width", "height", "rx", "x", "y"].some(key => expected.getAttribute(key) !== face.getAttribute(key)) ||
            ["a", "b", "c", "d"].some(key => Math.abs(a[key] * 6 - b[key]) > 0.00003) ||
            Math.abs((a.e - 22) * 6 - (b.e - first.e)) > 0.001 ||
            Math.abs((a.f - 99.9) * 6 - (b.f - first.f)) > 0.001 ||
            getComputedStyle(face).fill !== sample.style.color || getComputedStyle(face).stroke !== "none") {
          failures.push(selector);
        }
      }
    }
    return failures;
  });
  assert.deepEqual(result, []);
});

test("Skipped Stitch placeholders remain distinct and locked across a Seam Offset", async (t) => {
  const page = await openNativePainting(t);
  const canvas = page.getByRole("region", { name: "Design canvas" });
  const placeholders = canvas.getByRole("img", { name: /Skipped Stitch$/ });
  const placeholderIds = () => placeholders.evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId).sort());
  const originalIds = await placeholderIds();
  assert.equal(originalIds.length, 60);
  assert.equal(new Set(originalIds).size, 60);

  const appearance = (id) => nativeSlot(page, id).evaluate((node) => {
    const { stroke, fill, strokeWidth } = getComputedStyle(node.querySelector("rect"));
    return { stroke, fill, strokeWidth, dot: getComputedStyle(node, "::before").backgroundImage.startsWith("radial-gradient") };
  });
  const placeholder = await appearance("38:34");
  assert.equal(placeholder.fill, "rgba(0, 0, 0, 0)");
  assert.equal(placeholder.dot, false);
  assert.notEqual(placeholder.stroke, "none");
  assert.ok(parseFloat(placeholder.strokeWidth) > 0);
  assert.ok((await appearance("38:32")).dot);

  const slider = page.getByRole("slider", { name: "Seam Offset" });
  const [initialX, initialY] = await beadCenter(page, "38:34");
  const [neighborX, neighborY] = await beadCenter(page, "38:35");
  const pitch = neighborX - initialX;
  assert.equal(initialY, neighborY);
  for (let cut = 0; cut < 34; cut++) await slider.press("ArrowRight");
  assert.deepEqual(await placeholderIds(), originalIds);
  assert.deepEqual(await appearance("38:34"), placeholder);
  const [wrappedX, wrappedY] = await beadCenter(page, "38:34");
  const [unwrappedX, unwrappedY] = await beadCenter(page, "38:35");
  assert.ok(Math.abs(wrappedX - unwrappedX - (94 + 1 / 3) * pitch) < 1,
    "the wrapped placeholder moves 94 slots plus the seam stagger to the right of its neighbor");
  assert.ok(Math.abs(wrappedY - unwrappedY - 1.1 * pitch) < 1,
    "the wrapped placeholder moves one display band down");

  const skipped = nativeSlot(page, "38:34");
  await skipped.click();
  assert.equal(await isFocused(skipped), false);
  await page.getByRole("button", { name: "Fill connected area" }).click();
  await skipped.click();
  assert.equal(await canvas.getByRole("button", { name: /Design Row 38, Slot 34\b/ }).count(), 0);
  assert.equal(await canvas.locator('[aria-description^="Bead Letter"]').count(), 0);
  assert.equal(await page.getByText("3,564 unassigned bead positions").count(), 1);

  await slider.press("Home");
  await nativeSlot(page, "38:32").focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(await isFocused(nativeSlot(page, "38:37")));
});

test("native canvas fits the Pattern at smaller cell sizes and retains accurate hit targets after resizing", async (t) => {
  const page = await openNativePainting(t);
  const region = page.getByRole("region", { name: "Design canvas" });
  const size = page.getByRole("combobox", { name: "Cell size" });
  const fits = () => region.evaluate((node) => node.scrollWidth <= node.clientWidth);
  assert.ok(await fits(), "Standard fits on a wide desktop");
  await size.selectOption({ label: "Small" });
  assert.ok(await fits(), "Small fits on a wide desktop");
  await size.selectOption({ label: "Large" });
  assert.equal(await fits(), false);

  await page.setViewportSize({ width: 1366, height: 900 });
  await size.selectOption({ label: "Standard" });
  assert.ok(await fits(), "Standard can shrink to fit a common desktop viewport");
  await page.setViewportSize({ width: 850, height: 900 });
  await size.selectOption({ label: "Small" });
  assert.equal(await fits(), false, "narrow viewports can scroll");
  await nativeSlot(page, "35:93").scrollIntoViewIfNeeded();
  const locked = await beadCenter(page, "35:93");
  await page.mouse.click(...locked);
  assert.equal(await nativeColor(page, "35:93"), null);
  await nativeSlot(page, "35:95").click();
  assert.equal(await nativeColor(page, "35:95"), "Bead Letter B");
  assert.equal(await nativeColor(page, "35:94"), "Unassigned");

  await nativeSlot(page, "3:2").scrollIntoViewIfNeeded();
  const upper = await nativeSlot(page, "3:2").boundingBox();
  const lower = await nativeSlot(page, "4:2").boundingBox();
  assert.ok(Math.abs(upper.y + upper.height - lower.y) < 0.05, "consecutive hit areas share a row edge");
  assert.ok(Math.abs((upper.x - lower.x) / upper.width - 2 / 3) < 0.01, "row stagger scales with pitch");
  const edge = [Math.max(upper.x, lower.x) + 1, (upper.y + upper.height + lower.y) / 2];
  const edgeSlot = await nativeHit(page, edge);
  assert.ok(["3:2", "4:2"].includes(edgeSlot));
  await page.mouse.click(...edge);
  assert.equal(await nativeColor(page, edgeSlot), "Bead Letter B");
});

test("dragging Seam Offset updates live hit targets and retains beads that stay in a display run", async (t) => {
  const page = await openNativePainting(t);
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  await slider.press("ArrowRight");
  const retained = await nativeSlot(page, "1:96").elementHandle();
  const crossing = nativeSlot(page, "1:2");
  const initial = await crossing.boundingBox();
  const track = await slider.boundingBox();
  const y = track.y + track.height / 2;
  const at = (offset) => track.x + 8 + (track.width - 16) * offset / 94;

  await page.mouse.move(at(1), y);
  await page.mouse.down();
  await page.mouse.move(at(12), y, { steps: 4 });
  const liveOffset = Number(await slider.inputValue());
  assert.ok(liveOffset >= 2 && liveOffset < 94);
  const shifted = await crossing.boundingBox();
  assert.ok(Math.abs(shifted.y - initial.y - initial.height) < 0.05, "the bead moves a band while the slider is held");
  assert.ok(shifted.x > initial.x);
  assert.ok(await retained.evaluate((node) => node.isConnected), "a bead that stays in its run keeps its DOM node");

  await page.mouse.move(at(94), y, { steps: 5 });
  await page.mouse.up();
  assert.equal(await slider.inputValue(), "94");
  const final = await crossing.boundingBox();
  assert.ok(final.x < shifted.x, "the last slider position is rendered");
  const firstUnwrapped = await nativeSlot(page, "1:95").boundingBox();
  const finalOffsetInCells = (final.x - firstUnwrapped.x) / final.width;
  assert.ok(Math.abs(finalOffsetInCells - (2 + 1 / 3)) < 0.01, "the display matches offset 94 exactly");
  const point = await beadCenter(page, "1:2");
  assert.equal(await nativeHit(page, point), "1:2");
  await page.mouse.click(...point);
  assert.equal(await nativeColor(page, "1:2"), "Bead Letter B");
});

test("drag painting previews and commits the linked group across shifted runs", async (t) => {
  const page = await openNativePainting(t, { width: 850, height: 900 });
  const offset = page.getByRole("slider", { name: "Seam Offset" });
  await offset.press("End");
  for (let step = 0; step < 4; step++) await offset.press("ArrowLeft");
  assert.equal(await offset.inputValue(), "90");
  await page.getByRole("combobox", { name: "Cell size" }).selectOption("large");

  async function drag(from, to) {
    await nativeSlot(page, from).scrollIntoViewIfNeeded();
    await page.mouse.move(...await beadCenter(page, from));
    await page.mouse.down();
    await page.mouse.move(...await beadCenter(page, to));
    await waitForNativePaint(page, to);
    await page.mouse.up();
  }

  await drag("2:94", "1:2");
  for (const id of ["2:94", "2:95", "1:1", "1:2"]) assert.equal(await nativeColor(page, id), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:95"), "Unassigned");
  await nativeSlot(page, "2:95").focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(await isFocused(nativeSlot(page, "1:1")));
  await page.keyboard.press("ArrowUp");
  assert.ok(await isFocused(nativeSlot(page, "1:96")));

  const linkedSwatch = page.getByRole("combobox", { name: "Indicator Bead Swatch" });
  const beadsWithSwatchB = page.locator('[data-position-id][aria-description="Bead Letter B"]');
  assert.equal(await beadsWithSwatchB.count(), 4);

  await nativeSlot(page, "38:2").scrollIntoViewIfNeeded();
  await page.mouse.move(...await beadCenter(page, "38:2"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "38:96"));
  await waitForNativePaint(page, "38:96");
  assert.equal(await beadsWithSwatchB.count(), 112);
  assert.equal(await linkedSwatch.inputValue(), "B");
  assert.equal(await nativeFill(nativeSlot(page, "35:34")), "rgb(187, 34, 85)");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.equal(await beadsWithSwatchB.count(), 4);
  assert.equal(await linkedSwatch.inputValue(), "");

  await drag("38:2", "38:96");
  assert.equal(await beadsWithSwatchB.count(), 112);
  assert.equal(await nativeColor(page, "38:1"), "Bead Letter B");
  assert.equal(await nativeColor(page, "38:95"), "Bead Letter B");
  assert.equal(await nativeColor(page, "38:94"), null);
  assert.equal(await nativeSlot(page, "38:96").getAttribute("aria-label"), "Design Row 38, Slot 96");

  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "38:1").press("Space");
  assert.equal(await page.locator('[data-position-id][aria-description="Bead Letter A"]').count(), 108);
  assert.equal(await nativeColor(page, "35:34"), "Bead Letter A");
  assert.equal(await nativeColor(page, "38:96"), "Bead Letter A");
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("B");

  await offset.press("Home");
  await offset.press("ArrowRight");
  await offset.press("ArrowRight");
  const region = page.getByRole("region", { name: "Design canvas" });
  await region.evaluate((node) => { node.scrollLeft = node.scrollWidth; });
  await drag("3:94", "2:2");
  assert.ok(await region.evaluate((node) => node.scrollLeft > 0));

  await page.mouse.move(...await beadCenter(page, "2:92"));
  await page.mouse.down();
  await waitForNativePaint(page, "2:92");
  await page.setViewportSize({ width: 920, height: 900 });
  await page.waitForFunction(() => document.querySelector('[data-position-id="2:92"]').getAttribute("aria-description") === "Unassigned");
  await page.mouse.up();
  assert.equal(await nativeColor(page, "2:92"), "Unassigned");
});

test("connected fill preserves regular seam contacts and linked coloring at every tested offset", async (t) => {
  const page = await openNativePainting(t);
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  const offset = page.getByRole("slider", { name: "Seam Offset" });
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#194");
  await page.getByRole("button", { name: "Add Swatch" }).click();
  for (const cut of [0, 2, 94]) {
    await offset.press(cut === 94 ? "End" : "Home");
    if (cut === 2) {
      await offset.press("ArrowRight");
      await offset.press("ArrowRight");
    }
    assert.equal(await offset.inputValue(), String(cut));
    await swatch.selectOption("A");
    await page.getByRole("button", { name: "Fill all" }).click();
    await swatch.selectOption("B");
    await page.getByRole("button", { name: "Paint bead" }).click();
    for (const id of ["1:96", "2:95", "2:1", "38:96", "38:1", "37:1"]) await nativeSlot(page, id).click();
    if (cut === 2) {
      const terminal = await nativeSlot(page, "38:96").boundingBox();
      const right = await nativeSlot(page, "38:1").boundingBox();
      const diagonal = await nativeSlot(page, "37:1").boundingBox();
      assert.ok(Math.abs(right.y - terminal.y) < 0.05);
      assert.ok(Math.abs(right.x - terminal.x - terminal.width) < 0.05);
      assert.ok(Math.abs(terminal.y - diagonal.y - terminal.height) < 0.05);
      assert.ok(diagonal.x > terminal.x && diagonal.x < right.x);
    }
    await swatch.selectOption("C");
    await page.getByRole("button", { name: "Fill connected area" }).click();
    await nativeSlot(page, "1:96").click();
    assert.deepEqual(await page.locator('[aria-description="Bead Letter C"][data-position-id]').evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.positionId).sort()), ["1:96", "2:95"]);
    await nativeSlot(page, "38:96").click();
    assert.equal(await nativeColor(page, "38:96"), "Bead Letter C");
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter C");
    assert.equal(await nativeColor(page, "37:1"), "Bead Letter B");
    assert.equal(await nativeColor(page, "38:95"), "Bead Letter C");
    assert.equal(await nativeColor(page, "35:34"), "Bead Letter C");
  }
});

test("native paint follows fast mouse strokes, commits on release, and stops on cancel", async (t) => {
  const page = await openNativePainting(t);
  await nativeSlot(page, "1:3").scrollIntoViewIfNeeded();
  const start = await beadCenter(page, "1:3");
  const end = await beadCenter(page, "1:23");
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(...end);
  await waitForNativePaint(page, "1:12");
  assert.equal(await nativeFill(nativeSlot(page, "1:12")), "rgb(187, 34, 85)");
  await page.mouse.move(end[0], 0);
  await page.mouse.up();
  for (let slot = 3; slot <= 23; slot++) assert.equal(await nativeColor(page, "1:" + slot), "Bead Letter B");
  await page.mouse.move(...await beadCenter(page, "1:24"));
  assert.equal(await nativeColor(page, "1:24"), "Unassigned");
  assert.equal(await nativeColor(page, "1:2"), "Unassigned");

  await page.mouse.move(...await beadCenter(page, "2:4"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "2:12"));
  await waitForNativePaint(page, "2:8");
  await page.keyboard.press("Escape");
  await page.mouse.move(...await beadCenter(page, "2:16"));
  await page.mouse.up();
  for (const id of ["2:4", "2:8", "2:12", "2:16"]) assert.equal(await nativeColor(page, id), "Unassigned");

  await nativeSlot(page, "3:4").evaluate((node) => {
    node.addEventListener("pointerdown", (event) => { node.dataset.testPointerId = event.pointerId; }, { once: true });
  });
  await page.mouse.move(...await beadCenter(page, "3:4"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "3:12"));
  await waitForNativePaint(page, "3:8");
  await nativeSlot(page, "3:4").evaluate((node) => {
    node.closest(".native-canvas").releasePointerCapture(Number(node.dataset.testPointerId));
  });
  await page.mouse.move(...await beadCenter(page, "3:16"));
  await page.mouse.up();
  for (const id of ["3:4", "3:8", "3:12", "3:16"]) assert.equal(await nativeColor(page, id), "Unassigned");

  await page.setViewportSize({ width: 1000, height: 900 });
  const offset = page.getByRole("slider", { name: "Seam Offset" });
  await offset.press("ArrowRight");
  await offset.press("ArrowRight");
  await page.getByRole("region", { name: "Design canvas" }).evaluate((node) => { node.scrollLeft = 140; });
  const taperStart = nativeSlot(page, "35:33");
  await taperStart.scrollIntoViewIfNeeded();
  await page.mouse.move(...await beadCenter(page, "35:33"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "35:37"));
  await page.mouse.up();
  assert.equal(await nativeColor(page, "35:33"), "Bead Letter B");
  assert.equal(await nativeColor(page, "35:35"), null);
  assert.equal(await nativeColor(page, "35:37"), "Bead Letter B");
  assert.equal(await nativeColor(page, "38:95"), "Bead Letter B");
  assert.equal(await nativeColor(page, "35:38"), "Unassigned");

  await page.getByRole("button", { name: "Fill connected area" }).click();
  await nativeSlot(page, "1:28").scrollIntoViewIfNeeded();
  await page.mouse.move(...await beadCenter(page, "1:28"));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, "1:32"));
  await page.mouse.up();
  assert.equal(await nativeColor(page, "1:28"), "Unassigned");
  assert.equal(await nativeColor(page, "1:32"), "Unassigned");
  await nativeSlot(page, "1:28").click();
  assert.equal(await nativeColor(page, "1:32"), "Bead Letter B");
});

test("a native paint stroke commits its final segment before the queued preview frame", async (t) => {
  const page = await openNativePainting(t);
  const first = nativeSlot(page, "1:3");
  await first.scrollIntoViewIfNeeded();
  await first.evaluate((node) => {
    node.addEventListener("pointerdown", (event) => { node.dataset.testPointerId = event.pointerId; }, { once: true });
  });
  await page.mouse.move(...await beadCenter(page, "1:3"));
  await page.mouse.down();
  await first.evaluate((node) => {
    const canvas = node.closest(".native-canvas");
    for (const [type, id, buttons] of [["pointermove", "1:11", 1], ["pointerup", "1:18", 0]]) {
      const { x, y, width, height } = canvas.querySelector('[data-position-id="' + id + '"]').getBoundingClientRect();
      canvas.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerType: "mouse", pointerId: Number(node.dataset.testPointerId),
        clientX: x + width / 2, clientY: y + height / 2, buttons,
      }));
    }
  });
  await page.mouse.up();
  await waitForNativePaint(page, "1:18");
  for (let slot = 3; slot <= 18; slot++) assert.equal(await nativeColor(page, "1:" + slot), "Bead Letter B");
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await nativeColor(page, "1:18"), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:19"), "Unassigned");
});

test("two named native Patterns reopen after a browser restart, independently of the imported draft", async (t) => {
  const profile = await mkdtemp(join(tmpdir(), "bead-native-restart-"));
  let context;
  t.after(async () => {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  });
  context = await chromium.launchPersistentContext(profile);
  const [page] = context.pages();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  const imported = "Download PDF\nSynthetic restart\nDesign Info\nHeight: 1 rows\nInstructions\nSection 1\n2A";
  await page.getByLabel("Bead-n-String webpage text").fill(imported);
  await page.getByRole("button", { name: "Import Pattern", exact: true }).click();
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  const create = async (name) => {
    await page.getByLabel("Pattern name").fill(name);
    await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
  };
  const addSwatch = async (hex) => {
    await page.getByLabel("Swatch hex color").fill(hex);
    await page.getByRole("button", { name: "Add Swatch" }).click();
  };
  await create("Moon  garden");
  await addSwatch("#b25");
  await nativeSlot(page, "1:2").click();
  await page.getByLabel("Indicator Bead Swatch").selectOption("A");
  await page.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
  const backup = JSON.parse(await (await downloadNativeBackup(page)).contents);
  backup.pattern.artworkSettings = customizedNativeArtworkSettings;
  await page.getByRole("button", { name: "Restore a backup" }).click();
  await chooseNativeBackup(page, backup);
  await page.getByRole("button", { name: "Replace saved Pattern" }).click();
  await page.getByRole("button", { name: "Create another Pattern" }).click();
  await create("Evening sky");
  await addSwatch("#abc");
  await nativeSlot(page, "1:3").click();
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();

  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  await context.close();
  context = await chromium.launchPersistentContext(profile);
  const [reopened] = context.pages();
  reopened.setDefaultTimeout(4000);
  await reopened.goto(url);
  assert.equal(await reopened.getByLabel("Bead-n-String webpage text").inputValue(), imported);
  await reopened.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(reopened, "Moon  garden");
  assert.equal(await nativeColor(reopened, "1:2"), "Bead Letter A");
  assert.equal(await nativeColor(reopened, "1:3"), "Unassigned");
  assert.equal(await nativeColor(reopened, "35:34"), "Bead Letter A");
  assert.match(await nativeSlot(reopened, "35:35").getAttribute("aria-label"), /Skipped Stitch/);
  assert.equal(await nativeFill(nativeSlot(reopened, "1:2")), "rgb(187, 34, 85)");
  const reopenedBackup = JSON.parse(await (await downloadNativeBackup(reopened)).contents);
  assert.deepEqual(reopenedBackup.pattern.artworkSettings, customizedNativeArtworkSettings);
  const marker = reopened.getByRole("checkbox", { name: "Show First-Row Marker" });
  assert.equal(await marker.isChecked(), false);
  await marker.check();
  assert.match(await nativeSlot(reopened, "1:2").getAttribute("aria-label"), /First-Row Marker/);
  await nativeSlot(reopened, "1:6").click();
  await reopened.getByRole("slider", { name: "Seam Offset" }).press("ArrowRight");

  reopened.once("dialog", (dialog) => dialog.dismiss());
  await openSavedNative(reopened, "Evening sky", false);
  assert.ok(await reopened.getByRole("heading", { name: "Moon garden", exact: true }).isVisible());
  assert.equal(await nativeColor(reopened, "1:6"), "Bead Letter A");
  assert.equal(await reopened.getByRole("slider", { name: "Seam Offset" }).inputValue(), "1");
  reopened.once("dialog", (dialog) => dialog.accept());
  await openSavedNative(reopened, "Evening sky");
  assert.equal(await nativeColor(reopened, "1:2"), "Unassigned");
  assert.equal(await nativeColor(reopened, "1:3"), "Bead Letter A");
  assert.equal(await nativeFill(nativeSlot(reopened, "1:3")), "rgb(170, 187, 204)");
});

async function openSavedNative(page, name, switched = true) {
  await page.getByLabel("Saved Pattern", { exact: true }).selectOption({ value: name });
  await page.getByRole("button", { name: "Open saved Pattern", exact: true }).click();
  if (switched) await page.getByRole("heading", { name, exact: true }).waitFor();
}

const undoNative = (page) => page.getByRole("button", { name: "Undo", exact: true });
const redoNative = (page) => page.getByRole("button", { name: "Redo", exact: true });

async function assertNativeHistoryEmpty(page) {
  assert.ok(await undoNative(page).isDisabled());
  assert.ok(await redoNative(page).isDisabled());
}

test("native edits undo in order, including a completed stroke and a whole-Pattern fill", async (t) => {
  const page = await openNativePainting(t);
  const undo = undoNative(page);
  const redo = redoNative(page);
  const marker = page.getByRole("checkbox", { name: "Show First-Row Marker" });
  const active = page.getByRole("combobox", { name: "Paint Swatch" });
  const fillAll = page.getByRole("button", { name: "Fill all", exact: true });
  const [startX, startY] = await beadCenter(page, "1:3");
  const [endX, endY] = await beadCenter(page, "1:13");
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 4 });
  await page.mouse.up();
  await marker.uncheck();
  await page.getByLabel("Swatch hex color").fill("#c36");
  await page.getByRole("button", { name: "Update Swatch" }).click();
  await page.getByRole("combobox", { name: "Indicator Bead Swatch" }).selectOption("A");
  await active.selectOption("A");
  await page.getByRole("button", { name: "Fill connected area", exact: true }).click();
  await nativeSlot(page, "1:3").click();
  await active.selectOption("B");
  await fillAll.click();
  await marker.check();

  await undo.click();
  await fillAll.click();
  assert.ok(await redo.isEnabled());
  await redo.click();
  assert.ok(await marker.isChecked());
  await undo.click();
  await undo.click();
  assert.equal(await nativeColor(page, "1:13"), "Bead Letter A");
  assert.equal(await nativeColor(page, "1:14"), "Unassigned");
  await undo.click();
  assert.equal(await nativeColor(page, "1:13"), "Bead Letter B");
  await undo.click();
  assert.equal(await nativeColor(page, "38:96"), "Unassigned");
  await undo.click();
  assert.equal(await nativeFill(nativeSlot(page, "1:3")), "rgb(187, 34, 85)");
  await undo.click();
  assert.ok(await marker.isChecked());
  await undo.click();
  assert.equal(await nativeColor(page, "1:3"), "Unassigned");
  assert.equal(await nativeColor(page, "1:13"), "Unassigned");

  await page.getByRole("button", { name: "Paint bead", exact: true }).click();
  await nativeSlot(page, "1:3").scrollIntoViewIfNeeded();
  const [cancelX, cancelY] = await beadCenter(page, "1:3");
  await page.mouse.move(cancelX, cancelY);
  await page.mouse.down();
  await waitForNativePaint(page, "1:3");
  // Invoke Save without moving the pointer or shifting focus to its button.
  await page.getByRole("button", { name: "Save Pattern", exact: true }).evaluate((button) => button.click());
  assert.deepEqual(await storedPatterns(page), []);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  assert.equal(await nativeColor(page, "1:3"), "Unassigned");
  const saved = JSON.parse(await (await downloadNativeBackup(page)).contents);
  assert.deepEqual(saved.pattern.paint, {});
  assert.ok(await redo.isEnabled());
  await page.getByRole("checkbox", { name: "Center guide" }).uncheck();
  await page.getByRole("button", { name: "Import workspace", exact: true }).click();
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await redo.click();
  assert.equal(await nativeColor(page, "1:3"), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:13"), "Bead Letter B");

  await undo.click();
  await undo.click();
  assert.equal(await active.inputValue(), "A");
  assert.equal(await active.locator('option[value="B"]').count(), 0);
  await nativeSlot(page, "1:3").click();
  assert.equal(await nativeColor(page, "1:3"), "Bead Letter A");
  assert.ok(await redo.isDisabled());

  const createAnother = page.getByRole("button", { name: "Create another Pattern", exact: true });
  await createAnother.click();
  await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
  assert.match(await page.getByRole("alert").textContent(), /Enter a Pattern name/);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.ok(await undo.isEnabled());
  await createAnother.click();
  await page.getByLabel("Pattern name").fill("Fresh history");
  await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
  await page.getByRole("heading", { name: "Fresh history", exact: true }).waitFor();
  await assertNativeHistoryEmpty(page);
});

test("save conflict recovery keeps history and saves subsequent edits only to the copy", async (t) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await createNativePainting(page, url);
  const save = (tab) => tab.getByRole("button", { name: "Save Pattern", exact: true });
  const saved = (tab) => tab.getByText("Saved to this browser", { exact: true });
  const marker = page.getByRole("checkbox", { name: "Show First-Row Marker" });
  await nativeSlot(page, "1:3").click();
  await save(page).click();
  await saved(page).waitFor();
  await nativeSlot(page, "1:4").click();
  await marker.uncheck();
  await undoNative(page).click();

  const other = await context.newPage();
  other.setDefaultTimeout(4000);
  await other.goto(url);
  await other.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(other, "Canvas test");
  await nativeSlot(other, "1:5").click();
  await save(other).click();
  await saved(other).waitFor();

  page.once("dialog", (dialog) => dialog.dismiss());
  await openSavedNative(page, "Canvas test", false);
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  assert.ok(await redoNative(page).isEnabled());

  assert.ok(await save(page).isDisabled());
  const copy = page.getByRole("button", { name: "Save as a copy", exact: true });
  await copy.waitFor();
  await failNativeWrites(page);
  await copy.click();
  await page.getByRole("alert").filter({ hasText: "try Save as a copy again" }).waitFor();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  assert.ok(await redoNative(page).isEnabled());
  assert.ok(await undoNative(page).isEnabled());

  await page.evaluate(() => { window.failNativeSave = false; });
  await copy.click();
  const copyHeading = page.getByRole("heading", { name: "Canvas test (2)", exact: true });
  await copyHeading.waitFor();
  await saved(page).waitFor();
  await undoNative(page).click();
  assert.ok(await copyHeading.isVisible());
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  assert.ok(await save(page).isEnabled());
  await redoNative(page).click();
  await saved(page).waitFor();
  await redoNative(page).click();
  assert.ok(await copyHeading.isVisible());
  assert.equal(await marker.isChecked(), false);
  await save(page).click();
  await saved(page).waitFor();
  assert.ok(await undoNative(page).isEnabled());
  await undoNative(page).click();
  assert.ok(await save(page).isEnabled());
  await redoNative(page).click();
  await saved(page).waitFor();

  await openSavedNative(page, "Canvas test");
  await assertNativeHistoryEmpty(page);
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  assert.ok(await marker.isChecked());

  await page.reload();
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(page, "Canvas test (2)");
  await assertNativeHistoryEmpty(page);
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:5"), "Unassigned");
  assert.equal(await marker.isChecked(), false);
});

test("a failed native save preserves the edits and the previous saved revision, then allows retry", async (t) => {
  const page = await openNativePainting(t);
  const save = page.getByRole("button", { name: "Save Pattern", exact: true });
  await nativeSlot(page, "1:3").click();
  await save.click();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  await failNativeWrites(page);

  await nativeSlot(page, "1:4").click();
  await save.click();
  assert.match(await page.getByRole("alert").textContent(), /Could not save the Pattern/);
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");

  const previous = JSON.parse(await (await downloadNativeBackup(page)).contents);
  assert.equal(previous.pattern.paint["1:3"], "B");
  assert.equal(previous.pattern.paint["1:4"], undefined);
  await undoNative(page).click();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  await redoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  const marker = page.getByRole("checkbox", { name: "Show First-Row Marker" });
  await marker.uncheck();
  await undoNative(page).click();

  await page.evaluate(() => { window.failNativeSave = false; });
  await save.click();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  await redoNative(page).click();
  assert.equal(await marker.isChecked(), false);
  await undoNative(page).click();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  await openSavedNative(page, "Canvas test");
  await assertNativeHistoryEmpty(page);
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
});

async function failNativeWrites(page) {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Object.defineProperty(Storage.prototype, "setItem", {
      value(key, value) {
        if (key.endsWith(":native-library") && window.failNativeSave) {
          throw new DOMException("Synthetic storage quota", "QuotaExceededError");
        }
        return write.call(this, key, value);
      },
    });
    window.failNativeSave = true;
  });
}

async function downloadNativeBackup(page) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download saved backup", exact: true }).click();
  const download = await pending;
  return { name: download.suggestedFilename(), contents: readFile(await download.path(), "utf8") };
}

const customizedNativeArtworkSettings = {
  visualPreview: { beadWidth: 8.2, beadHeight: 12.4, showColumnRulers: false },
  row38Format: "broken-out",
  chartLayout: {
    groupWidth: 63, groupHeight: 35, groupLabelFontSize: 17, groupGap: 6,
    continuationGap: 7, rowGap: 20, margin: 8,
  },
  sectionSettings: { rowsPerSection: 4, mergeFinalPartialSection: false },
};

test("a versioned backup recovers the requested saved revision in a fresh browser profile", async (t) => {
  const page = await openNativePainting(t);
  await nativeSlot(page, "1:3").click();
  await nativeSlot(page, "38:96").click();
  await page.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();

  const requested = await downloadNativeBackup(page);
  await nativeSlot(page, "1:4").click();
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
  await page.getByRole("button", { name: "Create another Pattern" }).click();
  await page.getByLabel("Pattern name").fill("Second project");
  await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
  const backup = JSON.parse(await requested.contents);
  assert.equal(requested.name, "canvas-test.pattern.json");
  assert.equal(backup.version, 2);
  assert.equal(backup.pattern.geometry.firstRowMarkerId, "1:2");
  assert.equal(backup.pattern.paint["1:3"], "B");
  assert.equal(backup.pattern.paint["1:4"], undefined);
  assert.equal(backup.pattern.paint["38:96"], "B");
  assert.deepEqual(backup.pattern.geometry.terminalPlacement, { id: "38:96", latticeRow: 39, latticeSlot: 95 });
  assert.equal(backup.pattern.showFirstRowMarker, false);

  const defaults = backup.pattern.artworkSettings;
  assert.deepEqual(defaults.visualPreview, { beadWidth: 8.43364, beadHeight: 12.74252, showColumnRulers: true });
  assert.equal(defaults.row38Format, "combined");
  assert.deepEqual(defaults.sectionSettings, { rowsPerSection: 7, mergeFinalPartialSection: true });
  backup.pattern.artworkSettings = customizedNativeArtworkSettings;

  const recovered = await openPattern(t);
  const importRows = recovered.getByLabel("Crochet Rows per Stringing Section");
  const importMerge = recovered.getByLabel("Merge final partial section");
  const importWidth = recovered.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  await importRows.fill("2");
  await importMerge.uncheck();
  await recovered.getByText("Chart Layout", { exact: true }).click();
  await importWidth.fill("57");
  await importWidth.press("Enter");
  await recovered.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  assert.equal(await recovered.getByLabel("Saved Pattern", { exact: true }).count(), 0);
  await recovered.getByRole("button", { name: "Restore a backup" }).click();
  await chooseNativeBackup(recovered, backup);
  await recovered.getByRole("button", { name: "Restore Pattern", exact: true }).click();
  assert.equal(await nativeColor(recovered, "1:3"), "Bead Letter B");
  assert.equal(await nativeColor(recovered, "1:4"), "Unassigned");
  assert.equal(await nativeColor(recovered, "38:96"), "Bead Letter B");
  assert.equal(await nativeColor(recovered, "38:95"), "Bead Letter B");
  assert.equal(await recovered.getByRole("checkbox", { name: "Show First-Row Marker" }).isChecked(), false);
  const roundTrip = JSON.parse(await (await downloadNativeBackup(recovered)).contents);
  assert.deepEqual(roundTrip, backup);
  await recovered.reload();
  await recovered.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(recovered, "Canvas test");
  assert.equal(await nativeColor(recovered, "1:3"), "Bead Letter B");
  assert.equal(await nativeColor(recovered, "38:96"), "Bead Letter B");
  const save = recovered.getByRole("button", { name: "Save Pattern", exact: true });
  await recovered.getByRole("checkbox", { name: "Show First-Row Marker" }).check();
  await save.click();
  const reopened = JSON.parse(await (await downloadNativeBackup(recovered)).contents);
  assert.deepEqual(reopened.pattern.artworkSettings, customizedNativeArtworkSettings);
  assert.equal(reopened.pattern.showFirstRowMarker, true);

  await recovered.getByRole("button", { name: "Create another Pattern" }).click();
  await recovered.getByLabel("Pattern name").fill("Fresh after custom settings");
  await recovered.getByRole("button", { name: "Create Pattern", exact: true }).click();
  await save.click();
  const fresh = JSON.parse(await (await downloadNativeBackup(recovered)).contents);
  assert.deepEqual(fresh.pattern.artworkSettings, defaults);
  await recovered.getByRole("button", { name: "Import workspace", exact: true }).click();
  assert.equal(await importRows.inputValue(), "2");
  assert.equal(await importMerge.isChecked(), false);
  await recovered.getByText("Chart Layout", { exact: true }).click();
  assert.equal(await importWidth.inputValue(), "57");
});

test("V1 and V2 restore mixed final-row colors until a linked edit is explicitly saved", async (t) => {
  const page = await openNativePainting(t);
  const save = page.getByRole("button", { name: "Save Pattern", exact: true });
  await save.click();
  const blank = JSON.parse(await (await downloadNativeBackup(page)).contents);
  const linkedSwatch = page.getByRole("combobox", { name: "Indicator Bead Swatch" });
  const mixedHelp = page.getByText(/This Pattern has saved mixed colors/);

  for (const version of [1, 2]) {
    const backup = structuredClone(blank);
    backup.version = version;
    backup.pattern.name = `Mixed colors V${version}`;
    backup.pattern.indicatorBeadLetter = "B";
    backup.pattern.paint = { "38:1": "A" };
    if (version === 1) {
      delete backup.pattern.geometry.terminalPlacement;
      backup.pattern.geometry.designRows.at(-1).slots.pop();
    } else {
      backup.pattern.paint["38:96"] = "A";
    }

    await page.getByRole("button", { name: "Restore a backup" }).click();
    await chooseNativeBackup(page, backup);
    await page.getByRole("button", { name: "Restore Pattern", exact: true }).click();
    await mixedHelp.waitFor();
    await assertNativeHistoryEmpty(page);
    assert.equal(await linkedSwatch.inputValue(), "mixed");
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter A");
    assert.equal(await nativeColor(page, "35:34"), "Bead Letter B");
    if (version === 2) assert.equal(await nativeColor(page, "38:96"), "Bead Letter A");

    await linkedSwatch.selectOption("B");
    assert.equal(await mixedHelp.count(), 0);
    assert.equal(await page.locator('[data-position-id][aria-description="Bead Letter B"]').count(), version === 1 ? 107 : 108);
    assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), backup);
    await undoNative(page).click();
    await page.getByText("Saved to this browser", { exact: true }).waitFor();
    assert.equal(await linkedSwatch.inputValue(), "mixed");
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter A");
    assert.equal(await nativeColor(page, "38:2"), "Unassigned");
    assert.equal(await nativeColor(page, "35:34"), "Bead Letter B");
    if (version === 2) assert.equal(await nativeColor(page, "38:96"), "Bead Letter A");
    await redoNative(page).click();
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter B");

    page.once("dialog", (dialog) => dialog.accept());
    await openSavedNative(page, backup.pattern.name);
    await mixedHelp.waitFor();
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter A");

    await linkedSwatch.selectOption("B");
    await save.click();
    await page.getByText("Saved to this browser", { exact: true }).waitFor();
    await openSavedNative(page, backup.pattern.name);
    assert.equal(await mixedHelp.count(), 0);
    assert.equal(await nativeColor(page, "38:1"), "Bead Letter B");
    if (version === 2) assert.equal(await nativeColor(page, "38:96"), "Bead Letter B");
    assert.equal(JSON.parse(await (await downloadNativeBackup(page)).contents).version, version);
  }
});

async function chooseNativeBackup(page, backup) {
  await page.getByLabel("Editable Pattern backup", { exact: true }).setInputFiles({
    name: "canvas-test.pattern.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
}

test("keyboard navigation skips a display band made entirely of Skipped Stitches in a restored Pattern", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await page.getByRole("button", { name: "Restore a backup" }).click();
  await chooseNativeBackup(page, {
    format: "bead-chart-generator:native-pattern",
    version: 1,
    pattern: {
      name: "Alternate taper",
      geometry: {
        dimensions: { stitchesAround: 2, designRowCount: 2, beadSize: "8/0", bottomDepth: 2 },
        firstRowMarkerId: "1:2",
        designRows: [
          { rowNumber: 1, slots: [{ id: "1:1", slotNumber: 1, role: "skipped-stitch" }, { id: "1:2", slotNumber: 2, role: "bead" }] },
          { rowNumber: 2, slots: [{ id: "2:1", slotNumber: 1, role: "bead" }, { id: "2:2", slotNumber: 2, role: "skipped-stitch" }] },
        ],
      },
      swatches: { A: "#aabbcc" },
      paint: {},
      showFirstRowMarker: true,
    },
  });
  await page.getByRole("button", { name: "Restore Pattern", exact: true }).click();
  await page.getByRole("slider", { name: "Seam Offset" }).press("End");
  await nativeSlot(page, "1:2").focus();
  await page.keyboard.press("ArrowDown");
  assert.ok(await isFocused(nativeSlot(page, "2:1")));
  await page.keyboard.press("Space");
  assert.equal(await nativeColor(page, "2:1"), "Bead Letter A");
  await page.keyboard.press("ArrowUp");
  assert.ok(await isFocused(nativeSlot(page, "1:2")));
});

test("invalid and canceled restores preserve the editor, and a name collision offers copy or replacement", async (t) => {
  const page = await openNativePainting(t);
  await nativeSlot(page, "1:3").click();
  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
  const backup = JSON.parse(await (await downloadNativeBackup(page)).contents);
  await nativeSlot(page, "1:4").click();

  const restore = page.getByRole("button", { name: "Restore a backup" });
  const cancel = page.getByRole("button", { name: "Cancel restore" });
  const copy = page.getByRole("button", { name: "Restore as a copy" });
  const replace = page.getByRole("button", { name: "Replace saved Pattern" });
  await restore.click();
  await chooseNativeBackup(page, { ...backup, version: 999 });
  assert.match(await page.getByRole("alert").textContent(), /version is unsupported.*Choose another/);
  await chooseNativeBackup(page, {
    ...backup,
    pattern: { ...backup.pattern, paint: { "35:35": "B" } },
  });
  assert.match(await page.getByRole("alert").textContent(), /invalid positions.*Choose another/);
  await chooseNativeBackup(page, backup);
  await replace.waitFor();
  await chooseNativeBackup(page, { ...backup, pattern: { ...backup.pattern, artworkSettings: null } });
  assert.match(await page.getByRole("alert").textContent(), /artwork settings.*Choose another/);
  assert.equal(await replace.count(), 0);
  assert.equal(await copy.count(), 0);
  await chooseNativeBackup(page, backup);
  page.once("dialog", (dialog) => dialog.dismiss());
  await replace.click();
  await cancel.click();
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  await redoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  assert.equal(await page.getByLabel("Saved Pattern", { exact: true }).locator("option").count(), 2);
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), backup);

  await restore.click();
  const revisedBackup = structuredClone(backup);
  revisedBackup.version = 1;
  delete revisedBackup.pattern.geometry.terminalPlacement;
  revisedBackup.pattern.geometry.designRows.at(-1).slots.pop();
  revisedBackup.pattern.artworkSettings = customizedNativeArtworkSettings;
  revisedBackup.pattern.paint = { "1:5": "A" };
  revisedBackup.pattern.geometry.designRows[0].slots[0].role = "skipped-stitch";
  await chooseNativeBackup(page, revisedBackup);
  await failNativeWrites(page);
  page.once("dialog", (dialog) => dialog.accept());
  await copy.click();
  assert.match(await page.getByRole("alert").textContent(), /Could not restore the Pattern/);
  await cancel.click();
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  await redoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter B");
  assert.equal(await page.getByLabel("Saved Pattern", { exact: true }).locator("option").count(), 2);

  await page.evaluate(() => { window.failNativeSave = false; });
  await restore.click();
  await chooseNativeBackup(page, revisedBackup);
  page.once("dialog", (dialog) => dialog.accept());
  await copy.click();
  await page.getByRole("heading", { name: "Canvas test (2)", exact: true }).waitFor();
  await assertNativeHistoryEmpty(page);
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  assert.match(await nativeSlot(page, "1:1").getAttribute("aria-label"), /Skipped Stitch/);
  assert.equal(await nativeSlot(page, "1:2").getAttribute("tabindex"), "0");
  await openSavedNative(page, "Canvas test");
  assert.equal(await nativeColor(page, "1:3"), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:5"), "Unassigned");

  await restore.click();
  const updatedSettings = {
    ...customizedNativeArtworkSettings,
    visualPreview: { ...customizedNativeArtworkSettings.visualPreview, beadWidth: 8.5 },
  };
  await chooseNativeBackup(page, {
    ...revisedBackup, pattern: { ...revisedBackup.pattern, artworkSettings: updatedSettings },
  });
  await replace.click();
  await page.getByRole("heading", { name: "Restore a Pattern backup" }).waitFor({ state: "hidden" });
  assert.equal(await nativeColor(page, "1:3"), "Unassigned");
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents).pattern.artworkSettings, updatedSettings);
  await openSavedNative(page, "Canvas test (2)");
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  assert.equal(await nativeSlot(page, "38:96").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Upgrade as a copy" }).count(), 0);
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), {
    ...revisedBackup, pattern: { ...revisedBackup.pattern, name: "Canvas test (2)" },
  });
});

test("overlapping saves from two tabs preserve both named Patterns", async (t) => {
  const context = await browser.newContext();
  t.after(() => context.close());
  async function startPattern(name) {
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    await page.goto(url);
    await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
    await page.getByLabel("Pattern name").fill(name);
    await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
    return page;
  }

  const first = await startPattern("First tab");
  const second = await startPattern("Second tab");
  const observing = await context.newPage();
  observing.setDefaultTimeout(4000);
  await observing.goto(url);
  await observing.getByRole("button", { name: "Native Pattern editor", exact: true }).click();

  await Promise.all([first, second].map(async (page) => {
    await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
    await page.getByText("Saved to this browser", { exact: true }).waitFor();
  }));

  await observing.getByRole("button", { name: "Refresh Pattern library", exact: true }).click();
  await openSavedNative(observing, "First tab");
  await openSavedNative(observing, "Second tab");
});

test("upgrading a version 1 pilot preserves its revision through cancellation, failed writes and a concurrent edit", async (t) => {
  const seed = await openNativePainting(t);
  await nativeSlot(seed, "1:3").click();
  await seed.getByRole("combobox", { name: "Indicator Bead Swatch" }).selectOption("B");
  await seed.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await seed.getByRole("button", { name: "Save Pattern", exact: true }).click();
  const original = JSON.parse(await (await downloadNativeBackup(seed)).contents);
  original.version = 1;
  original.pattern.name = "Legacy pilot";
  original.pattern.artworkSettings = customizedNativeArtworkSettings;
  delete original.pattern.geometry.terminalPlacement;
  original.pattern.geometry.designRows.at(-1).slots.pop();
  delete original.pattern.paint["38:96"];
  original.pattern.paint["38:1"] = "A";

  const context = await browser.newContext();
  t.after(() => context.close());
  const libraryKey = "bead-chart-generator:native-library";
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.evaluate(({ libraryKey, pattern }) => {
    localStorage.setItem(libraryKey, JSON.stringify({ version: 1, patterns: [{ revision: "legacy-revision", pattern }] }));
  }, { libraryKey, pattern: original.pattern });
  await page.reload();
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(page, "Legacy pilot");
  assert.match(await page.getByText(/71 beads in the final row/).textContent(), /terminal bead/);
  assert.equal(await nativeSlot(page, "38:96").count(), 0);
  assert.equal(await nativeColor(page, "1:3"), "Bead Letter B");
  assert.equal(await nativeColor(page, "38:1"), "Bead Letter A");
  assert.equal(await nativeColor(page, "38:95"), "Bead Letter B");
  assert.ok(await page.getByText(/This Pattern has saved mixed colors/).isVisible());
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), original);

  const upgrade = page.getByRole("button", { name: "Upgrade as a copy", exact: true });
  const save = (tab) => tab.getByRole("button", { name: "Save Pattern", exact: true });
  const readLibraryBytes = () => page.evaluate((key) => localStorage.getItem(key), libraryKey);
  const initialBytes = await readLibraryBytes();
  await nativeSlot(page, "1:4").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await upgrade.click();
  assert.equal(await readLibraryBytes(), initialBytes);
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter A");

  await failNativeWrites(page);
  page.once("dialog", (dialog) => dialog.accept());
  await upgrade.click();
  await page.getByRole("alert").filter({ hasText: "Could not save the upgraded copy" }).waitFor();
  assert.equal(await readLibraryBytes(), initialBytes);
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  await redoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter A");
  await page.evaluate(() => { window.failNativeSave = false; });

  const otherTab = await context.newPage();
  otherTab.setDefaultTimeout(4000);
  await otherTab.goto(url);
  await otherTab.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await openSavedNative(otherTab, "Legacy pilot");
  await nativeSlot(otherTab, "1:5").click();
  await page.evaluate(async (key) => {
    let held;
    const acquired = new Promise((resolve) => { held = resolve; });
    void navigator.locks.request(key, () => new Promise((release) => {
      window.releaseNativeTestLock = release;
      held();
    }));
    await acquired;
  }, libraryKey);
  await save(otherTab).click();
  await page.waitForFunction(async (key) => (await navigator.locks.query()).pending.some(({ name }) => name === key), libraryKey);
  page.once("dialog", (dialog) => dialog.accept());
  await upgrade.click();
  await page.getByText("Saving upgraded copy…", { exact: true }).waitFor();
  await page.evaluate(() => window.releaseNativeTestLock());
  await page.getByRole("alert").filter({ hasText: "The legacy Pattern changed" }).waitFor();
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter A");
  assert.equal(await nativeSlot(page, "38:96").count(), 0);

  const concurrentBytes = JSON.parse(await readLibraryBytes());
  assert.equal(concurrentBytes.version, 1);
  assert.equal(concurrentBytes.patterns.length, 1);
  assert.equal(concurrentBytes.patterns[0].pattern.paint["1:5"], "A");
  page.once("dialog", (dialog) => dialog.accept());
  await openSavedNative(page, "Legacy pilot");
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  await nativeSlot(page, "1:4").click();
  page.once("dialog", (dialog) => dialog.accept());
  await upgrade.click();
  await page.getByRole("heading", { name: "Legacy pilot (upgraded)", exact: true }).waitFor();
  await assertNativeHistoryEmpty(page);
  assert.equal(await nativeColor(page, "38:96"), "Unassigned");
  assert.equal(await nativeColor(page, "38:95"), "Bead Letter B");
  assert.equal(await nativeColor(page, "1:4"), "Bead Letter A");
  assert.equal(await nativeColor(page, "1:5"), "Bead Letter A");
  assert.equal(await page.getByRole("checkbox", { name: "Show First-Row Marker" }).isChecked(), false);

  const mixed = JSON.parse(await readLibraryBytes());
  assert.equal(mixed.version, 2);
  const { revision, pattern } = concurrentBytes.patterns[0];
  assert.deepEqual(mixed.patterns[0], { revision, version: 1, pattern });
  const corrected = JSON.parse(await (await downloadNativeBackup(page)).contents);
  assert.equal(corrected.version, 2);
  assert.deepEqual(corrected.pattern.artworkSettings, customizedNativeArtworkSettings);
  assert.equal(corrected.pattern.paint["38:96"], undefined);
  assert.deepEqual(corrected.pattern.geometry.designRows.slice(0, -1), pattern.geometry.designRows.slice(0, -1));
  assert.deepEqual(corrected.pattern.geometry.designRows.at(-1).slots.slice(0, -1), pattern.geometry.designRows.at(-1).slots);
  await openSavedNative(page, "Legacy pilot");
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), { ...original, pattern });
});

test("motif selection follows a multicolored seam component, toggles other motifs, and stays out of Pattern history", async (t) => {
  const page = await openNativePainting(t);
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  await swatch.selectOption("A");
  await nativeSlot(page, "1:2").click();
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#284");
  await page.getByRole("button", { name: "Add Swatch" }).click();
  await nativeSlot(page, "1:96").click();
  await swatch.selectOption("B");
  for (const id of ["1:1", "2:95", "1:3", "38:96"]) await nativeSlot(page, id).click();

  const save = page.getByRole("button", { name: "Save Pattern", exact: true });
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  await save.click();
  const saved = JSON.parse(await (await downloadNativeBackup(page)).contents);
  await page.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await undo.click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  const background = page.getByRole("group", { name: "Background Bead Letters" });
  await background.getByRole("checkbox", { name: "Bead Letter A" }).check();
  const selected = () => page.locator(".native-canvas button[aria-pressed=true]")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId).sort());
  await nativeSlot(page, "1:1").click();
  assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);
  await nativeSlot(page, "1:3").click({ modifiers: ["Shift"] });
  assert.deepEqual(await selected(), ["1:1", "1:3", "1:96", "2:95"]);
  await nativeSlot(page, "1:3").click({ modifiers: ["Shift"] });
  assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);

  const slider = page.getByRole("slider", { name: "Seam Offset" });
  const before = await beadCenter(page, "1:1");
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  assert.notDeepEqual(await beadCenter(page, "1:1"), before);
  assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);
  await nativeSlot(page, "1:1").click();
  assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);
  for (const id of ["1:2", "1:4", "35:35", "35:34", "38:1", "38:96"]) {
    await nativeSlot(page, id).click({ modifiers: ["Shift"] });
    assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);
  }

  // With no background exclusion, the assigned bridge joins the shapes across colors.
  await background.getByRole("checkbox", { name: "Bead Letter A" }).uncheck();
  await nativeSlot(page, "1:96").click();
  assert.deepEqual(await selected(), ["1:1", "1:2", "1:3", "1:96", "2:95"]);
  assert.ok(await nativeSlot(page, "1:2").evaluate((node) => {
    const marker = node.querySelector("rect");
    const selection = node.querySelector(".native-selection");
    return node.classList.contains("native-marker") && selection.getBBox().x - marker.getBBox().x >= parseFloat(getComputedStyle(marker).strokeWidth);
  }), "the selection ring leaves the First-Row Marker border visible");
  await background.getByRole("checkbox", { name: "Bead Letter A" }).check();
  await background.getByRole("checkbox", { name: "Bead Letter B" }).check();
  await nativeSlot(page, "1:1").click();
  assert.deepEqual(await selected(), []);
  assert.ok(await save.isEnabled());
  assert.ok(await redo.isEnabled());
  assert.deepEqual(JSON.parse(await (await downloadNativeBackup(page)).contents), saved);
  await redo.click();
  assert.equal(await page.getByRole("checkbox", { name: "Show First-Row Marker" }).isChecked(), false);
  await undo.click();

  await background.getByRole("checkbox", { name: "Bead Letter B" }).uncheck();
  await page.getByRole("button", { name: "Paint bead" }).click();
  await nativeSlot(page, "1:2").click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await nativeSlot(page, "1:1").click();
  assert.deepEqual(await selected(), ["1:1", "1:2", "1:3", "1:96", "2:95"]);
  await undo.click();
  await nativeSlot(page, "1:1").press("Space");
  assert.deepEqual(await selected(), ["1:1", "1:96", "2:95"]);

  await openSavedNative(page, "Canvas test");
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  assert.deepEqual(await selected(), []);
  assert.equal(await background.getByRole("checkbox", { name: "Bead Letter A" }).isChecked(), false);
});

test("selection and keyboard navigation distinguish a fitted display run from canonical contacts in an older Pattern", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await page.getByRole("button", { name: "Restore a backup" }).click();
  await chooseNativeBackup(page, {
    format: "bead-chart-generator:native-pattern",
    version: 1,
    pattern: {
      name: "Alternate compensation",
      geometry: {
        dimensions: { stitchesAround: 5, designRowCount: 4, beadSize: "8/0", bottomDepth: 0 },
        firstRowMarkerId: "1:2",
        designRows: [5, 6, 5, 6].map((width, index) => ({
          rowNumber: index + 1,
          slots: Array.from({ length: width }, (_, column) => ({
            id: `${index + 1}:${column + 1}`, slotNumber: column + 1, role: "bead",
          })),
        })),
      },
      swatches: { A: "#aabbcc", B: "#bb2255" },
      paint: { "1:1": "A", "2:6": "B", "2:4": "B" },
      showFirstRowMarker: true,
    },
  });
  await page.getByRole("button", { name: "Restore Pattern", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  await page.getByRole("button", { name: "Select motif", exact: true }).click();

  const left = nativeSlot(page, "2:6");
  const right = nativeSlot(page, "1:1");
  const leftBox = await left.boundingBox();
  const rightBox = await right.boundingBox();
  assert.equal(leftBox.y, rightBox.y);
  assert.ok(Math.abs(rightBox.x - leftBox.x - leftBox.width) < 0.1);
  await left.click();
  assert.equal(await left.getAttribute("aria-pressed"), "true");
  assert.equal(await right.getAttribute("aria-pressed"), null);
  await page.keyboard.press("ArrowRight");
  assert.ok(await isFocused(right));
  await page.keyboard.press("Space");
  assert.equal(await left.getAttribute("aria-pressed"), null);
  assert.equal(await right.getAttribute("aria-pressed"), "true");

  await nativeSlot(page, "2:4").click();
  await beginMotifDrag(page, "2:4", "1:2");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["1:2"]);
  await beginMotifDrag(page, "1:2", "2:4");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:4"]);
});

test("committed bead assignment changes clear motif selection on edit, Undo, and Redo", async (t) => {
  const page = await openNativePainting(t);
  const motif = nativeSlot(page, "1:4");
  const paintTool = page.getByRole("button", { name: "Paint bead", exact: true });
  const selectTool = page.getByRole("button", { name: "Select motif", exact: true });
  const background = page.getByRole("group", { name: "Background Bead Letters" });
  const selectedCount = () => page.locator(".native-canvas button[aria-pressed=true]").count();

  await motif.click();
  await selectTool.click();
  await background.getByRole("checkbox", { name: "Bead Letter A" }).check();
  await motif.click();
  assert.equal(await selectedCount(), 1);
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:4"), "Unassigned");
  const afterUndo = await selectedCount();

  await redoNative(page).click();
  const afterAssignmentRestored = await selectedCount();
  await motif.click();
  await paintTool.click();
  await nativeSlot(page, "1:20").click();
  assert.equal(await nativeColor(page, "1:20"), "Bead Letter B");
  const afterEdit = await selectedCount();

  await undoNative(page).click();
  await selectTool.click();
  await motif.click();
  assert.equal(await selectedCount(), 1);
  await redoNative(page).click();
  assert.equal(await nativeColor(page, "1:20"), "Bead Letter B");
  const afterRedo = await selectedCount();

  assert.deepEqual({ afterUndo, afterAssignmentRestored, afterEdit, afterRedo }, {
    afterUndo: 0, afterAssignmentRestored: 0, afterEdit: 0, afterRedo: 0,
  });
  assert.ok(await background.getByRole("checkbox", { name: "Bead Letter A" }).isChecked());
  await nativeSlot(page, "1:20").click({ modifiers: ["Shift"] });
  assert.equal(await selectedCount(), 1);
  assert.equal(await motif.getAttribute("aria-pressed"), null);
});

test("motif selection survives saving, view changes, visual edits, and no-op paint", async (t) => {
  const page = await openNativePainting(t);
  const motif = nativeSlot(page, "1:4");
  await motif.click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await motif.click();
  const selected = () => motif.getAttribute("aria-pressed");
  assert.equal(await selected(), "true");

  await page.getByRole("button", { name: "Save Pattern", exact: true }).click();
  await page.getByText("Saved to this browser", { exact: true }).waitFor();
  assert.equal(await selected(), "true");
  await page.getByRole("slider", { name: "Seam Offset" }).press("ArrowRight");
  await page.getByRole("checkbox", { name: "Center guide" }).uncheck();
  await page.getByRole("combobox", { name: "Cell size" }).selectOption("small");
  assert.equal(await selected(), "true");

  await page.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await undoNative(page).click();
  assert.equal(await selected(), "true");
  await redoNative(page).click();
  assert.equal(await selected(), "true");
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#224466");
  await page.getByRole("button", { name: "Update Swatch", exact: true }).click();
  assert.equal(await selected(), "true");

  await page.getByRole("button", { name: "Paint bead", exact: true }).click();
  await motif.click();
  assert.equal(await selected(), "true");
});

const motifSelectionIds = (page) => page.locator(".native-canvas button[aria-pressed=true]")
  .evaluateAll((nodes) => nodes.map((node) => node.dataset.positionId).sort());

test("the 41-bead diamond previews and lands on the same faces across the seam", async (t) => {
  const page = await openNativePainting(t);
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  const preview = page.locator(".native-motif-preview");
  const source = [];
  const landing = [];
  for (let row = 1; row <= 9; row++) {
    const span = 4 - Math.abs(row - 5);
    for (let slot = 6 - span; slot <= 6 + span; slot++) {
      source.push(`${row}:${slot}`);
      landing.push(`${row + 3}:${slot + 9}`);
    }
    await page.mouse.move(...await beadCenter(page, row + ":" + (6 - span)));
    await page.mouse.down();
    await page.mouse.move(...await beadCenter(page, row + ":" + (6 + span)));
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  for (const key of ["Home", "ArrowRight", "End"]) {
    await slider.press(key);
    await nativeSlot(page, "5:6").click();
    assert.deepEqual(await motifSelectionIds(page), source.sort());
    if (key === "Home") {
      await beginMotifDrag(page, "5:6", "8:15");
      await preview.waitFor();
      await page.getByRole("combobox", { name: "Cell size" }).selectOption("large");
      await page.mouse.up();
      await preview.waitFor({ state: "hidden" });
      assert.deepEqual(await motifSelectionIds(page), source);
      assert.equal(await nativeColor(page, "8:15"), "Unassigned");
    }
    await beginMotifDrag(page, "5:6", "8:15");
    await preview.waitFor();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await preview.waitFor({ state: "hidden" });
    assert.deepEqual(await motifSelectionIds(page), source);
    await beginMotifDrag(page, "5:6", "8:15");
    await page.getByText("41 bead positions ready to place.").waitFor();
    const marked = await preview.evaluate((overlay, ids) => {
      const bounds = overlay.getBoundingClientRect();
      const context = overlay.getContext("2d");
      return ids.filter(id => {
        const box = document.querySelector(`[data-position-id="${id}"]`).getBoundingClientRect();
        const x = box.x + box.width / 2 - bounds.x;
        const y = box.y + box.height / 2 - bounds.y;
        return context.getImageData(x, y, 1, 1).data[0] === 187;
      });
    }, landing);
    assert.deepEqual(marked, landing);
    await page.mouse.up();
    assert.deepEqual(await motifSelectionIds(page), landing.sort());
    assert.equal(await nativeColor(page, "5:6"), "Unassigned");
    await undoNative(page).click();
    assert.equal(await nativeColor(page, "5:6"), "Bead Letter B");
    assert.equal(await nativeColor(page, "8:15"), "Unassigned");
  }
});

async function beginMotifDrag(page, source, destination) {
  await nativeSlot(page, destination).scrollIntoViewIfNeeded();
  await nativeSlot(page, source).scrollIntoViewIfNeeded();
  await page.mouse.move(...await beadCenter(page, source));
  await page.mouse.down();
  await page.mouse.move(...await beadCenter(page, destination), { steps: 4 });
}

test("moves selected motifs as a group with a live overwrite preview and restores exact history", async (t) => {
  const page = await openNativePainting(t);
  const swatch = page.getByRole("combobox", { name: "Paint Swatch" });
  for (const id of ["2:10", "3:25"]) await nativeSlot(page, id).click();
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#284");
  await page.getByRole("button", { name: "Add Swatch" }).click();
  await nativeSlot(page, "2:11").click();
  await swatch.selectOption("A");
  await nativeSlot(page, "2:12").click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await page.getByRole("checkbox", { name: "Bead Letter A" }).check();
  assert.equal(await page.getByRole("combobox", { name: "Restore with" }).inputValue(), "A");
  await nativeSlot(page, "2:10").click();
  await nativeSlot(page, "3:25").click({ modifiers: ["Shift"] });
  assert.deepEqual(await motifSelectionIds(page), ["2:10", "2:11", "3:25"]);

  await beginMotifDrag(page, "2:10", "2:11");
  await page.getByText("2 existing assignments would be overwritten.", { exact: true }).waitFor();
  await page.locator(".native-motif-preview").waitFor();
  assert.equal(await nativeColor(page, "2:10"), "Bead Letter B");
  assert.equal(await nativeColor(page, "2:12"), "Bead Letter A");
  await page.mouse.up();
  await page.locator(".native-motif-preview").waitFor({ state: "hidden" });
  assert.deepEqual(await motifSelectionIds(page), ["2:11", "2:12", "3:26"]);
  assert.deepEqual(await Promise.all(["2:10", "2:11", "2:12", "3:25", "3:26"].map((id) => nativeColor(page, id))),
    ["Bead Letter A", "Bead Letter B", "Bead Letter C", "Bead Letter A", "Bead Letter B"]);

  await undoNative(page).click();
  assert.deepEqual(await motifSelectionIds(page), []);
  assert.deepEqual(await Promise.all(["2:10", "2:11", "2:12", "3:25", "3:26"].map((id) => nativeColor(page, id))),
    ["Bead Letter B", "Bead Letter C", "Bead Letter A", "Bead Letter B", "Unassigned"]);
  await nativeSlot(page, "2:10").click();
  await beginMotifDrag(page, "2:10", "2:17");
  await page.locator(".native-motif-preview").waitFor();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:10", "2:11"]);
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  assert.ok(await redo.isEnabled());
  await redo.click();
  assert.deepEqual(await motifSelectionIds(page), []);
  assert.equal(await nativeColor(page, "2:12"), "Bead Letter C");
  assert.equal(await nativeColor(page, "3:25"), "Bead Letter A");

  await nativeSlot(page, "2:11").click();
  await nativeSlot(page, "3:26").click({ modifiers: ["Shift"] });
  await beginMotifDrag(page, "2:11", "2:17");
  const preview = page.locator(".native-motif-preview");
  await preview.waitFor();
  await page.keyboard.press("Enter");
  await preview.waitFor({ state: "hidden" });
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:11", "2:12"]);
  assert.equal(await nativeColor(page, "2:17"), "Unassigned");
});

test("uses Unassigned for motif restoration when Undo removes the designated Swatch", async (t) => {
  const page = await openNativePainting(t);
  await nativeSlot(page, "2:10").click();
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#284");
  await page.getByRole("button", { name: "Add Swatch" }).click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await page.getByRole("checkbox", { name: "Bead Letter C" }).check();
  await nativeSlot(page, "2:10").click();
  const restoreWith = page.getByRole("combobox", { name: "Restore with" });
  assert.equal(await restoreWith.inputValue(), "C");

  await undoNative(page).click();
  assert.deepEqual(await motifSelectionIds(page), ["2:10"]);
  assert.equal(await restoreWith.inputValue(), "");
  await beginMotifDrag(page, "2:10", "2:14");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:14"]);
  assert.equal(await nativeColor(page, "2:10"), "Unassigned");
  assert.equal(await nativeColor(page, "2:14"), "Bead Letter B");
});

test("retries an overlapping duplicate, retains the landed footprint, and recomputes fresh components", async (t) => {
  const page = await openNativePainting(t);
  for (const id of ["2:10", "2:11", "2:18"]) await nativeSlot(page, id).click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await nativeSlot(page, "2:10").click();
  const duplicate = page.getByRole("button", { name: "Duplicate", exact: true });
  await duplicate.click();
  await beginMotifDrag(page, "2:10", "2:11");
  const blocked = page.getByText(/Placement blocked.*copy overlaps its source/);
  await blocked.waitFor();
  await page.mouse.up();
  await blocked.waitFor();
  await page.getByRole("slider", { name: "Seam Offset" }).press("ArrowRight");
  await blocked.waitFor({ state: "hidden" });
  assert.deepEqual(await motifSelectionIds(page), ["2:10", "2:11"]);
  assert.equal(await nativeColor(page, "2:12"), "Unassigned");
  assert.equal(await duplicate.getAttribute("aria-pressed"), "true");

  await beginMotifDrag(page, "2:10", "2:16");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:16", "2:17"]);
  assert.equal(await nativeColor(page, "2:10"), "Bead Letter B");
  assert.equal(await duplicate.getAttribute("aria-pressed"), "false");
  await beginMotifDrag(page, "2:16", "2:15");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["2:15", "2:16"]);
  assert.equal(await nativeColor(page, "2:17"), "Unassigned");
  assert.equal(await nativeColor(page, "2:18"), "Bead Letter B");

  await undoNative(page).click();
  assert.equal(await nativeColor(page, "2:17"), "Bead Letter B");
  await nativeSlot(page, "2:16").click();
  assert.deepEqual(await motifSelectionIds(page), ["2:16", "2:17", "2:18"]);
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "2:17"), "Unassigned");
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  await redo.click();
  assert.equal(await nativeColor(page, "2:17"), "Bead Letter B");
  assert.deepEqual(await motifSelectionIds(page), []);
});

test("the same seam-crossing motif drag lands on the same canonical IDs at two Seam Offsets", async (t) => {
  const page = await openNativePainting(t);
  for (const id of ["4:94", "4:95", "5:94"]) await nativeSlot(page, id).click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Seam Offset" });
  const expected = ["3:1", "3:2", "4:2"];
  for (const cut of [0, 3]) {
    if (cut) for (let step = 0; step < cut; step++) await slider.press("ArrowRight");
    const anchor = nativeSlot(page, "4:94");
    await anchor.click();
    assert.deepEqual(await motifSelectionIds(page), ["4:94", "4:95", "5:94"]);
    const start = await beadCenter(page, "4:94");
    const { width } = await anchor.boundingBox();
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(start[0] + width * 3, start[1], { steps: 6 });
    await page.mouse.up();
    assert.deepEqual(await motifSelectionIds(page), expected);
    assert.equal(await nativeColor(page, "4:94"), "Unassigned");
    assert.equal(await nativeColor(page, "4:2"), "Bead Letter B");
    await undoNative(page).click();
  }
});

test("rejects an internal protected placement and previews bottom clipping at a shifted seam", async (t) => {
  const page = await openNativePainting(t);
  for (const id of ["35:29", "35:30", "36:10", "37:11"]) await nativeSlot(page, id).click();
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "38:96").click();
  await page.getByRole("button", { name: "Select motif", exact: true }).click();
  await page.getByRole("checkbox", { name: "Bead Letter A" }).check();
  await page.getByRole("combobox", { name: "Restore with" }).selectOption("");
  await nativeSlot(page, "35:29").click();
  await beginMotifDrag(page, "35:29", "35:34");
  await page.mouse.up();
  await page.getByText(/Placement blocked.*Skipped Stitch/).waitFor();
  assert.deepEqual(await motifSelectionIds(page), ["35:29", "35:30"]);
  assert.equal(await nativeColor(page, "35:29"), "Bead Letter B");

  await page.getByRole("slider", { name: "Seam Offset" }).press("End");
  await nativeSlot(page, "36:10").click();
  await beginMotifDrag(page, "36:10", "37:11");
  await page.getByText("1 bead position clipped.", { exact: true }).waitFor();
  assert.equal(await nativeColor(page, "36:10"), "Bead Letter B");
  await page.mouse.up();
  assert.deepEqual(await motifSelectionIds(page), ["37:11"]);
  assert.equal(await nativeColor(page, "36:10"), "Unassigned");
  assert.equal(await nativeColor(page, "38:11"), "Bead Letter A");
  assert.equal(await nativeColor(page, "38:96"), "Bead Letter A");

  await undoNative(page).click();
  assert.equal(await nativeColor(page, "36:10"), "Bead Letter B");
  await nativeSlot(page, "36:10").click();
  await beginMotifDrag(page, "36:10", "38:11");
  await page.mouse.up();
  await page.getByText(/entire placement is clipped/).waitFor();
  assert.deepEqual(await motifSelectionIds(page), ["36:10", "37:11"]);
  assert.ok(await page.getByRole("button", { name: "Redo", exact: true }).isEnabled());
});

test("standalone Visual Preview keeps upright A–Z outlines inside the rotated faces at supported limits", async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(url);
  const failures = await page.evaluate(async () => {
    const { createPilotPattern, nativeBeadLetters } = await import("/src/lib/native-pattern.ts");
    const { deriveNativeArtwork } = await import("/src/lib/native-artwork.ts");
    const { renderNativeVisualPreviewSvg } = await import("/src/lib/native-visual-preview.ts");
    const pattern = createPilotPattern("Alphabet");
    for (const [index, letter] of [...nativeBeadLetters].entries()) {
      pattern.swatches[letter] = "#abc123";
      pattern.paint[`1:${index + 1}`] = letter;
    }
    const artwork = deriveNativeArtwork(pattern);
    const failures = [];
    for (const dimensions of [{}, { beadWidth: 8, beadHeight: 10 }, { beadWidth: 8.54951, beadHeight: 12.86252 }]) {
      const settings = { ...pattern.artworkSettings.visualPreview, ...dimensions };
      const svg = renderNativeVisualPreviewSvg(artwork, settings);
      const frame = document.createElement("iframe");
      frame.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      await new Promise(resolve => {
        frame.onload = resolve;
        document.body.append(frame);
      });
      const doc = frame.contentDocument;
      for (const [index, letter] of [...nativeBeadLetters].entries()) {
        const face = doc.querySelector(`[data-position-id="1:${index + 1}"]`);
        const label = face.nextElementSibling;
        const path = doc.getElementById(`glyph-${letter}`);
        const matrix = label.getCTM();
        if (matrix.b || matrix.c || matrix.a <= 0 || matrix.d >= 0 || !label.getBBox().width ||
            label.firstElementChild.href.baseVal !== `#${path.id}`) throw new Error(`Invalid outline for ${letter}`);
        const toFace = face.getCTM().inverse().multiply(matrix);
        const length = path.getTotalLength();
        for (let i = 0; i <= 512; i++) {
          if (!face.isPointInFill(path.getPointAtLength(length * i / 512).matrixTransform(toFace))) {
            failures.push([settings.beadWidth, settings.beadHeight, letter]);
            break;
          }
        }
      }
      URL.revokeObjectURL(frame.src);
      frame.remove();
    }
    return failures;
  });
  assert.deepEqual(failures, []);
});

const nativeButton = (page, name) => page.getByRole("button", { name, exact: true });

test("native Artwork locates an Unassigned Bead Position at a nonzero Seam Offset and only readies a complete saved revision", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  await page.getByRole("slider", { name: "Seam Offset" }).press("End");
  await click("Artwork");
  const view = page.locator(".native-artwork");
  await view.getByText("Partial Stringing Quantities").waitFor();
  assert.equal(await view.locator("svg").count(), 1);
  await artworkTab(page, "Stringing Charts").click();
  await view.locator(".chart-preview svg").first().waitFor();
  assert.equal(await view.locator("svg").count(), 5);
  await view.getByText("Partial Stringing Quantities").waitFor();
  await click("Save Pattern");
  await page.getByText("Saved to this browser").waitFor();
  assert.equal(await view.getByText(/Ready to export/).count(), 0);
  await click("Locate in designer");
  assert.ok(await isFocused(nativeSlot(page, "1:1")));
  assert.equal(await page.getByRole("slider", { name: "Seam Offset" }).inputValue(), "94");
  await page.keyboard.press("Space");
  assert.equal(await nativeColor(page, "1:1"), "Bead Letter B");
  await click("Fill all");
  await click("Artwork");
  await view.getByText(/Save to export/).waitFor();
  await view.getByText("B 3,564").waitFor();
  await click("Save Pattern");
  await view.getByText(/Ready to export/).waitFor();
  await undoNative(page).click();
  await view.getByText("Partial Stringing Quantities").waitFor();
  await redoNative(page).click();
  await view.getByText(/Ready to export/).waitFor();
});

const artworkTab = (page, name) => page.getByRole("tab", { name, exact: true });
const artworkMode = (page) => page.getByRole("combobox", { name: "View", exact: true });
const artworkSection = (page) => page.getByRole("combobox", { name: "Stringing Section", exact: true });

async function openArtworkAdvanced(page) {
  const advanced = page.locator(".native-settings details");
  if (await advanced.getAttribute("open") === null) {
    await advanced.locator("summary").click();
  }
}

async function nativeOutputs(page) {
  const view = page.locator(".native-artwork");
  const selectedTab = await view.getByRole("tab", { selected: true }).innerText();
  const advanced = await view.locator(".native-settings details[open]").count();
  await artworkTab(page, "Visual Preview").click();
  const visual = await view.locator(".native-visual svg").evaluateAll(svgs => svgs[0]?.outerHTML);
  await artworkTab(page, "Stringing Charts").click();
  const mode = artworkMode(page);
  await mode.or(view.getByText("Charts unavailable with the applied layout.")).waitFor();
  const display = await mode.count() ? await mode.inputValue() : undefined;
  if (display === "single") await mode.selectOption("all");
  const sections = await view.locator(".chart-preview svg").evaluateAll(svgs => svgs.map(svg => svg.outerHTML));
  if (display === "single") await mode.selectOption("single");
  await artworkTab(page, selectedTab).click();
  if (advanced) await openArtworkAdvanced(page);
  const quantities = await view.getByRole("group", { name: /Stringing Quantities/ }).innerText();
  return { visual, sections, quantities };
}

test("native Artwork keeps applied previews during invalid input and failed saves, then reopens a motif revision", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const width = view.getByLabel("Bead width", { exact: true });
  const rows = view.getByLabel("Crochet Rows per Stringing Section");
  const ready = view.getByText(/Ready to export/);
  await click("Fill all");
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "2:10").click();
  await click("Save Pattern");
  await click("Artwork");
  await ready.waitFor();
  const original = await nativeOutputs(page);
  await openArtworkAdvanced(page);
  await width.fill("9");
  await view.getByRole("alert").filter({ hasText: /width/ }).waitFor();
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  assert.equal(await ready.count(), 0);
  assert.deepEqual(await nativeOutputs(page), original);
  await width.fill("8.2");
  await view.getByLabel("Bead height").fill("11");
  await view.getByLabel("Show column rulers").uncheck();
  await artworkTab(page, "Stringing Charts").click();
  await rows.fill("0");
  await view.getByRole("alert").filter({ hasText: /positive whole/ }).waitFor();
  await rows.fill("8");
  await view.getByLabel(/Merge final/).uncheck();
  await view.getByLabel("Show First-Row Marker").uncheck();
  await view.getByLabel("Row 38 format").selectOption("broken-out");
  await click("Apply settings");
  await view.getByText(/Save to export/).waitFor();
  const applied = await nativeOutputs(page);
  assert.match(applied.visual, /width="8.2" height="11"/);
  assert.match(applied.sections.at(-1), /\(4\)IB/);
  assert.notDeepEqual(applied.sections[0], original.sections[0]);
  await artworkTab(page, "Visual Preview").click();
  await openArtworkAdvanced(page);
  await width.fill("");
  await click("Undo");
  const undone = await nativeOutputs(page);
  assert.deepEqual(undone.sections, original.sections);
  assert.match(undone.visual, /width="8.2" height="11"/);
  assert.equal(await width.inputValue(), "8.2");
  await click("Redo");
  await click("Import workspace");
  await click("Native Pattern editor");
  await failNativeWrites(page);
  await click("Save Pattern");
  await page.getByRole("alert").filter({ hasText: /Could not save/ }).waitFor();
  assert.deepEqual(await nativeOutputs(page), applied);
  assert.equal(await ready.count(), 0);
  await page.evaluate(() => { window.failNativeSave = false; });
  await click("Save Pattern");
  await ready.waitFor();
  const revision = () => view.getByRole("status").getAttribute("data-revision");
  const first = await revision();
  assert.ok(first);
  await openSavedNative(page, "Canvas test");
  await click("Artwork");
  await ready.waitFor();
  assert.deepEqual(await nativeOutputs(page), applied);
  assert.equal(await revision(), first);
  await click("Designer");
  await click("Select motif");
  await page.getByRole("checkbox", { name: "Bead Letter B" }).check();
  await nativeSlot(page, "2:10").click();
  await beginMotifDrag(page, "2:10", "2:14");
  await page.mouse.up();
  await click("Artwork");
  await view.getByText(/Save to export/).waitFor();
  const moved = await nativeOutputs(page);
  assert.notEqual(moved.visual, applied.visual);
  assert.notEqual(moved.sections[0], applied.sections[0]);
  assert.equal(moved.quantities, applied.quantities);
  await view.getByText("A 1", { exact: true }).waitFor();
  await view.getByText("B 3,563").waitFor();
  await click("Save Pattern");
  await ready.waitFor();
  assert.notEqual(await revision(), first);
  await openSavedNative(page, "Canvas test");
  await click("Artwork");
  await ready.waitFor();
  assert.deepEqual(await nativeOutputs(page), moved);
});

test("native Artwork recovers from initial Combined label overflow and drops drafts on Pattern switches and legacy upgrade", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await click("Fill all");
  await click("Save Pattern");
  const backup = JSON.parse(await (await downloadNativeBackup(page)).contents);
  const { pattern } = backup;
  pattern.name = "Wide label";
  for (const letter of "CDEFGHIJKLMNOPQRSTUVW") pattern.swatches[letter] = "#112233";
  for (let slot = 26; slot <= 31; slot++) pattern.paint[`38:${slot}`] = "W";
  pattern.indicatorBeadLetter = "W";
  await click("Restore a backup");
  await chooseNativeBackup(page, backup);
  await click("Restore Pattern");
  await click("Artwork");
  const view = page.locator(".native-artwork");
  await artworkTab(page, "Stringing Charts").click();
  const format = view.getByLabel("Row 38 format");
  const fit = view.getByRole("alert").filter({ hasText: "at least 52 for (10)W" });
  const ready = view.getByText(/Ready to export/);
  await fit.waitFor();
  assert.equal(await view.locator(".chart-preview").count(), 0);
  assert.equal(await ready.count(), 0);
  await click("Go to setting");
  const recoveryWidth = view.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  assert.ok(await isFocused(recoveryWidth));
  const recoverySlider = view.getByRole("slider", { name: "Bead Group width", exact: true });
  assert.equal(await recoverySlider.getAttribute("min"), "52");
  assert.ok(await recoverySlider.isEnabled());
  await recoverySlider.press("Home");
  assert.equal(await recoveryWidth.inputValue(), "52");
  assert.match((await nativeOutputs(page)).sections.at(-1), /\(10\)W/);
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  await click("Undo");
  await fit.waitFor();
  await format.selectOption("broken-out");
  await click("Apply settings");
  const broken = await nativeOutputs(page);
  assert.match(broken.sections.at(-1), /\(6\)W/);
  const section = artworkSection(page);
  await artworkMode(page).selectOption("single");
  await section.selectOption("5");
  await click("Undo");
  await view.getByText("Charts unavailable with the applied layout.").waitFor();
  await click("Redo");
  assert.equal(await section.inputValue(), "5");
  await format.selectOption("combined");
  await fit.waitFor();
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  assert.deepEqual(await nativeOutputs(page), broken);
  await openArtworkAdvanced(page);
  const width = view.getByRole("spinbutton", { name: "Bead Group width" });
  await width.fill("52");
  await click("Apply settings");
  await click("Save Pattern");
  await ready.waitFor();
  assert.match((await nativeOutputs(page)).sections.at(-1), /\(10\)W/);
  await width.fill("39");
  await openSavedNative(page, "Canvas test");
  await click("Artwork");
  await ready.waitFor();
  assert.equal(await view.getByRole("alert").count(), 0);
  await view.getByText("A 3,564").waitFor();
  assert.match((await nativeOutputs(page)).sections.at(-1), /\(72\)A/);

  pattern.name = "Earlier pilot";
  backup.version = 1;
  delete pattern.geometry.terminalPlacement;
  pattern.geometry.designRows.at(-1).slots.pop();
  delete pattern.paint["38:96"];
  pattern.artworkSettings.chartLayout.groupWidth = 52;
  await click("Restore a backup");
  await chooseNativeBackup(page, backup);
  await click("Restore Pattern");
  await click("Artwork");
  await view.getByText("Partial Stringing Quantities").waitFor();
  await view.getByText("Total 3,563").waitFor();
  assert.equal(await ready.count(), 0);
  page.once("dialog", dialog => dialog.accept());
  await click("Upgrade as a copy");
  await click("Artwork");
  await view.getByText("Partial Stringing Quantities").waitFor();
  await click("Locate in designer");
  assert.ok(await isFocused(nativeSlot(page, "38:96")));
  await page.keyboard.press("Space");
  await click("Artwork");
  await view.getByText(/Save to export/).waitFor();
  await click("Save Pattern");
  await ready.waitFor();
  await view.getByText("A 3,564").waitFor();
  await openSavedNative(page, "Earlier pilot");
  await click("Artwork");
  await view.getByText("Total 3,563").waitFor();
});

test("native Artwork retains a fitting preview when rulers overflow and requires a current revision after a conflict", async (t) => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  const click = (name) => nativeButton(page, name).click();
  await click("Native Pattern editor");
  await click("Restore a backup");
  await chooseNativeBackup(page, {
    format: "bead-chart-generator:native-pattern", version: 1,
    pattern: {
      name: "Wide taper",
      geometry: {
        dimensions: { stitchesAround: 100, designRowCount: 1, beadSize: "8/0", bottomDepth: 1 },
        firstRowMarkerId: "1:1",
        designRows: [{ rowNumber: 1, slots: Array.from({ length: 100 }, (_, index) => ({
          id: `1:${index + 1}`, slotNumber: index + 1, role: index ? "skipped-stitch" : "bead",
        })) }],
      },
      paint: { "1:1": "A" }, swatches: { A: "#112233" },
      showFirstRowMarker: true,
    },
  });
  await click("Restore Pattern");
  await click("Artwork");
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  await view.getByRole("alert").filter({ hasText: /column rulers/ }).waitFor();
  await openArtworkAdvanced(page);
  await view.getByLabel("Bead height").fill("12.4");
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  await view.getByLabel("Show column rulers").uncheck();
  await click("Apply settings");
  await click("Save Pattern");
  await ready.waitFor();
  const original = await nativeOutputs(page);
  await view.getByLabel("Show column rulers").check();
  await view.getByRole("alert").filter({ hasText: /frame/ }).waitFor();
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  await click("Discard input");
  assert.deepEqual(await nativeOutputs(page), original);
  await ready.waitFor();

  const other = await context.newPage();
  await other.goto(url);
  await nativeButton(other, "Native Pattern editor").click();
  await openSavedNative(other, "Wide taper");
  await other.getByLabel("Show First-Row Marker").uncheck();
  await nativeButton(other, "Save Pattern").click();
  await nativeButton(page, "Save as a copy").waitFor();
  assert.equal(await ready.count(), 0);
  await view.getByLabel("Bead height").fill("11");
  assert.ok(await nativeButton(page, "Save Pattern").isDisabled());
  await nativeButton(page, "Save as a copy").waitFor();
  assert.equal(await ready.count(), 0);
  await view.getByLabel("Bead height").fill("9");
  await click("Save as a copy");
  await page.getByRole("heading", { name: "Wide taper (2)" }).waitFor();
  assert.equal(await view.getByLabel("Bead height").inputValue(), "9");
  assert.equal(await ready.count(), 0);
  await click("Discard input");
  await ready.waitFor();
  assert.match((await nativeOutputs(page)).visual, /height="11"/);
});

test("native Artwork tabs and section navigation work by keyboard without editing the saved Pattern", async (t) => {
  const page = await openNativePainting(t);
  await nativeButton(page, "Fill all").click();
  await nativeButton(page, "Save Pattern").click();
  await nativeButton(page, "Artwork").click();
  const view = page.locator(".native-artwork");
  await view.getByText(/Ready to export/).waitFor();
  const visual = view.getByRole("tab", { name: "Visual Preview" });
  const charts = view.getByRole("tab", { name: "Stringing Charts" });
  const section = view.getByRole("combobox", { name: "Stringing Section" });
  const previous = view.getByRole("button", { name: "Previous", exact: true });
  const next = view.getByRole("button", { name: "Next", exact: true });

  const revision = await view.locator("[data-revision]").getAttribute("data-revision");
  const canUndo = await undoNative(page).isEnabled();
  await visual.press("ArrowRight");
  assert.ok(await isFocused(charts));
  assert.equal(await charts.getAttribute("aria-selected"), "true");
  const rendered = view.locator(".chart-preview svg");
  assert.equal(await artworkMode(page).inputValue(), "all");
  assert.equal(await rendered.count(), 5);
  const all = await rendered.evaluateAll(svgs => svgs.map(svg => svg.outerHTML));
  await artworkMode(page).selectOption("single");
  assert.equal(await rendered.count(), 1);
  assert.equal(await rendered.evaluate(svg => svg.outerHTML), all[0]);
  assert.equal(await section.inputValue(), "1");
  assert.ok(await previous.isDisabled());
  await next.press("Enter");
  assert.equal(await section.inputValue(), "2");
  assert.match(await section.locator("option:checked").innerText(), /Rows 8–14/);
  await section.press("End");
  assert.equal(await section.inputValue(), "5");
  assert.ok(await next.isDisabled());
  await next.press("Enter");
  assert.ok(await isFocused(next));
  assert.equal(await section.inputValue(), "5");
  await previous.press("Space");
  assert.equal(await section.inputValue(), "4");
  await charts.press("Home");
  assert.ok(await isFocused(visual));
  assert.equal(await view.locator(".chart-preview svg").count(), 0);
  await visual.press("End");
  assert.equal(await section.inputValue(), "4");
  assert.equal(await rendered.evaluate(svg => svg.outerHTML), all[3]);
  await artworkMode(page).selectOption("all");
  assert.deepEqual(await rendered.evaluateAll(svgs => svgs.map(svg => svg.outerHTML)), all);
  assert.equal(await view.locator("[data-revision]").getAttribute("data-revision"), revision);
  assert.equal(await undoNative(page).isEnabled(), canUndo);
  assert.ok(await view.getByRole("button", { name: "Apply settings" }).isDisabled());
});

test("native Artwork resets all settings in one edit and recovers invalid input across tabs", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const select = artworkSection(page);
  const ready = view.getByText(/Ready to export/);
  const width = view.getByRole("spinbutton", { name: "Bead width", exact: true });
  const height = view.getByRole("spinbutton", { name: "Bead height", exact: true });
  const rows = view.getByRole("spinbutton", { name: "Crochet Rows per Stringing Section" });
  const rulers = view.getByRole("checkbox", { name: "Show column rulers" });
  const marker = view.getByRole("checkbox", { name: "Show First-Row Marker" });
  const merge = view.getByRole("checkbox", { name: "Merge final partial section" });
  const format = view.getByRole("combobox", { name: "Row 38 format" });
  const savedPattern = async () => JSON.parse(await (await downloadNativeBackup(page)).contents).pattern;
  const renderedRows = () => view.locator(".chart-preview svg text").evaluateAll(nodes =>
    nodes.map(node => node.textContent).filter(text => /^Row \d+$/.test(text)).map(text => Number(text.slice(4))));

  await click("Fill all");
  await click("Save Pattern");
  const backup = JSON.parse(await (await downloadNativeBackup(page)).contents);
  const defaults = backup.pattern.artworkSettings;
  backup.pattern.name = "Custom artwork";
  backup.pattern.artworkSettings = customizedNativeArtworkSettings;
  backup.pattern.showFirstRowMarker = false;
  await click("Restore a backup");
  await chooseNativeBackup(page, backup);
  await click("Restore Pattern");
  await click("Artwork");
  await ready.waitFor();
  assert.equal(await width.isVisible(), false);

  await openArtworkAdvanced(page);
  await width.fill("9");
  await artworkTab(page, "Stringing Charts").click();
  assert.ok(await view.getByRole("alert").filter({ hasText: "Use a bead width" }).isVisible());
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  assert.equal(await ready.count(), 0);
  await click("Go to Visual Preview settings");
  assert.ok(await isFocused(width));
  assert.equal(await width.inputValue(), "9");
  await width.fill("8.55");
  assert.equal(await width.getAttribute("aria-invalid"), "true");
  await width.fill("8.2");
  await height.fill("");
  await artworkTab(page, "Stringing Charts").click();
  await click("Go to Visual Preview settings");
  assert.ok(await isFocused(height));
  assert.equal(await height.getAttribute("aria-invalid"), "true");
  await height.fill("12.4");
  await artworkTab(page, "Stringing Charts").click();
  await rows.fill("0");
  await artworkTab(page, "Visual Preview").click();
  await click("Go to Stringing Charts settings");
  assert.ok(await isFocused(rows));
  await click("Discard input");
  await ready.waitFor();

  await artworkMode(page).selectOption("single");
  await select.selectOption("10");
  await click("Reset to defaults");
  assert.equal(await select.inputValue(), "10");
  assert.equal(await rows.inputValue(), "7");
  assert.ok(await marker.isChecked());
  assert.ok(await merge.isChecked());
  assert.equal(await format.inputValue(), "combined");
  await artworkTab(page, "Visual Preview").click();
  assert.ok(await rulers.isChecked());
  await openArtworkAdvanced(page);
  assert.equal(await width.inputValue(), "8.43364");
  assert.equal(await height.inputValue(), "12.74252");
  assert.match(await view.locator(".native-visual svg").evaluate(svg => svg.outerHTML), /width="8.2" height="12.4"/);
  await click("Discard input");
  assert.equal(await width.inputValue(), "8.2");
  assert.equal(await height.inputValue(), "12.4");
  assert.equal(await rulers.isChecked(), false);

  await artworkTab(page, "Stringing Charts").click();
  assert.equal(await rows.inputValue(), "4");
  assert.equal(await marker.isChecked(), false);
  assert.equal(await merge.isChecked(), false);
  assert.equal(await format.inputValue(), "broken-out");
  await click("Reset to defaults");
  await click("Apply settings");
  assert.equal(await select.inputValue(), "5");
  assert.match(await select.locator("option:checked").innerText(), /Rows 29–38/);
  assert.deepEqual(await renderedRows(), [38, 37, 36, 35, 34, 33, 32, 31, 30, 29]);
  await click("Undo");
  assert.equal(await select.inputValue(), "5");
  assert.match(await select.locator("option:checked").innerText(), /Rows 17–20/);
  assert.deepEqual(await renderedRows(), [20, 19, 18, 17]);
  assert.equal(await marker.isChecked(), false);
  assert.equal(await rows.inputValue(), "4");
  await click("Redo");
  assert.equal(await marker.isChecked(), true);
  assert.equal(await rows.inputValue(), "7");
  assert.equal(await select.inputValue(), "5");
  assert.match(await select.locator("option:checked").innerText(), /Rows 29–38/);
  assert.deepEqual(await renderedRows(), [38, 37, 36, 35, 34, 33, 32, 31, 30, 29]);
  await click("Save Pattern");
  await ready.waitFor();
  const reset = await savedPattern();
  assert.deepEqual(reset.artworkSettings, defaults);
  assert.equal(reset.showFirstRowMarker, true);

  // Saving a new applied edit while a draft is present writes only the applied edit.
  await rows.fill("8");
  await click("Apply settings");
  await rows.fill("2");
  await marker.uncheck();
  await click("Save Pattern");
  await page.getByText("Saved to this browser").waitFor();
  assert.equal(await rows.inputValue(), "2");
  assert.equal(await ready.count(), 0);
  const saved = await savedPattern();
  assert.deepEqual(saved.artworkSettings, { ...defaults, sectionSettings: { rowsPerSection: 8, mergeFinalPartialSection: true } });
  assert.equal(saved.showFirstRowMarker, true);
  assert.equal("tab" in saved, false);
  assert.equal("sectionIndex" in saved, false);
  await openSavedNative(page, "Custom artwork");
  await click("Artwork");
  assert.equal(await artworkTab(page, "Visual Preview").getAttribute("aria-selected"), "true");
  await artworkTab(page, "Stringing Charts").click();
  await ready.waitFor();
  assert.equal(await artworkMode(page).inputValue(), "all");
  await artworkMode(page).selectOption("single");
  assert.equal(await select.inputValue(), "1");
  assert.equal(await rows.inputValue(), "8");
  assert.ok(await marker.isChecked());
});

test("native Artwork keeps settings within reach beside short and tall charts and stacks them on a phone", async (t) => {
  const page = await openNativePainting(t, { width: 1280, height: 720 });
  const view = page.locator(".native-artwork");
  const settings = view.getByRole("heading", { name: "Stringing Charts settings" });
  const chart = view.locator(".chart-preview svg");
  const rows = view.getByRole("spinbutton", { name: "Crochet Rows per Stringing Section" });
  const apply = nativeButton(page, "Apply settings");

  await nativeButton(page, "Fill all").click();
  await nativeButton(page, "Artwork").click();
  const visual = view.locator(".native-visual");
  const visualSettings = view.getByRole("heading", { name: "Visual Preview settings" });
  const visualBox = await visual.boundingBox();
  assert.ok(visualBox.width > 1100);
  assert.ok((await visualSettings.boundingBox()).y < visualBox.y);
  assert.equal(await visual.locator("svg").evaluate(svg => Math.round(svg.getBoundingClientRect().width)), Math.round(visualBox.width));
  await artworkTab(page, "Stringing Charts").click();
  await artworkMode(page).selectOption("single");
  await chart.waitFor();
  await view.getByRole("tabpanel").evaluate(panel => panel.scrollIntoView({ block: "start" }));
  const settingsBox = await settings.boundingBox();
  const shortBox = await chart.boundingBox();
  assert.ok(settingsBox.x + settingsBox.width < shortBox.x);
  assert.equal(shortBox.width, 776);
  assert.ok(shortBox.height < 720);
  await rows.fill("18");
  await apply.click();
  await chart.evaluate(svg => svg.lastElementChild.scrollIntoView({ block: "center" }));
  const tallBox = await chart.boundingBox();
  const applyBox = await apply.boundingBox();
  assert.ok(tallBox.height > 720);
  assert.ok(tallBox.y < 0 && tallBox.y + tallBox.height > 540);
  assert.ok(applyBox.y >= 0 && applyBox.y + applyBox.height < 720);
  const scrollBefore = await page.evaluate(() => scrollY);
  await view.getByRole("checkbox", { name: "Show First-Row Marker" }).uncheck();
  await apply.click();
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - scrollBefore) < 5);
  await openArtworkAdvanced(page);
  const margin = view.getByRole("spinbutton", { name: "Outer margin" });
  await margin.fill("8");
  assert.ok(await apply.isDisabled());
  const marginBox = await margin.boundingBox();
  assert.ok(marginBox.y >= 0 && marginBox.y + marginBox.height < 720);
  const next = nativeButton(page, "Next");
  const nextBox = await next.boundingBox();
  assert.ok(nextBox.y >= 0 && nextBox.y + nextBox.height < 720);
  await next.click();
  assert.equal(await artworkSection(page).inputValue(), "2");
  const secondChart = await chart.boundingBox();
  assert.ok(secondChart.y >= 0 && secondChart.y < 150);
  await nativeButton(page, "Previous").click();
  await artworkMode(page).selectOption("all");
  const laterChart = view.locator(".chart-preview svg").last();
  await laterChart.evaluate(svg => svg.lastElementChild.scrollIntoView({ block: "center" }));
  const sidebar = await view.getByRole("heading", { name: "Stringing Charts settings" }).boundingBox();
  const sidebarApply = await apply.boundingBox();
  assert.ok(sidebar.y >= 0 && sidebarApply.y + sidebarApply.height < 720, JSON.stringify({ sidebar, sidebarApply }));
  await artworkMode(page).selectOption("single");

  await page.setViewportSize({ width: 390, height: 844 });
  for (const tab of ["Visual Preview", "Stringing Charts"]) {
    await artworkTab(page, tab).click();
    const scrollable = view.getByRole("region", { name: /artwork|Section 1 preview/ });
    const artworkBox = await scrollable.boundingBox();
    const panelBox = await view.getByRole("tabpanel").getByRole("heading", { name: `${tab} settings` }).boundingBox();
    assert.ok(panelBox.y < artworkBox.y);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    assert.ok(await scrollable.evaluate(region => region.scrollWidth > region.clientWidth));
    await scrollable.press("ArrowRight");
    await page.waitForFunction(region => region.scrollLeft > 0, await scrollable.elementHandle(), { timeout: 4000 });
  }
});

test("native Artwork live styling fits native charts, preserves structural input and groups slider history", async (t) => {
  const page = await openNativePainting(t, { width: 1366, height: 768 });
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  const sections = view.locator(".chart-preview svg");
  const width = view.getByRole("spinbutton", { name: "Bead Group width", exact: true });
  const slider = view.getByRole("slider", { name: "Bead Group width", exact: true });
  const rows = view.getByRole("spinbutton", { name: "Crochet Rows per Stringing Section" });
  const chartWidth = () => sections.first().locator("rect").first().getAttribute("width");

  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await ready.waitFor();
  const savedRevision = await view.locator("[data-revision]").getAttribute("data-revision");
  await openArtworkAdvanced(page);
  const beadWidth = view.getByRole("spinbutton", { name: "Bead width", exact: true });
  const beadHeight = view.getByRole("spinbutton", { name: "Bead height", exact: true });
  const visual = () => view.locator(".native-visual svg").evaluate(svg => svg.outerHTML);
  await beadWidth.fill("8.21");
  await beadHeight.fill("11.2");
  assert.match(await visual(), /width="8.21" height="11.2"/);
  await view.getByText(/Save to export/).waitFor();
  await beadHeight.fill("");
  assert.match(await visual(), /width="8.21" height="11.2"/);
  await artworkTab(page, "Stringing Charts").click();
  await click("Go to Visual Preview settings");
  assert.ok(await isFocused(beadHeight));
  await click("Discard input");
  assert.equal(await beadHeight.inputValue(), "11.2");
  await click("Undo");
  assert.match(await visual(), /width="8.21" height="12.74252"/);
  await click("Redo");

  await artworkTab(page, "Stringing Charts").click();
  await openArtworkAdvanced(page);
  await rows.fill("18");
  await view.getByLabel("Row 38 format").selectOption("broken-out");
  await width.fill("062");
  assert.equal(await width.inputValue(), "062");
  assert.ok(await isFocused(width));
  assert.equal(await slider.inputValue(), "62");
  assert.equal(await chartWidth(), "62");
  assert.equal(await sections.count(), 5);
  assert.match(await sections.last().evaluate(svg => svg.outerHTML), /\(72\)B/);
  await width.fill("");
  assert.equal(await chartWidth(), "62");
  assert.equal(await width.getAttribute("aria-invalid"), "true");
  assert.ok(await nativeButton(page, "Apply settings").isDisabled());
  await artworkTab(page, "Visual Preview").click();
  await click("Go to Stringing Charts settings");
  assert.ok(await isFocused(width));
  assert.equal(await width.inputValue(), "");
  assert.equal(await rows.inputValue(), "18");
  await width.fill("62");
  assert.ok(await nativeButton(page, "Apply settings").isEnabled());
  await click("Save Pattern");
  await page.getByText("Saved to this browser").waitFor();
  assert.equal(await ready.count(), 0);
  await click("Discard input");
  await ready.waitFor();
  assert.notEqual(await view.locator("[data-revision]").getAttribute("data-revision"), savedRevision);
  assert.equal(await rows.inputValue(), "7");
  assert.equal(await chartWidth(), "62");

  // A physical drag renders multiple previews before release and undoes as one edit.
  await page.clock.install();
  const beforeDrag = await storedPatterns(page);
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.18, y);
  await page.mouse.down();
  const intermediate = await chartWidth();
  await page.clock.fastForward(31000);
  assert.deepEqual(await storedPatterns(page), beforeDrag);
  await page.mouse.move(box.x + box.width * 0.30, y, { steps: 5 });
  const final = await chartWidth();
  assert.notEqual(intermediate, final);
  assert.equal(await slider.inputValue(), final);
  await page.mouse.up();
  await ready.waitFor();
  await click("Undo");
  assert.equal(await chartWidth(), "62");
  await view.getByText(/Save to export/).waitFor();
  await click("Redo");
  await ready.waitFor();
  assert.equal(await chartWidth(), final);
  await artworkMode(page).selectOption("single");
  await slider.press("ArrowLeft");
  assert.equal(await chartWidth(), String(Number(final) - 1));
  assert.equal(await sections.count(), 1);
});

test("native Artwork keeps a newly valid styling draft pending until confirmed or discarded", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const continuation = view.getByRole("spinbutton", { name: "Continuation line gap", exact: true });
  const rowGap = view.getByRole("spinbutton", { name: "Crochet Row gap", exact: true });
  const ready = view.getByText(/Ready to export/);
  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await openArtworkAdvanced(page);
  await continuation.fill("20");
  assert.equal(await continuation.getAttribute("aria-invalid"), "true");
  await rowGap.fill("25");
  assert.equal(await continuation.inputValue(), "20");
  assert.equal(await continuation.getAttribute("aria-invalid"), null);
  assert.ok(await nativeButton(page, "Discard input").isEnabled());
  await click("Save Pattern");
  await page.getByText("Saved to this browser").waitFor();
  assert.equal(await ready.count(), 0);

  await artworkTab(page, "Visual Preview").click();
  await click("Go to Stringing Charts settings");
  assert.ok(await isFocused(continuation));
  await continuation.press("Enter");
  assert.equal(await view.getByRole("slider", { name: "Continuation line gap", exact: true }).inputValue(), "20");
  await view.getByText(/Save to export/).waitFor();
  await click("Undo");
  await ready.waitFor();
  assert.equal(await continuation.inputValue(), "5");
  assert.equal(await rowGap.inputValue(), "25");
});

const nativeSvgButton = (page, artwork) => page.locator(".native-artwork").getByRole("button", {
  name: `Download SVG for ${artwork}`, exact: true,
});

async function readNativeSvg(page, artwork, filename) {
  const [file] = await Promise.all([page.waitForEvent("download"), nativeSvgButton(page, artwork).click()]);
  assert.equal(file.suggestedFilename(), filename);
  assert.equal(await file.failure(), null);
  const svg = await readFile(await file.path(), "utf8");
  assert.ok(Buffer.byteLength(svg) < 3_000_000);
  return svg;
}

function artworkAlpha(page, svg, samples) {
  return page.evaluate(async ({ svg, samples }) => {
    const drawing = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    const [, , width, height] = drawing.getAttribute("viewBox").split(" ").map(Number);
    drawing.setAttribute("width", String(width));
    drawing.setAttribute("height", String(height));
    const image = new Image();
    image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(drawing));
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return samples.map(([x, y]) => context.getImageData(x, y, 1, 1).data[3]);
  }, { svg, samples });
}

test("native individual SVG files match the saved Visual Preview and both Stringing Chart viewing modes", async (t) => {
  const page = await openNativePainting(t, undefined, "Étoile / Canvas?");
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  await click("Artwork");
  assert.ok(await nativeSvgButton(page, "Visual Preview").isDisabled());
  await click("Designer");
  await click("Fill all");
  await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
  await nativeSlot(page, "2:10").click();
  await click("Artwork");
  assert.ok(await nativeSvgButton(page, "Visual Preview").isDisabled());
  await click("Save Pattern");
  await ready.waitFor();

  const visual = await readNativeSvg(page, "Visual Preview", "etoile-canvas-visual-preview.svg");
  assert.match(visual, /version="1.1" width="200" height="124.49799" viewBox="0 0 996 620"/);
  assert.doesNotMatch(visual, /<text|<image|<foreignObject/);
  assert.match(visual, /<defs><path id="glyph-/);
  assert.equal((visual.match(/<rect /g) ?? []).length, 3564);
  assert.match(visual, /data-position-id="38:96"[^>]*translate\(968\.6666\d+ 517\.9\)/);
  assert.match(visual, /88.9\) scale/);
  assert.match(visual, /537.1\) scale/);
  const matchesVisualPreview = (svg) => view.locator(".native-visual svg").evaluate((preview, svg) => {
    const parse = (value) => new DOMParser().parseFromString(value, "image/svg+xml").documentElement;
    return parse(svg).isEqualNode(parse(preview.outerHTML));
  }, svg);
  assert.ok(await matchesVisualPreview(visual));
  assert.deepEqual(await artworkAlpha(page, visual, [[0, 0], [355, 507], [969, 518]]), [0, 0, 255]);

  await artworkTab(page, "Stringing Charts").click();
  const sectionOneFile = "etoile-canvas-section-1.svg";
  const firstChart = await readNativeSvg(page, "Stringing Section 1", sectionOneFile);
  assert.match(firstChart, /<rect [^>]*stroke="#192d2a"/);
  const finalSection = "Stringing Section 5";
  const filename = "etoile-canvas-section-5.svg";
  const chart = await readNativeSvg(page, finalSection, filename);
  const section = view.locator("svg[data-section-number='5']");
  const viewBox = await section.getAttribute("viewBox");
  const height = Number(viewBox.split(" ").at(-1));
  assert.match(chart, /version="1.1"/);
  assert.ok(chart.includes(`viewBox="${viewBox}"`));
  assert.ok(chart.includes(`width="200" height="${200 * height / 776}"`));
  assert.doesNotMatch(chart, /<text|<image|<foreignObject|href=|font-family/);
  assert.match(chart, /<g transform="translate\([^"]+\) scale\(/);
  assert.deepEqual(await artworkAlpha(page, chart, [[0, 0], [80, 36]]), [0, 255]);
  assert.equal(await section.getByText("(72)B", { exact: true }).count(), 1);
  const [difference] = await comparePngs(page, await screenshotArtwork(page, 5, chart), await screenshotArtwork(page, 5));
  assert.ok(difference < 0.025, String(difference));
  await artworkMode(page).selectOption("single");
  await artworkSection(page).selectOption("5");
  assert.equal(await readNativeSvg(page, finalSection, filename), chart);

  await view.getByLabel("Row 38 format").selectOption("broken-out");
  assert.ok(await nativeSvgButton(page, finalSection).isDisabled());
  await click("Apply settings");
  assert.ok(await nativeSvgButton(page, finalSection).isDisabled());
  await click("Save Pattern");
  await ready.waitFor();
  const brokenOut = await readNativeSvg(page, finalSection, filename);
  assert.notEqual(brokenOut, chart);
  assert.deepEqual(await section.locator("text").evaluateAll(nodes =>
    nodes.slice(2, 7).map(node => node.textContent)), ["(31)B", "(4)IB", "(32)B", "(4)IB", "(1)B"]);
  const [brokenOutDifference] = await comparePngs(page,
    await screenshotArtwork(page, 5, brokenOut), await screenshotArtwork(page, 5));
  assert.ok(brokenOutDifference < 0.025, String(brokenOutDifference));

  await click("Designer");
  await click("Select motif");
  await page.getByRole("checkbox", { name: "Bead Letter B" }).check();
  await nativeSlot(page, "2:10").click();
  await beginMotifDrag(page, "2:10", "2:14");
  await page.mouse.up();
  await click("Artwork");
  assert.ok(await nativeSvgButton(page, "Visual Preview").isDisabled());
  await click("Save Pattern");
  await ready.waitFor();
  const moved = await readNativeSvg(page, "Visual Preview", "etoile-canvas-visual-preview.svg");
  assert.ok(moved !== visual);
  assert.ok(await matchesVisualPreview(moved));
  await artworkTab(page, "Stringing Charts").click();
  const movedChart = await readNativeSvg(page, "Stringing Section 1", sectionOneFile);
  assert.notEqual(movedChart, firstChart);
  const [movedDifference] = await comparePngs(page,
    await screenshotArtwork(page, 1, movedChart), await screenshotArtwork(page, 1));
  assert.ok(movedDifference < 0.025, String(movedDifference));
});

async function holdNextNativeSvg(page) {
  await page.evaluate(() => {
    const schedule = window.setTimeout;
    window.setTimeout = function (callback, delay, ...args) {
      if (delay !== 0) return schedule(callback, delay, ...args);
      window.setTimeout = schedule;
      window.releaseNativeSvg = () => {
        delete window.releaseNativeSvg;
        schedule(callback, 0, ...args);
      };
      return 0;
    };
  });
}

async function failNextNativeDelivery(page, filename) {
  await page.evaluate((filename) => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download !== filename) return click.call(this);
      HTMLAnchorElement.prototype.click = click;
      throw new Error("Browser could not start this download");
    };
  }, filename);
}

const releaseNativeSvg = (page) => page.evaluate(() => window.releaseNativeSvg());

for (const failingArtwork of ["Visual Preview", "Stringing Section 1"]) {
  test(`native SVG delivery keeps click-time files and ignores a late ${failingArtwork} failure after save`, async (t) => {
    const page = await openNativePainting(t);
    const click = (name) => nativeButton(page, name).click();
    const view = page.locator(".native-artwork");
    const ready = view.getByText(/Ready to export/);
    const section = "Stringing Section 1";
    const visual = "Visual Preview";
    const files = {
      [visual]: "canvas-test-visual-preview.svg",
      [section]: "canvas-test-section-1.svg",
    };
    const tab = (target) => artworkTab(page, target === visual ? visual : "Stringing Charts").click();
    const succeedingArtwork = failingArtwork === visual ? section : visual;
    const first = section;
    const second = visual;
    const retry = (target) => view.getByRole("button", { name: `Retry SVG for ${target}` });
    await click("Fill all");
    await click("Save Pattern");
    await click("Artwork");
    await ready.waitFor();
    await tab(succeedingArtwork);
    const original = await readNativeSvg(page, succeedingArtwork, files[succeedingArtwork]);

    await tab(first);
    await holdNextNativeSvg(page);
    // Two clicks in one turn can reach the request boundary before disabled state renders.
    await nativeSvgButton(page, first).evaluate(button => {
      button.click();
      button.click();
    });
    await page.waitForFunction(() => window.releaseNativeSvg);
    assert.ok(await nativeSvgButton(page, first).isDisabled());

    await tab(second);
    await nativeSvgButton(page, second).click();
    await view.getByText("Queued…", { exact: true }).waitFor();
    await failNextNativeDelivery(page, files[failingArtwork]);
    await tab(visual);
    await view.getByLabel("Show column rulers").uncheck();
    assert.ok(await nativeSvgButton(page, visual).isDisabled());
    await tab(section);
    await artworkMode(page).selectOption("single");
    await artworkSection(page).selectOption("2");
    await view.getByLabel("Show First-Row Marker").uncheck();
    await click("Apply settings");
    await click("Save Pattern");
    await ready.waitFor();
    await artworkSection(page).selectOption("1");
    await tab(failingArtwork);
    await nativeSvgButton(page, failingArtwork).click();
    await view.getByText("Queued…", { exact: true }).waitFor();

    const downloads = [];
    page.on("download", file => downloads.push(file));
    const newFile = page.waitForEvent("download", { predicate: file => file.suggestedFilename() === files[failingArtwork] });
    await releaseNativeSvg(page);
    const updated = await newFile;
    assert.deepEqual(downloads.map(file => file.suggestedFilename()), [files[succeedingArtwork], files[failingArtwork]]);
    assert.equal(await readFile(await downloads[0].path(), "utf8"), original);
    const updatedSvg = await readFile(await updated.path(), "utf8");
    assert.equal(await retry(failingArtwork).count(), 0);
    assert.equal(updatedSvg, await readNativeSvg(page, failingArtwork, files[failingArtwork]));
    if (failingArtwork === visual) {
      assert.ok(!updatedSvg.includes("88.9) scale"));
    } else {
      // The marker has a dark stroke on its bead rectangle, unlike the reading arrow.
      assert.ok(!/<rect [^>]*stroke="#192d2a"/.test(updatedSvg));
    }
  });
}

test("native SVG retry uses the same saved capture and a superseding save clears its failure", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const visual = "Visual Preview";
  const filename = "canvas-test-visual-preview.svg";
  const retry = view.getByRole("button", { name: "Retry SVG for Visual Preview" });
  const failure = view.getByRole("alert").filter({ hasText: "Could not download the SVG for Visual Preview" });

  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await view.getByText(/Ready to export/).waitFor();
  const saved = await readNativeSvg(page, visual, filename);
  await page.evaluate(() => {
    const BrowserBlob = window.Blob;
    window.Blob = class extends BrowserBlob {
      constructor(parts, options) {
        if (options?.type.startsWith("image/svg+xml")) {
          window.Blob = BrowserBlob;
          // Pad the UTF-8 SVG to the rejection boundary without changing its artwork.
          const remaining = 3_000_000 - new TextEncoder().encode(parts[0]).length - 7;
          super([...parts, "<!--" + "é".repeat(Math.floor(remaining / 2)) + " ".repeat(remaining % 2) + "-->"], options);
        } else {
          super(parts, options);
        }
      }
    };
  });
  await nativeSvgButton(page, visual).click();
  await failure.waitFor();
  assert.match(await failure.textContent(), /too large to upload to Canva/);
  await view.getByLabel("Show column rulers").uncheck();
  assert.ok(await retry.isDisabled());
  await click("Discard input");
  const [file] = await Promise.all([page.waitForEvent("download"), retry.click()]);
  assert.equal(file.suggestedFilename(), filename);
  assert.equal(await readFile(await file.path(), "utf8"), saved);
  assert.equal(await failure.count(), 0);

  await failNextNativeDelivery(page, filename);
  await nativeSvgButton(page, visual).click();
  await failure.waitFor();
  await view.getByLabel("Show column rulers").uncheck();
  await click("Apply settings");
  await click("Save Pattern");
  await view.getByText(/Ready to export/).waitFor();
  assert.equal(await retry.count(), 0);
  assert.equal(await failure.count(), 0);
  const updated = await readNativeSvg(page, visual, filename);
  assert.ok(!updated.includes("88.9) scale"));
});

test("native Stringing Chart retry recovers from capture and serialization failures on the same revision", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const section = "Stringing Section 1";
  const filename = "canvas-test-section-1.svg";
  const retry = view.getByRole("button", { name: `Retry SVG for ${section}` });
  const attempts = [];
  page.on("download", file => attempts.push(file.suggestedFilename()));
  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await view.getByText(/Ready to export/).waitFor();
  const expected = await readNativeSvg(page, section, filename);

  await view.locator("svg[data-section-number='1']").evaluate(svg => {
    svg.cloneNode = () => {
      delete svg.cloneNode;
      throw new Error("Could not copy the chart");
    };
  });
  await nativeSvgButton(page, section).click();
  await view.getByRole("alert").filter({ hasText: "could not capture the saved preview" }).waitFor();
  await page.evaluate(() => {
    const serialize = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function () {
      XMLSerializer.prototype.serializeToString = serialize;
      throw new Error("Could not serialize the chart");
    };
  });
  await retry.click();
  await view.getByRole("alert").filter({ hasText: "could not generate the SVG" }).waitFor();
  assert.deepEqual(attempts, [filename]);
  const [file] = await Promise.all([page.waitForEvent("download"), retry.click()]);
  assert.equal(file.suggestedFilename(), filename);
  assert.equal(await readFile(await file.path(), "utf8"), expected);
  assert.equal(await retry.count(), 0);
});

test("native SVG cancellation and Artwork disposal retire only their own requests", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const visual = "Visual Preview";
  const section = "Stringing Section 1";
  const ready = view.getByText(/Ready to export/);
  const cancel = (target) => view.getByRole("button", { name: `Cancel SVG download for ${target}` });

  await click("Fill all");
  await click("Save Pattern");
  await click("Create another Pattern");
  await page.getByLabel("Pattern name").fill("Another design");
  await click("Create Pattern");
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#b25");
  await click("Add Swatch");
  await click("Fill all");
  await click("Save Pattern");
  await openSavedNative(page, "Canvas test");

  await click("Artwork");
  await ready.waitFor();
  await holdNextNativeSvg(page);
  await nativeSvgButton(page, visual).click();
  await page.waitForFunction(() => window.releaseNativeSvg);
  await artworkTab(page, "Stringing Charts").click();
  await nativeSvgButton(page, section).click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await cancel(section).click();
  await nativeSvgButton(page, section).click();
  await artworkTab(page, visual).click();

  const downloads = [];
  page.on("download", file => downloads.push(file.suggestedFilename()));
  await Promise.all([page.waitForEvent("download"), cancel(visual).click()]);
  await releaseNativeSvg(page);
  assert.deepEqual(downloads, ["canvas-test-section-1.svg"]);

  await holdNextNativeSvg(page);
  await nativeSvgButton(page, visual).click();
  await page.waitForFunction(() => window.releaseNativeSvg);
  await artworkTab(page, "Stringing Charts").click();
  await nativeSvgButton(page, section).click();
  await click("Designer");
  await click("Artwork");
  await ready.waitFor();
  assert.ok(await nativeSvgButton(page, visual).isEnabled());
  await releaseNativeSvg(page);

  await artworkTab(page, "Stringing Charts").click();
  await holdNextNativeSvg(page);
  await nativeSvgButton(page, section).click();
  await page.waitForFunction(() => window.releaseNativeSvg);
  await artworkTab(page, visual).click();
  await nativeSvgButton(page, visual).click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await openSavedNative(page, "Another design");
  await click("Artwork");
  await ready.waitFor();
  await readNativeSvg(page, visual, "another-design-visual-preview.svg");
  await releaseNativeSvg(page);
  assert.deepEqual(downloads, ["canvas-test-section-1.svg", "another-design-visual-preview.svg"]);
  assert.equal(await view.getByRole("alert").count(), 0);
});

const nativeZipButton = (page) => page.locator(".native-artwork").getByRole("button", {
  name: "Download All SVGs", exact: true,
});

// Chromium can suppress the 11th rapid download. Keep each ZIP and its five SVGs on a fresh page.
for (const format of ["combined", "broken-out"]) {
  test(`native Stringing Chart ZIP matches every individual SVG with Row 38 ${format}`, async (t) => {
    const page = await openNativePainting(t, undefined, "Étoile / Canvas?");
    const click = (name) => nativeButton(page, name).click();
    const view = page.locator(".native-artwork");
    const zip = nativeZipButton(page);

    await click("Artwork");
    await artworkTab(page, "Stringing Charts").click();
    assert.ok(await zip.isDisabled());
    await click("Designer");
    await click("Fill all");
    await page.getByRole("combobox", { name: "Paint Swatch" }).selectOption("A");
    await nativeSlot(page, "2:10").click();
    await click("Save Pattern");
    await click("Artwork");
    await artworkTab(page, "Stringing Charts").click();
    await artworkMode(page).selectOption("single");
    await artworkSection(page).selectOption("5");
    await view.locator("svg[data-section-number='5']").waitFor();
    assert.equal(await view.locator("svg[data-section-number]").count(), 1);

    if (format === "broken-out") {
      await view.getByLabel("Row 38 format").selectOption(format);
      assert.ok(await zip.isDisabled());
      await click("Apply settings");
      assert.ok(await zip.isDisabled());
      await click("Save Pattern");
    }
    await view.getByText(/Ready to export/).waitFor();

    const [archive] = await Promise.all([page.waitForEvent("download"), zip.click()]);
    assert.equal(archive.suggestedFilename(), "etoile-canvas-stringing-charts.zip");
    assert.equal(await artworkSection(page).inputValue(), "5");
    assert.equal(await view.locator("svg[data-section-number]").count(), 1);
    const entryNames = [];
    const entries = await readZip(archive, entryNames);
    const names = Array.from({ length: 5 }, (_, index) => `etoile-canvas-section-${index + 1}.svg`);
    assert.deepEqual(entryNames, names);
    for (const [index, filename] of names.entries()) {
      const number = index + 1;
      await artworkSection(page).selectOption(String(number));
      const svg = await readNativeSvg(page, `Stringing Section ${number}`, filename);
      assert.deepEqual(Buffer.from(entries[filename]), Buffer.from(svg));
    }
  });
}

async function holdZipReads(page, count = 1) {
  await page.evaluate(count => {
    const read = Blob.prototype.arrayBuffer;
    window.zipReads = [];
    Blob.prototype.arrayBuffer = function () {
      if (!this.type.startsWith("image/svg+xml")) return read.call(this);
      return new Promise((resolve, reject) => {
        window.zipReads.push({
          finish: () => resolve(read.call(this)),
          fail: () => reject(new Error("Delayed SVG byte read failed")),
        });
        if (window.zipReads.length === count) Blob.prototype.arrayBuffer = read;
      });
    };
  }, count);
}

function settleZipRead(page, index, action) {
  return page.evaluate(({ index, action }) => window.zipReads[index][action](), { index, action });
}

test("a native ZIP queued behind an individual SVG keeps its saved Stringing Sections through an edit and save", async (t) => {
  const page = await openPattern(t);
  await setSwatches(page, { A: "#abcdef" });
  const imported = await downloadChart(page, 1);
  await createNativePainting(page, url);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  const zip = nativeZipButton(page);
  const section = "Stringing Section 1";
  const filename = "canvas-test-section-1.svg";

  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await ready.waitFor();
  const original = await readNativeSvg(page, section, filename);
  await holdNextNativeSvg(page);
  await nativeSvgButton(page, section).click();
  await page.waitForFunction(() => window.releaseNativeSvg);
  await zip.evaluate(button => { button.click(); button.click(); });
  await view.getByText("Queued…", { exact: true }).waitFor();

  await view.getByLabel("Show First-Row Marker").uncheck();
  await view.getByLabel("Crochet Rows per Stringing Section").fill("15");
  assert.ok(await zip.isDisabled());
  await click("Apply settings");
  await click("Save Pattern");
  await ready.waitFor();
  await zip.click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Import workspace", exact: true }).click();
  await batchButton(page).click();
  await page.getByText("Preparing chart artwork…", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await view.getByText("Queued…", { exact: true }).waitFor();

  const downloads = [];
  page.on("download", file => downloads.push(file));
  const latest = page.waitForEvent("download", {
    predicate: file => file.suggestedFilename() === "synthetic-outline-editor-stringing-charts.zip",
  });
  await releaseNativeSvg(page);
  await latest;
  await view.getByText("ZIP download started.", { exact: true }).waitFor();
  assert.deepEqual(downloads.map(file => file.suggestedFilename()), [
    filename, "canvas-test-stringing-charts.zip", "canvas-test-stringing-charts.zip",
    "synthetic-outline-editor-stringing-charts.zip",
  ]);
  const [individual, oldArchive, newArchive, importArchive] = downloads;
  assert.equal(await readFile(await individual.path(), "utf8"), original);
  const oldEntries = await readZip(oldArchive);
  const newEntries = await readZip(newArchive);
  assert.equal(Object.keys(oldEntries).length, 5);
  assert.equal(Object.keys(newEntries).length, 2);
  assert.deepEqual(Buffer.from(oldEntries[filename]), Buffer.from(original));
  const updated = await readNativeSvg(page, section, filename);
  assert.notEqual(updated, original);
  assert.deepEqual(Buffer.from(newEntries[filename]), Buffer.from(updated));
  const importEntries = await readZip(importArchive);
  assert.deepEqual(Object.keys(importEntries), [imported.suggestedFilename()]);
  assert.deepEqual(Buffer.from(importEntries[imported.suggestedFilename()]), await readFile(await imported.path()));
});

test("late native ZIP failure after a save preserves the newer request and its retry", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  const retry = view.getByRole("button", { name: "Retry ZIP", exact: true });
  const zip = nativeZipButton(page);
  const section = "Stringing Section 1";
  const filename = "canvas-test-section-1.svg";
  const progress = (number) => view.getByText(`Generating SVG ${number} of 5…`, { exact: true });

  await click("Fill all");
  await click("Save Pattern");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await ready.waitFor();
  const original = await readNativeSvg(page, section, filename);

  await holdZipReads(page, 3);
  await zip.click();
  await page.waitForFunction(() => window.zipReads.length === 1);
  await progress(1).waitFor();
  await nativeSvgButton(page, section).click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await view.getByLabel("Show First-Row Marker").uncheck();
  await click("Apply settings");
  await click("Save Pattern");
  await ready.waitFor();
  await zip.click();

  const [individual] = await Promise.all([page.waitForEvent("download"), settleZipRead(page, 0, "fail")]);
  assert.equal(individual.suggestedFilename(), filename);
  assert.equal(await readFile(await individual.path(), "utf8"), original);
  await page.waitForFunction(() => window.zipReads.length === 2);
  await progress(1).waitFor();
  assert.equal(await retry.count(), 0);

  await settleZipRead(page, 1, "finish");
  await page.waitForFunction(() => window.zipReads.length === 3);
  await progress(2).waitFor();
  const downloads = [];
  page.on("download", file => downloads.push(file.suggestedFilename()));
  await settleZipRead(page, 2, "fail");
  const error = view.getByRole("alert").filter({ hasText: "Could not export Stringing Section 2" });
  await error.waitFor();
  assert.deepEqual(downloads, []);
  await view.getByLabel("Show First-Row Marker").check();
  assert.ok(await retry.isDisabled());
  await click("Discard input");
  const [archive] = await Promise.all([page.waitForEvent("download"), retry.click()]);
  assert.equal(await error.count(), 0);
  assert.deepEqual(downloads, ["canvas-test-stringing-charts.zip"]);
  const entries = await readZip(archive);
  const updated = await readNativeSvg(page, section, filename);
  assert.notEqual(updated, original);
  assert.deepEqual(Buffer.from(entries[filename]), Buffer.from(updated));
});

test("native ZIP cancellation and Pattern replacement release the queue for other downloads", async (t) => {
  const page = await openNativePainting(t);
  const click = (name) => nativeButton(page, name).click();
  const view = page.locator(".native-artwork");
  const ready = view.getByText(/Ready to export/);
  const zip = nativeZipButton(page);
  const cancel = view.getByRole("button", { name: "Cancel ZIP download", exact: true });
  const section = "Stringing Section 1";

  await click("Fill all");
  await click("Save Pattern");
  await click("Create another Pattern");
  await page.getByLabel("Pattern name").fill("Another design");
  await click("Create Pattern");
  await page.getByRole("textbox", { name: "Swatch hex color" }).fill("#b25");
  await click("Add Swatch");
  await click("Fill all");
  await click("Save Pattern");
  await openSavedNative(page, "Canvas test");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await ready.waitFor();
  const downloads = [];
  page.on("download", file => downloads.push(file.suggestedFilename()));

  await holdNextNativeSvg(page);
  await nativeSvgButton(page, section).click();
  await page.waitForFunction(() => window.releaseNativeSvg);
  await zip.click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await cancel.click();
  assert.ok(await zip.isEnabled());

  await holdZipReads(page, 2);
  await zip.click();
  await releaseNativeSvg(page);
  await page.waitForFunction(() => window.zipReads.length === 1);
  await nativeSvgButton(page, section).click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await Promise.all([page.waitForEvent("download"), cancel.click()]);
  await zip.click();
  await page.waitForFunction(() => window.zipReads.length === 2);
  await settleZipRead(page, 0, "fail");
  assert.ok(await cancel.isEnabled());
  assert.equal(await view.getByRole("alert").count(), 0);

  await nativeSvgButton(page, section).click();
  await view.getByText("Queued…", { exact: true }).waitFor();
  await openSavedNative(page, "Another design");
  await click("Artwork");
  await artworkTab(page, "Stringing Charts").click();
  await ready.waitFor();
  const [archive] = await Promise.all([page.waitForEvent("download"), zip.click()]);
  assert.equal(archive.suggestedFilename(), "another-design-stringing-charts.zip");
  assert.equal(Object.keys(await readZip(archive)).length, 5);
  await settleZipRead(page, 1, "finish");
  assert.deepEqual(downloads, [
    "canvas-test-section-1.svg", "canvas-test-section-1.svg", "another-design-stringing-charts.zip",
  ]);
  assert.equal(await view.getByRole("alert").count(), 0);
});

test("native Help keeps keyboard focus inside and preserves the selected motif on dismissal", async (t) => {
  const page = await openNativePainting(t);
  const bead = nativeSlot(page, "1:3");
  await bead.click();
  await nativeButton(page, "Select motif").click();
  await bead.click();
  assert.equal(await bead.getAttribute("aria-pressed"), "true");

  const help = nativeButton(page, "Help");
  await help.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Help" });
  const close = dialog.getByRole("button", { name: "Close" });
  assert.ok(await isFocused(close));
  assert.deepEqual(await dialog.getByRole("heading").allTextContents(), ["Designer", "Keyboard", "Artwork"]);
  await undoNative(page).focus();
  assert.ok(await isFocused(close));
  for (const key of ["Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    assert.ok(await dialog.locator(":focus-visible").count());
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await isFocused(help));

  await help.click();
  await dialog.getByRole("heading", { name: "Keyboard" }).click();
  assert.ok(await dialog.isVisible());
  const box = await dialog.boundingBox();
  const middle = box.y + box.height / 2;
  await page.mouse.click(box.x, middle);
  assert.ok(await dialog.isVisible(), "clicking the dialog border keeps Help open");
  await page.mouse.click(box.x - 10, middle);
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await isFocused(help));
  assert.equal(await nativeButton(page, "Select motif").getAttribute("aria-pressed"), "true");
  assert.equal(await bead.getAttribute("aria-pressed"), "true");
  assert.ok(await nativeButton(page, "Save Pattern").isEnabled());
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:3"), "Unassigned");
});

test("native Help scrolls at narrow widths and preserves pending Artwork settings and section", async (t) => {
  const page = await openNativePainting(t);
  await nativeButton(page, "Fill all").click();
  await nativeButton(page, "Save Pattern").click();
  await nativeButton(page, "Artwork").click();
  const charts = page.getByRole("tab", { name: "Stringing Charts" });
  await charts.click();
  await artworkMode(page).selectOption("single");
  const section = page.getByRole("combobox", { name: "Stringing Section" });
  await section.selectOption("2");
  const rows = page.getByLabel("Crochet Rows per Stringing Section");
  await rows.fill("4");
  await page.setViewportSize({ width: 320, height: 300 });
  const help = nativeButton(page, "Help");
  await help.press("Space");
  const dialog = page.getByRole("dialog", { name: "Help" });
  const topics = dialog.getByRole("region", { name: "Help topics" });
  await page.keyboard.press("Tab");
  assert.ok(await hasFocusRing(topics));
  assert.ok(await topics.evaluate(node => node.scrollWidth <= node.clientWidth && node.scrollHeight > node.clientHeight));
  await page.keyboard.press("End");
  await page.waitForFunction(node => node.scrollTop + node.clientHeight >= node.scrollHeight - 1, await topics.elementHandle());
  const close = dialog.getByRole("button", { name: "Close" });
  const box = await close.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 300 && box.x >= 0 && box.x + box.width <= 320);
  await page.keyboard.press("Shift+Tab");
  assert.ok(await isFocused(close));
  await page.keyboard.press("Enter");
  assert.ok(await isFocused(help));
  assert.equal(await charts.getAttribute("aria-selected"), "true");
  assert.equal(await section.inputValue(), "2");
  assert.equal(await rows.inputValue(), "4");
  assert.ok(await nativeButton(page, "Apply settings").isEnabled());
  assert.ok(await nativeButton(page, "Save Pattern").isEnabled());
});

const nativeLibraryKey = "bead-chart-generator:native-library";
const storedPatterns = (page) => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.patterns ?? [], nativeLibraryKey);
const exitWarning = (page) => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

async function openAutosaveFixture(t) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  t.after(() => context.close());
  context.setDefaultTimeout(4000);
  const page = await context.newPage();
  await createNativePainting(page, url);
  await page.clock.install();
  const save = nativeButton(page, "Save Pattern");
  const saved = page.getByText("Saved to this browser", { exact: true });
  return { page, save, saved };
}

test("native autosave needs first Save and persists Swatch-only changes on schedule through Import", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await page.getByText("Not saved yet", { exact: true }).waitFor();
  assert.ok(await exitWarning(page));
  await undoNative(page).click();
  await undoNative(page).click();
  assert.equal(await exitWarning(page), false);
  await redoNative(page).click();
  await redoNative(page).click();
  await page.clock.fastForward(60000);
  assert.deepEqual(await storedPatterns(page), []);
  await save.click();
  await saved.waitFor();
  const original = await storedPatterns(page);
  await save.click();
  await saved.waitFor();
  assert.deepEqual(await storedPatterns(page), original);
  for (const hex of ["#345", "#567"]) {
    await page.getByLabel("Swatch hex color").fill(hex);
    await nativeButton(page, "Update Swatch").click();
    await page.clock.fastForward(11000);
  }
  await nativeButton(page, "Import workspace").click();
  assert.ok(await exitWarning(page));
  assert.deepEqual(await storedPatterns(page), original);
  await page.clock.fastForward(9000);
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).patterns[0].pattern.swatches.B === "#556677", nativeLibraryKey);
  await nativeButton(page, "Native Pattern editor").click();
  await saved.waitFor();
  assert.equal(await exitWarning(page), false);
  await openSavedNative(page, "Canvas test");
  const backup = await downloadNativeBackup(page);
  assert.equal(JSON.parse(await backup.contents).pattern.swatches.B, "#556677");
});

test("native autosave retries unreadable storage without treating it as a deleted revision", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  await nativeSlot(page, "1:4").click();
  await page.evaluate(key => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (item) {
      if (key === item && !window.allowRead) throw new Error("Unavailable");
      return read.call(this, item);
    };
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, nativeLibraryKey);
  await page.getByText(/Could not verify the saved revision/).waitFor();
  assert.equal(await nativeButton(page, "Save as a copy").count(), 0);
  await page.clock.fastForward(31000);
  await failNativeWrites(page);
  await page.evaluate(() => { window.allowRead = true; });
  await page.clock.fastForward(31000);
  await page.getByRole("alert").filter({ hasText: "Could not save the Pattern" }).waitFor();
  await page.evaluate(() => { window.failNativeSave = false; });
  await page.clock.fastForward(31000);
  await saved.waitFor();
  assert.equal((await storedPatterns(page))[0].pattern.paint["1:4"], "B");
  await page.evaluate(key => {
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
  }, nativeLibraryKey);
  await nativeButton(page, "Save as a copy").waitFor();
  await undoNative(page).click();
  await redoNative(page).click();
  await page.clock.fastForward(60000);
  assert.ok(await nativeButton(page, "Save as a copy").isVisible());
  assert.deepEqual(await storedPatterns(page), []);
});

test("native autosave serializes manual requests and waits for an active stroke", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  await page.evaluate(async key => {
    await new Promise(acquired => {
      void navigator.locks.request(key, () => new Promise(release => {
        window.releaseSave = release;
        acquired();
      }));
    });
  }, nativeLibraryKey);
  await nativeSlot(page, "1:3").click();
  await page.clock.fastForward(31000);
  await page.getByText("Saving…", { exact: true }).waitFor();
  for (const action of ["Create another Pattern", "Open saved Pattern", "Restore a backup"]) {
    assert.ok(await nativeButton(page, action).isDisabled());
  }
  await undoNative(page).click();
  assert.ok(await exitWarning(page));
  await save.click();
  await save.click();
  await page.mouse.move(...await beadCenter(page, "1:5"));
  await page.mouse.down();
  await page.evaluate(() => window.releaseSave());
  await page.getByText("Unsaved changes", { exact: true }).waitFor();
  await page.clock.fastForward(31000);
  assert.deepEqual((await storedPatterns(page))[0].pattern.paint, { "1:3": "B" });
  await page.mouse.up();
  await saved.waitFor();
  assert.deepEqual((await storedPatterns(page))[0].pattern.paint, { "1:5": "B" });
  await undoNative(page).click();
  assert.equal(await nativeColor(page, "1:5"), "Unassigned");
});

test("native autosave retries ordinary failures, pauses for replacement and drops old deadlines", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  const failed = page.getByText("Save failed — changes remain open", { exact: true });
  await failNativeWrites(page);
  await save.click();
  await failed.waitFor();
  await page.evaluate(() => { window.failNativeSave = false; });
  await page.clock.fastForward(61000);
  assert.deepEqual(await storedPatterns(page), []);
  await save.click();
  await saved.waitFor();
  const original = await storedPatterns(page);
  await nativeSlot(page, "1:4").click();
  await nativeButton(page, "Restore a backup").click();
  await page.clock.fastForward(31000);
  assert.deepEqual(await storedPatterns(page), original);
  await page.evaluate(() => { window.failNativeSave = true; });
  await nativeButton(page, "Cancel restore").click();
  await failed.waitFor();
  await nativeButton(page, "Import workspace").click();
  await page.getByRole("alert").filter({ hasText: "Could not save the Pattern" }).waitFor();
  await page.evaluate(() => { window.failNativeSave = false; });
  await page.clock.fastForward(31000);
  await nativeButton(page, "Native Pattern editor").click();
  await saved.waitFor();
  const recovered = await storedPatterns(page);
  assert.equal(recovered[0].pattern.paint["1:4"], "B");
  await nativeSlot(page, "1:5").click();
  await nativeButton(page, "Create another Pattern").click();
  await page.clock.fastForward(31000);
  await page.getByLabel("Pattern name").fill("Replacement");
  await nativeButton(page, "Create Pattern").click();
  await page.clock.fastForward(31000);
  assert.deepEqual(await storedPatterns(page), recovered);
  assert.equal(await exitWarning(page), false);
});

test("native autosave never retargets a reviewed Restore after a concurrent edit", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  const backup = JSON.parse(await (await downloadNativeBackup(page)).contents);
  await nativeButton(page, "Restore a backup").click();
  await chooseNativeBackup(page, backup);
  const replace = nativeButton(page, "Replace saved Pattern");
  await replace.waitFor();
  await page.evaluate(key => {
    const library = JSON.parse(localStorage.getItem(key));
    library.patterns[0].revision = "other-tab";
    library.patterns[0].pattern.paint["1:4"] = "A";
    localStorage.setItem(key, JSON.stringify(library));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, nativeLibraryKey);
  await replace.click();
  await page.getByText(/Review the current restore options/).waitFor();
  assert.equal((await storedPatterns(page))[0].revision, "other-tab");
  await nativeButton(page, "Cancel restore").click();
  await nativeButton(page, "Save as a copy").waitFor();
});

test("native autosave waits for stroke cancellation and verifies a queued clean Save", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  const original = await storedPatterns(page);
  await nativeSlot(page, "1:3").click();
  await page.mouse.move(...await beadCenter(page, "1:5"));
  await page.mouse.down();
  await page.clock.fastForward(31000);
  assert.deepEqual(await storedPatterns(page), original);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await saved.waitFor();
  assert.deepEqual((await storedPatterns(page))[0].pattern.paint, { "1:3": "B" });

  await page.mouse.move(...await beadCenter(page, "1:6"));
  await page.mouse.down();
  await save.evaluate(button => button.click());
  await page.evaluate(key => localStorage.removeItem(key), nativeLibraryKey);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await nativeButton(page, "Save as a copy").waitFor();
  assert.deepEqual(await storedPatterns(page), []);
});

// Control the boundary on either side of one real Web Lock request. The
// library write and the other tab's storage event both use the browser.
async function holdNativeSave(page, phase) {
  await page.evaluate(({ key, phase }) => {
    const request = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = async (name, ...args) => {
      if (name !== key) return request(name, ...args);
      navigator.locks.request = request;
      const wait = () => new Promise(resolve => { window.resumeSave = resolve; });
      if (phase === "before write") await wait();
      const result = await request(name, ...args);
      if (phase === "after write") await wait();
      return result;
    };
  }, { key: nativeLibraryKey, phase });
}

for (const phase of ["before write", "after write"]) {
  test(`a library refresh ${phase} keeps our revision and another tab's Pattern`, async (t) => {
    const { page, save, saved } = await openAutosaveFixture(t);
    await save.click();
    await saved.waitFor();
    const other = await page.context().newPage();
    await createNativePainting(other, url, "Other Pattern");
    await holdNativeSave(page, phase);
    await nativeSlot(page, "1:3").click();
    await page.clock.fastForward(31000);
    await page.waitForFunction(() => !!window.resumeSave);
    await nativeSlot(page, "1:4").click();
    await nativeButton(other, "Save Pattern").click();
    const library = page.getByLabel("Saved Pattern", { exact: true });
    await library.selectOption("Other Pattern");
    await page.evaluate(() => window.resumeSave());
    await page.getByText("Saving…", { exact: true }).waitFor({ state: "hidden" });
    assert.equal(await nativeButton(page, "Save as a copy").count(), 0);
    assert.equal(await library.inputValue(), "Other Pattern");
    await page.clock.fastForward(31000);
    await saved.waitFor();
    const patterns = await storedPatterns(page);
    assert.deepEqual(patterns[0].pattern.paint, { "1:3": "B", "1:4": "B" });
    assert.equal(patterns[1].pattern.name, "Other Pattern");
  });
}

test("a second tab replacing our new revision before delivery still requires Save as a copy", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  await holdNativeSave(page, "after write");
  await nativeSlot(page, "1:3").click();
  await save.click();
  await page.waitForFunction(() => !!window.resumeSave);
  const other = await page.context().newPage();
  await other.goto(url);
  await nativeButton(other, "Native Pattern editor").click();
  await openSavedNative(other, "Canvas test");
  await nativeSlot(other, "1:5").click();
  await page.evaluate(key => {
    window.sawExternalSave = new Promise(resolve => {
      window.addEventListener("storage", event => {
        if (event.key === key) resolve();
      });
    });
  }, nativeLibraryKey);
  await nativeButton(other, "Save Pattern").click();
  await page.evaluate(() => window.sawExternalSave);
  await page.evaluate(() => window.resumeSave());
  await nativeButton(page, "Save as a copy").waitFor();
  await nativeSlot(page, "1:4").click();
  await page.clock.fastForward(31000);
  const [original] = await storedPatterns(page);
  assert.deepEqual(original.pattern.paint, { "1:3": "B", "1:5": "A" });
  await nativeButton(page, "Save as a copy").click();
  await saved.waitFor();
  const [unchanged, copy] = await storedPatterns(page);
  assert.deepEqual(unchanged, original);
  assert.deepEqual(copy.pattern.paint, { "1:3": "B", "1:4": "B" });
});

test("reselecting the previous Pattern during first Save keeps it selected for Open", async (t) => {
  const { page, save, saved } = await openAutosaveFixture(t);
  await save.click();
  await saved.waitFor();
  const other = await page.context().newPage();
  await createNativePainting(other, url, "Second Pattern");
  await nativeButton(other, "Save Pattern").click();
  const library = page.getByLabel("Saved Pattern", { exact: true });
  await library.locator('option[value="Second Pattern"]').waitFor({ state: "attached" });
  await nativeButton(page, "Create another Pattern").click();
  await page.getByLabel("Pattern name").fill("Another design");
  await nativeButton(page, "Create Pattern").click();
  assert.equal(await library.inputValue(), "Canvas test");
  await holdNativeSave(page, "after write");
  await save.click();
  await page.waitForFunction(() => !!window.resumeSave);
  await library.press("ArrowDown");
  assert.equal(await library.inputValue(), "Second Pattern");
  await library.press("ArrowUp");
  assert.equal(await library.inputValue(), "Canvas test");
  await page.evaluate(() => window.resumeSave());
  await saved.waitFor();
  assert.equal(await library.inputValue(), "Canvas test");
  await nativeButton(page, "Open saved Pattern").click();
  await page.getByRole("heading", { name: "Canvas test", exact: true }).waitFor();
});
