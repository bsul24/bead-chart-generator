import { useLayoutEffect, useRef, useState } from "react";
import { ChartArchiveError, enqueueDownload } from "./chart-downloads";
import { downloadBlob, SvgExportError, yieldForDownloadFeedback } from "./file-download";
import type { SavedNativePattern } from "./native-pattern-library";

export type ArtworkDownloadSnapshot = {
  filename: string;
  createBlob: (signal: AbortSignal, onProgress: (current: number, total: number) => void) => Blob | Promise<Blob>;
};
export type DownloadableArtwork = "Visual Preview" | `Stringing Section ${number}` | "Stringing Chart ZIP";
type Request = {
  artwork: DownloadableArtwork;
  saved: SavedNativePattern;
  snapshot?: ArtworkDownloadSnapshot;
  controller: AbortController;
};
type Feedback =
  | { phase: "queued"; request: Request }
  | { phase: "preparing"; request: Request; progress: string }
  | { phase: "failed"; request: Request; error: string }
  | { phase: "delivered" };

function abortRequest(request: Request) {
  request.controller.abort();
  request.snapshot = undefined;
}

export function useNativeArtworkDownloads(saved: SavedNativePattern | undefined, ready: boolean) {
  const active = useRef<Set<Request> | null>(null);
  const [feedback, setFeedback] = useState<{ saved: typeof saved; byArtwork: Partial<Record<DownloadableArtwork, Feedback>> }>(
    () => ({ saved, byArtwork: {} }),
  );
  if (feedback.saved !== saved) setFeedback({ saved, byArtwork: {} });

  useLayoutEffect(() => {
    const requests = new Set<Request>();
    active.current = requests;
    return () => {
      active.current = null;
      for (const request of requests) abortRequest(request);
      requests.clear();
    };
  }, []);

  function update(request: Request, next?: Feedback) {
    setFeedback(current => {
      const owner = current.byArtwork[request.artwork];
      if (!owner || owner.phase === "delivered" || owner.request !== request) return current;
      return { ...current, byArtwork: { ...current.byArtwork, [request.artwork]: next } };
    });
  }

  function start(artwork: DownloadableArtwork, capture: (patternName: string) => ArtworkDownloadSnapshot | undefined, retry?: Request) {
    const requests = active.current;
    if (!requests || !ready || !saved || (retry && retry.saved !== saved)) return;
    if ([...requests].some(request => request.artwork === artwork && request.saved === saved)) return;

    const request: Request = { artwork, saved, controller: new AbortController() };
    function publish(next: Feedback) {
      setFeedback(current => current.saved !== saved ? current : ({
        ...current, byArtwork: { ...current.byArtwork, [artwork]: next },
      }));
    }
    const archive = artwork === "Stringing Chart ZIP";
    try {
      request.snapshot = retry?.snapshot ?? capture(saved.pattern.name);
      if (!request.snapshot) throw new Error("Preview is unavailable.");
    } catch (cause) {
      publish({ request, phase: "failed", error: cause instanceof ChartArchiveError ? cause.message
        : archive ? "The browser could not capture the saved Stringing Charts."
          : "The browser could not capture the saved preview." });
      return;
    }
    requests.add(request);
    publish({ request, phase: "queued" });

    const { signal } = request.controller;
    let failureMessage = archive ? "The browser could not build the ZIP archive." : "The browser could not generate the SVG.";
    function showProgress(progress: string) {
      if (!signal.aborted) update(request, { request, phase: "preparing", progress });
    }
    void enqueueDownload(async () => {
      if (signal.aborted) return;
      showProgress(archive ? "Preparing ZIP…" : "Preparing SVG…");
      await yieldForDownloadFeedback(signal);
      const snapshot = request.snapshot;
      if (signal.aborted || !snapshot) return;
      const blob = await snapshot.createBlob(signal, (current, total) => {
        showProgress(`Generating SVG ${current} of ${total}…`);
      });
      if (signal.aborted) return;
      failureMessage = "The browser could not start the download.";
      downloadBlob(blob, snapshot.filename);
      update(request, { phase: "delivered" });
    }).catch(cause => {
      if (!signal.aborted) update(request, {
        request, phase: "failed",
        error: cause instanceof SvgExportError || cause instanceof ChartArchiveError ? cause.message : failureMessage,
      });
    }).finally(() => {
      requests.delete(request);
    });
  }

  function cancel(request: Request) {
    abortRequest(request);
    active.current?.delete(request);
    update(request);
  }

  return { ready, feedback: feedback.byArtwork, start, cancel };
}
