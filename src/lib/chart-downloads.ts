import { serializeChartSvg } from "./chart-svg";
import { downloadBlob, getPatternFileSlug, SvgExportError, yieldForDownloadFeedback } from "./file-download";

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
  const snapshot = captureChartSvgArchive(charts, patternName, ({ svg }) => {
    // Capture before queueing, while the applied preview still matches the click.
    const artwork = svg.cloneNode(true) as SVGSVGElement;
    return () => artwork;
  });
  return enqueueDownload(async () => {
    downloadBlob(await snapshot.createBlob(undefined, onProgress), snapshot.filename);
  });
}

function waitForArchiveStep<T>(work: T | Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return Promise.resolve(work);
  // Release the delivery queue even if an underlying byte read or import is still pending.
  let abort: () => void;
  return new Promise<T>((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    Promise.resolve(work).then(resolve, reject);
  }).finally(() => signal.removeEventListener("abort", abort));
}

export function captureChartSvgArchive<Chart extends { number: number }>(
  charts: readonly Chart[],
  patternName: string,
  captureArtwork: (chart: Chart) => (signal?: AbortSignal) => SVGSVGElement | Promise<SVGSVGElement>,
) {
  if (charts.length > maxZipEntries) {
    throw new ChartArchiveError("Too many Stringing Sections for one ZIP. Increase Crochet Rows per Stringing Section, then try again.");
  }

  const snapshot = charts.map(chart => ({ render: captureArtwork(chart), number: chart.number }));
  const patternSlug = getPatternFileSlug(patternName);

  // The caller owns the queue slot and browser handoff.
  async function createBlob(signal: AbortSignal | undefined, onProgress: (current: number, total: number) => void) {
    signal?.throwIfAborted();
    const { Zip, ZipDeflate } = await waitForArchiveStep(import("fflate"), signal);
    signal?.throwIfAborted();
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
      for (const [index, { render, number }] of snapshot.entries()) {
        onProgress(index + 1, snapshot.length);
        await yieldForDownloadFeedback(signal);
        signal?.throwIfAborted();
        try {
          const artwork = await waitForArchiveStep(render(signal), signal);
          signal?.throwIfAborted();
          const svg = generateSectionSvg(artwork);
          const bytes = new Uint8Array(await waitForArchiveStep(svg.arrayBuffer(), signal));
          signal?.throwIfAborted();
          const entry = new ZipDeflate(getSectionFilename(patternSlug, number));
          zip.add(entry);
          entry.push(bytes, true);
        } catch (cause) {
          signal?.throwIfAborted();
          const detail = cause instanceof SvgExportError || cause instanceof ChartArchiveError
            ? cause.message
            : "Could not add the SVG to the ZIP. Try downloading all SVGs again.";
          throw new ChartArchiveError(`Could not export Stringing Section ${number}. ${detail}`, { cause });
        }
      }
      zip.end();
      return new Blob(chunks, { type: "application/zip" });
    } finally {
      zip.terminate();
    }
  }

  return { filename: `${patternSlug}-stringing-charts.zip`, createBlob };
}
