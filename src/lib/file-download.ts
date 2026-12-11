export function getPatternFileSlug(patternName: string) {
  return patternName.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-|-$/g, "") || "pattern";
}

export function downloadBlob(blob: Blob, filename: string) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  try {
    link.click();
  } finally {
    // Allow the browser to consume the URL before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }
}
