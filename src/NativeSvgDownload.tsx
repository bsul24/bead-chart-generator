import type { DownloadableArtwork, SvgSnapshot, useNativeSvgDownloads } from "./lib/use-native-svg-downloads";

export function NativeSvgDownload({ downloads, artwork, capture }: {
  downloads: ReturnType<typeof useNativeSvgDownloads>;
  artwork: DownloadableArtwork;
  capture: (patternName: string) => SvgSnapshot | undefined;
}) {
  const feedback = downloads.feedback[artwork];
  const working = feedback?.phase === "queued" || feedback?.phase === "preparing";
  const failed = feedback?.phase === "failed";
  const action = failed ? "Retry SVG" : "Download SVG";

  return (
    <div className="native-tool-row">
      <button type="button" aria-label={`${action} for ${artwork}`} disabled={!downloads.ready || working}
        onClick={() => downloads.start(artwork, capture, failed ? feedback.request : undefined)}>
        {action}
      </button>
      {working && <>
        <button type="button" className="secondary-button" aria-label={`Cancel SVG download for ${artwork}`}
          onClick={() => downloads.cancel(feedback.request)}>Cancel</button>
        <p role="status">{feedback.phase === "queued" ? "Queued…" : "Preparing SVG…"}</p>
      </>}
      {failed && <p className="import-error" role="alert">
        Could not download the SVG for {artwork}. {feedback.error}
      </p>}
      {feedback?.phase === "delivered" && <p role="status">SVG download started.</p>}
    </div>
  );
}
