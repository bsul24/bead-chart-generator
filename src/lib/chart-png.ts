import { getChartFontCss } from "./chart-fonts";

const exportScale = 6;
// Bound the RGBA canvas to 256 MiB. Browsers can fail below this limit.
const maxCanvasPixels = 64 * 1024 * 1024;
const shorterChartHint = "Use fewer Crochet Rows per Stringing Section for a shorter chart.";
const maxZipEntries = 0xffff;
const maxZipBytes = 0xffffffff;

export class ChartArchiveError extends Error {}
export class ChartPngError extends Error {}

let downloadQueue = Promise.resolve();

function enqueueDownload(download: () => Promise<void>) {
  // Hold the queue through the whole ZIP so it does not retain its chunks during another export.
  const result = downloadQueue.then(download);
  downloadQueue = result.catch(() => {});
  return result;
}

async function renderChartPng(artwork: SVGSVGElement) {
  const { width, height } = artwork.viewBox.baseVal;
  const pixelWidth = width * exportScale;
  const pixelHeight = height * exportScale;
  if (pixelWidth <= 0 || pixelHeight <= 0 || pixelWidth * pixelHeight > maxCanvasPixels) {
    throw new ChartPngError(`This chart is too large to export at ${exportScale}×. ${shorterChartHint}`);
  }
  artwork.setAttribute("width", String(pixelWidth));
  artwork.setAttribute("height", String(pixelHeight));

  // An SVG loaded as an image cannot fetch the preview's fonts or use its FontFaceSet.
  const style = document.createElementNS(artwork.namespaceURI, "style");
  style.textContent = getChartFontCss();
  artwork.prepend(style);
  const markup = new XMLSerializer().serializeToString(artwork);
  const source = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  const canvas = document.createElement("canvas");
  let png: Blob;
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    if (image.naturalWidth !== pixelWidth || image.naturalHeight !== pixelHeight) {
      throw new Error("The decoded chart has the wrong dimensions.");
    }

    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create the PNG canvas.");
    context.drawImage(image, 0, 0);

    // Some canvas failures leave a blank surface. The final Bead Group has an opaque Swatch.
    const lastSwatch = artwork.querySelector<SVGRectElement>(":scope > g:last-of-type > rect");
    if (!lastSwatch) throw new Error("No Bead Groups in the chart.");
    const x = (lastSwatch.x.baseVal.value + lastSwatch.width.baseVal.value / 2) * exportScale;
    const y = (lastSwatch.y.baseVal.value + lastSwatch.height.baseVal.value / 2) * exportScale;
    if (context.getImageData(x, y, 1, 1).data[3] !== 255) {
      throw new Error("The PNG canvas did not render the chart.");
    }
    png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob?.size) resolve(blob);
        else reject(new Error("Could not encode the chart as PNG."));
      }, "image/png");
    });
  } catch (cause) {
    throw new ChartPngError(
      `The browser could not render the chart at ${exportScale}×. Try downloading again or use fewer Crochet Rows per Stringing Section.`,
      { cause },
    );
  } finally {
    URL.revokeObjectURL(source);
    canvas.width = canvas.height = 0;
  }

  return png;
}

function getPatternFileSlug(patternName: string) {
  return patternName.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-|-$/g, "") || "pattern";
}

function getSectionFilename(patternSlug: string, sectionNumber: number) {
  return `${patternSlug}-section-${sectionNumber}.png`;
}

function downloadBlob(blob: Blob, filename: string) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  link.click();
  // Allow the browser to consume the URL before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export async function downloadChartPng(svg: SVGSVGElement, patternName: string, sectionNumber: number) {
  const artwork = svg.cloneNode(true) as SVGSVGElement;
  return enqueueDownload(async () => {
    const png = await renderChartPng(artwork);
    downloadBlob(png, getSectionFilename(getPatternFileSlug(patternName), sectionNumber));
  });
}

export async function downloadChartPngArchive(
  charts: readonly { svg: SVGSVGElement; number: number }[],
  patternName: string,
  onProgress: (current: number, total: number) => void,
) {
  if (charts.length > maxZipEntries) {
    throw new ChartArchiveError("Too many Stringing Sections for one ZIP. Increase Crochet Rows per Stringing Section, then try again.");
  }

  // Clone every chart before the first await, while the applied preview still matches the click.
  const snapshot = charts.map(({ svg, number }) => ({ artwork: svg.cloneNode(true) as SVGSVGElement, number }));
  return enqueueDownload(() => buildChartPngArchive(snapshot, getPatternFileSlug(patternName), onProgress));
}

async function buildChartPngArchive(
  snapshot: readonly { artwork: SVGSVGElement; number: number }[],
  patternSlug: string,
  onProgress: (current: number, total: number) => void,
) {
  const { Zip, ZipPassThrough } = await import("fflate");
  const chunks: BlobPart[] = [];
  let archiveBytes = 0;
  const zip = new Zip((error, data) => {
    if (error) throw error;
    archiveBytes += data.byteLength;
    if (archiveBytes > maxZipBytes) {
      throw new ChartArchiveError("The ZIP is too large for a batch download. Try downloading the sections individually.");
    }
    chunks.push(data);
  });

  try {
    for (const [index, { artwork, number }] of snapshot.entries()) {
      onProgress(index + 1, snapshot.length);
      let png: Blob;
      try {
        png = await renderChartPng(artwork);
      } catch (cause) {
        const detail = cause instanceof ChartPngError ? cause.message : `Try downloading again. ${shorterChartHint}`;
        throw new ChartArchiveError(
          `Could not generate Stringing Section ${number}. ${detail}`,
          { cause },
        );
      }
      // PNGs are already compressed. Store each image as soon as it has been rendered.
      const entry = new ZipPassThrough(getSectionFilename(patternSlug, number));
      zip.add(entry);
      entry.push(new Uint8Array(await png.arrayBuffer()), true);
    }
    zip.end();
    downloadBlob(new Blob(chunks, { type: "application/zip" }), `${patternSlug}-stringing-charts.zip`);
  } finally {
    zip.terminate();
  }
}
