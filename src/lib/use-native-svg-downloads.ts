import { useLayoutEffect, useRef, useState } from "react";
import { enqueueDownload } from "./chart-downloads";
import { downloadBlob, SvgExportError } from "./file-download";
import type { SavedNativePattern } from "./native-pattern-library";

export type SvgSnapshot = { filename: string; createBlob: () => Blob };
export type DownloadableArtwork = "Visual Preview" | `Stringing Section ${number}`;
type Request = {
  artwork: DownloadableArtwork;
  saved: SavedNativePattern;
  snapshot?: SvgSnapshot;
  controller: AbortController;
};
type Feedback =
  | { phase: "queued" | "preparing"; request: Request }
  | { phase: "failed"; request: Request; error: string }
  | { phase: "delivered" };

function abortRequest(request: Request) {
  request.controller.abort();
  request.snapshot = undefined;
}

function yieldForDownloadFeedback(signal: AbortSignal) {
  // Let the browser display progress and process cancellation before serialization.
  return new Promise<void>(resolve => {
    const timeout = window.setTimeout(complete, 0);
    signal.addEventListener("abort", complete, { once: true });
    function complete() {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", complete);
      resolve();
    }
  });
}

export function useNativeSvgDownloads(saved: SavedNativePattern | undefined, ready: boolean) {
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

  function start(artwork: DownloadableArtwork, capture: (patternName: string) => SvgSnapshot | undefined, retry?: Request) {
    const requests = active.current;
    if (!requests || !ready || !saved || (retry && retry.saved !== saved)) return;
    if ([...requests].some(request => request.artwork === artwork && request.saved === saved)) return;

    const request: Request = { artwork, saved, controller: new AbortController() };
    function publish(next: Feedback) {
      setFeedback(current => current.saved !== saved ? current : ({
        ...current, byArtwork: { ...current.byArtwork, [artwork]: next },
      }));
    }
    try {
      request.snapshot = retry?.snapshot ?? capture(saved.pattern.name);
      if (!request.snapshot) throw new Error("Preview is unavailable.");
    } catch {
      publish({ request, phase: "failed", error: "The browser could not capture the saved preview." });
      return;
    }
    requests.add(request);
    publish({ request, phase: "queued" });

    const { signal } = request.controller;
    let failureMessage = "The browser could not generate the SVG.";
    void enqueueDownload(async () => {
      if (signal.aborted) return;
      update(request, { request, phase: "preparing" });
      await yieldForDownloadFeedback(signal);
      const snapshot = request.snapshot;
      if (signal.aborted || !snapshot) return;
      const blob = snapshot.createBlob();
      if (signal.aborted) return;
      failureMessage = "The browser could not start the download.";
      downloadBlob(blob, snapshot.filename);
      update(request, { phase: "delivered" });
    }).catch(cause => {
      if (!signal.aborted) update(request, {
        request, phase: "failed",
        error: cause instanceof SvgExportError ? cause.message : failureMessage,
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
