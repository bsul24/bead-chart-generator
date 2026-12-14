import type { ArtworkDownloadSnapshot, DownloadableArtwork, useNativeArtworkDownloads } from "./lib/use-native-artwork-downloads";

export function NativeArtworkDownload({ downloads, artwork, capture }: {
  downloads: ReturnType<typeof useNativeArtworkDownloads>;
  artwork: DownloadableArtwork;
  capture: (patternName: string) => ArtworkDownloadSnapshot | undefined;
}) {
  const feedback = downloads.feedback[artwork];
  const working = feedback?.phase === "queued" || feedback?.phase === "preparing";
  const failed = feedback?.phase === "failed";
  const archive = artwork === "Stringing Chart ZIP";
  const action = archive ? (failed ? "Retry ZIP" : "Download All SVGs") : (failed ? "Retry SVG" : "Download SVG");

  return (
    <div className="native-tool-row">
      <button type="button" aria-label={archive ? undefined : `${action} for ${artwork}`} disabled={!downloads.ready || working}
        onClick={() => downloads.start(artwork, capture, failed ? feedback.request : undefined)}>
        {action}
      </button>
      {working && <>
        <button type="button" className="secondary-button"
          aria-label={archive ? "Cancel ZIP download" : `Cancel SVG download for ${artwork}`}
          onClick={() => downloads.cancel(feedback.request)}>Cancel</button>
        <p role="status">{feedback.phase === "queued" ? "Queued…" : feedback.progress}</p>
      </>}
      {failed && <p className="import-error" role="alert">
        {archive ? "Could not download the Stringing Chart ZIP." : `Could not download the SVG for ${artwork}.`} {feedback.error}
      </p>}
      {feedback?.phase === "delivered" && <p role="status">{archive ? "ZIP" : "SVG"} download started.</p>}
    </div>
  );
}
