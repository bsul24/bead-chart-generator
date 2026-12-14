import { memo, useMemo, useState } from "react";
import { useChartFonts } from "./lib/chart-fonts";
import { deriveNativeArtwork, deriveSavedNativeArtwork, type NativeArtwork } from "./lib/native-artwork";
import { isNativeSessionDirty, type NativeEditingSession } from "./lib/native-editing-session";
import { deriveNativeStringingCharts } from "./lib/native-stringing-charts";
import { renderNativeVisualPreviewSvg } from "./lib/native-visual-preview";
import { NativeStringingChart } from "./NativeStringingChart";
import NativeArtworkControls, { type ArtworkInput } from "./NativeArtworkControls";
import { readVisualPreviewSettings, sameNativeArtworkSettings } from "./lib/native-artwork-settings";
import type { NativePattern, PositionId } from "./types/pattern";

const MissingPositions = memo(function MissingPositions({ ids, locate }: { ids: readonly PositionId[]; locate: (id: PositionId) => void }) {
  const [selected, setSelected] = useState<PositionId>();
  const id = selected && ids.includes(selected) ? selected : ids[0];
  return (
    <div className="native-tool-row">
      <label>
        Unassigned bead ({ids.length.toLocaleString("en-US")})
        <select value={id} onChange={event => setSelected(event.currentTarget.value as PositionId)}>
          {ids.map(position => {
            const [row, slot] = position.split(":");
            return <option key={position} value={position}>Row {row}, slot {slot}</option>;
          })}
        </select>
      </label>
      <button type="button" className="secondary-button" onClick={() => locate(id)}>Locate in designer</button>
    </div>
  );
});

function visualPreview(artwork: NativeArtwork, settings: ArtworkInput["visualPreview"]) {
  try {
    return { svg: renderNativeVisualPreviewSvg(artwork, settings) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cannot render the Visual Preview.";
    return { error: settings.showColumnRulers ? message + " Try turning off column rulers." : message };
  }
}

function chartInputError(pattern: NativePattern, artwork: NativeArtwork, input: ArtworkInput) {
  const candidate = artwork.showFirstRowMarker === input.showFirstRowMarker
    ? artwork
    : deriveNativeArtwork({ ...pattern, showFirstRowMarker: input.showFirstRowMarker });
  const charts = deriveNativeStringingCharts(candidate, input);
  if (!charts.ok) return charts.error;
}

export default function NativeArtworkView({ session, revisionCurrent, locate, commitEdit }: {
  commitEdit: (edit: (pattern: NativePattern) => NativePattern) => void;
  session: NativeEditingSession;
  revisionCurrent: boolean;
  locate: (id: PositionId) => void;
}) {
  const fonts = useChartFonts();
  const { pattern, saved } = session;
  const dirty = isNativeSessionDirty(session);
  const capture = useMemo(() => !dirty && saved ? deriveSavedNativeArtwork(saved) : undefined, [dirty, saved]);
  const artwork = useMemo(() => capture ?? deriveNativeArtwork(pattern), [capture, pattern]);
  const settings = pattern.artworkSettings;
  const [draft, setDraft] = useState<{ base: NativeEditingSession["undo"]; input: ArtworkInput }>();
  // The history cursor changes on edit, Undo and Redo, but survives a save or a copy rename.
  if (draft && draft.base !== session.undo) setDraft(undefined);
  const input = draft?.input ?? { ...settings, showFirstRowMarker: pattern.showFirstRowMarker };
  const pending = input.showFirstRowMarker !== pattern.showFirstRowMarker || !sameNativeArtworkSettings(input, settings);
  const charts = useMemo(() => deriveNativeStringingCharts(artwork, settings), [artwork, settings]);
  const preview = useMemo(() => visualPreview(artwork, settings.visualPreview), [artwork, settings.visualPreview]);
  // The frame depends on geometry and rulers. Trailing Skipped Stitches on
  // restored Patterns can push just the ruler endpoints out of bounds.
  const showRulers = input.visualPreview.showColumnRulers;
  const frameError = useMemo(() => showRulers === settings.visualPreview.showColumnRulers
    ? preview.error
    : visualPreview(artwork, { ...settings.visualPreview, showColumnRulers: showRulers }).error,
  [artwork, preview.error, settings.visualPreview, showRulers]);

  function inputError() {
    try {
      readVisualPreviewSettings(input.visualPreview);
    } catch {
      return "Use a bead width of 8 to 8.54 and height of 10 to 12.86 for a clear fit. Try 8.43364 × 12.74252.";
    }
    return frameError ?? chartInputError(pattern, artwork, input);
  }
  const error = pending ? inputError() : undefined;
  const partial = artwork.status === "partial";
  const totals = Object.entries(artwork.quantities).sort(([a], [b]) => a.localeCompare(b));
  function exportStatus() {
    if (pending) return { message: "Apply or discard settings before export." };
    if (artwork.legacyPilot) return { message: "Upgrade as a copy to include the terminal bead." };
    if (partial) return { message: "Finish coloring to export." };
    if (!charts.ok || !preview.svg) return { message: "Resolve preview errors to export." };
    if (fonts !== "ready") return { message: "Chart fonts required for export." };
    if (dirty) return { message: "Save to export" };
    if (!revisionCurrent || !capture) return { message: "Check the Pattern library and reopen the saved Pattern." };
    return { message: "Ready to export", revision: capture.revision };
  }
  const status = exportStatus();

  return (
    <div className="native-artwork">
      <p role="status" data-revision={status.revision}>
        <strong>{dirty ? "Working copy" : "Saved revision"}</strong> · {status.message}
      </p>
      {artwork.missingPositionIds.length > 0 &&
        <MissingPositions ids={artwork.missingPositionIds} locate={locate} />}
      <h3 id="native-quantities">{partial && "Partial "}Stringing Quantities</h3>
      <div className="native-tool-row" role="group" aria-labelledby="native-quantities">
        {totals.map(([letter, count]) => (
          <span key={letter}>
            <span className="swatch-sample" style={{ backgroundColor: pattern.swatches[letter] }} />
            {letter} {count.toLocaleString("en-US")}
          </span>
        ))}
        <strong>Total {totals.reduce((sum, [, count]) => sum + count, 0).toLocaleString("en-US")}</strong>
      </div>
      <h3>Artwork settings</h3>
      <NativeArtworkControls input={input} change={input => setDraft({ base: session.undo, input })}
        pending={pending} error={error} discard={() => setDraft(undefined)}
        apply={() => {
          const { showFirstRowMarker, ...artworkSettings } = input;
          commitEdit(current => ({ ...current, artworkSettings, showFirstRowMarker }));
          setDraft(undefined);
        }} />
      {!charts.ok && !pending && <p role="alert" className="import-error">{charts.error} Check Chart Layout Settings or Row 38 format.</p>}
      <h3>Visual Preview</h3>
      {preview.svg
        ? <VisualPreview svg={preview.svg} />
        : pending ? <p>Visual Preview unavailable with the applied settings.</p>
          : <p role="alert" className="import-error">{preview.error}</p>}
      <h3>Stringing Charts</h3>
      {fonts === "loading" && <p role="status">Loading chart fonts…</p>}
      {fonts === "failed" && <p role="alert" className="import-error">Could not load the chart fonts. Reload the page to try again.</p>}
      {!charts.ok && <p>Charts unavailable with the applied layout.</p>}
      {fonts === "ready" && charts.ok && charts.charts.map(chart => (
        <article key={chart.number} className="chart-preview">
          <h4>Stringing Section {chart.number}</h4>
          <div className="chart-scroll"><NativeStringingChart chart={chart} /></div>
        </article>
      ))}
    </div>
  );
}

// Only insert the renderer's local outlines and validated bead data. Keep this
// large SVG mounted unchanged while the designer types temporary settings.
const VisualPreview = memo(function VisualPreview({ svg }: { svg: string }) {
  return <div className="native-visual" dangerouslySetInnerHTML={{ __html: svg }} />;
});
