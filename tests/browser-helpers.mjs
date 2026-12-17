import { createServer, preview } from "vite";

export async function startBrowserServer(mode = "development") {
  const loopback = { host: "127.0.0.1", port: 0 };
  const server = mode === "production"
    ? await preview({ preview: loopback })
    : await createServer({ server: { ...loopback, hmr: false } });

  try {
    if (mode === "development") await server.listen();
    return { url: `http://127.0.0.1:${server.httpServer.address().port}/`, close: () => server.close() };
  } catch (error) {
    await server.close();
    throw error;
  }
}

export async function createNativePainting(page, url, name = "Canvas test") {
  await page.goto(url);
  await page.getByRole("button", { name: "Native Pattern editor", exact: true }).click();
  await page.getByLabel("Pattern name").fill(name);
  await page.getByRole("button", { name: "Create Pattern", exact: true }).click();
  for (const hex of ["#abc", "#b25"]) {
    await page.getByRole("textbox", { name: "Swatch hex color" }).fill(hex);
    await page.getByRole("button", { name: "Add Swatch" }).click();
  }
}

export const nativeSlot = (page, id) => page.locator('[data-position-id="' + id + '"]');
export const nativeColor = (page, id) => nativeSlot(page, id).getAttribute("aria-description");

export async function beadCenter(page, id) {
  const { x, y, width, height } = await nativeSlot(page, id).boundingBox();
  return [x + width / 2, y + height / 2];
}

export const nativeHit = (page, point) => page.evaluate(([x, y]) =>
  document.elementFromPoint(x, y)?.closest(".native-slot")?.dataset.positionId, point);

export const nativeFill = (slot) => slot.evaluate(node => getComputedStyle(node.querySelector("rect")).fill);
