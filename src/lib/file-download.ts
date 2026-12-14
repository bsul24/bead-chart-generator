const maxSvgBytes = 3_000_000;

export class SvgExportError extends Error {}

export function createSvgBlob(markup: string, sizeError: string) {
  const svg = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
  if (svg.size >= maxSvgBytes) throw new SvgExportError(sizeError);
  return svg;
}

export function getPatternFileSlug(patternName: string) {
  return patternName.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-|-$/g, "") || "pattern";
}

export function yieldForDownloadFeedback(signal?: AbortSignal) {
  return new Promise<void>(resolve => {
    const timeout = window.setTimeout(complete, 0);
    signal?.addEventListener("abort", complete, { once: true });
    function complete() {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", complete);
      resolve();
    }
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const downloadUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = filename;
    link.click();
  } finally {
    // Allow the browser to consume the URL before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }
}
