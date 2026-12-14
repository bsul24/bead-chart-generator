import { serializeChartSvg } from "./chart-svg";
import { downloadBlob, getPatternFileSlug, SvgExportError } from "./file-download";

const maxZipEntries = 0xffff;
const maxZipBytes = 0xffffffff;

export class ChartArchiveError extends Error {}

let downloadQueue = Promise.resolve();

export function enqueueDownload(download: () => void | Promise<void>) {
  // Keep generation and browser delivery together on the shared queue.
  const result = downloadQueue.then(download);
  downloadQueue = result.catch(() => {});
  return result;
}

function getSectionFilename(patternSlug: string, sectionNumber: number) {
  return `${patternSlug}-section-${sectionNumber}.svg`;
}

function generateSectionSvg(artwork: SVGSVGElement) {
  try {
    return serializeChartSvg(artwork);
  } catch (cause) {
    if (cause instanceof SvgExportError) throw cause;
    throw new SvgExportError("The browser could not generate the SVG. Try downloading again.", { cause });
  }
}

export function captureChartSvgDownload(svg: SVGSVGElement, patternName: string, sectionNumber: number) {
  const artwork = svg.cloneNode(true) as SVGSVGElement;
  const filename = getSectionFilename(getPatternFileSlug(patternName), sectionNumber);
  return { filename, createBlob: () => generateSectionSvg(artwork.cloneNode(true) as SVGSVGElement) };
}

export async function downloadChartSvg(svg: SVGSVGElement, patternName: string, sectionNumber: number) {
  const snapshot = captureChartSvgDownload(svg, patternName, sectionNumber);
  return enqueueDownload(() => downloadBlob(snapshot.createBlob(), snapshot.filename));
}

export async function downloadChartSvgArchive(
  charts: readonly { svg: SVGSVGElement; number: number }[],
  patternName: string,
  onProgress: (current: number, total: number) => void,
) {
  if (charts.length > maxZipEntries) {
    throw new ChartArchiveError("Too many Stringing Sections for one ZIP. Increase Crochet Rows per Stringing Section, then try again.");
  }

  // Clone every chart before the first await, while the applied preview still matches the click.
  const snapshot = charts.map(({ svg, number }) => ({ artwork: svg.cloneNode(true) as SVGSVGElement, number }));
  const patternSlug = getPatternFileSlug(patternName);
  return enqueueDownload(async () => {
    const { Zip, ZipDeflate } = await import("fflate");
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
        // Let the browser update progress and handle input between sections.
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        try {
          const svg = generateSectionSvg(artwork);
          const bytes = new Uint8Array(await svg.arrayBuffer());
          const entry = new ZipDeflate(getSectionFilename(patternSlug, number));
          zip.add(entry);
          entry.push(bytes, true);
        } catch (cause) {
          const detail = cause instanceof SvgExportError || cause instanceof ChartArchiveError
            ? cause.message
            : "Could not add the SVG to the ZIP. Try downloading all SVGs again.";
          throw new ChartArchiveError(`Could not export Stringing Section ${number}. ${detail}`, { cause });
        }
      }
      zip.end();
      downloadBlob(new Blob(chunks, { type: "application/zip" }), `${patternSlug}-stringing-charts.zip`);
    } finally {
      zip.terminate();
    }
  });
}
