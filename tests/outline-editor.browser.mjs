import assert from "node:assert/strict";
import { after, before, test } from "node:test";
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

async function openPattern(t, rows = ["2A 2A"], viewport = { width: 1366, height: 768 }) {
  const page = await browser.newPage({ viewport });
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
