import { memo, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useChartFonts } from "./lib/chart-fonts";
import { deriveNativeArtwork, deriveSavedNativeArtwork, type NativeArtwork } from "./lib/native-artwork";
import { isNativeSessionDirty, type NativeEditingSession } from "./lib/native-editing-session";
import { deriveNativeStringingCharts, layoutNativeStringingCharts, prepareNativeStringingCharts, type NativeStringingChartData } from "./lib/native-stringing-charts";
import { renderNativeVisualPreviewSvg } from "./lib/native-visual-preview";
import { NativeStringingChart } from "./NativeStringingChart";
import { NativeArtworkDownload } from "./NativeArtworkDownload";
import { useNativeArtworkDownloads } from "./lib/use-native-artwork-downloads";
import { captureChartSvgDownload } from "./lib/chart-downloads";
import { captureNativeChartArchive } from "./lib/native-chart-archive";
import { createSvgBlob, getPatternFileSlug } from "./lib/file-download";
import NativeArtworkControls, { type ArtworkInput, type ArtworkSettingsError, type ArtworkTab, type DimensionDrafts, type DimensionField } from "./NativeArtworkControls";
import { createDefaultNativeArtworkSettings, invalidVisualPreviewDimension, sameNativeArtworkSettings } from "./lib/native-artwork-settings";
import { defaultFirstRowMarkerVisibility } from "./lib/native-pattern";
import { getChartLayoutError } from "./lib/chart-layout";
import { getRowsPerSectionError } from "./lib/stringing-sections";
import { chartLayoutFields, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import type { ChartLayoutDrafts } from "./ChartLayoutControls";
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

function chartSettingsError(charts: Extract<ReturnType<typeof deriveNativeStringingCharts>, { ok: false }>): ArtworkSettingsError {
  return { tab: "Stringing Charts", field: charts.field, message: charts.error };
}

const tabs: readonly ArtworkTab[] = ["Visual Preview", "Stringing Charts"];

type ArtworkDownloads = ReturnType<typeof useNativeArtworkDownloads>;

function ChartPreview({ section, allSections, downloads }: {
  section: NativeStringingChartData;
  allSections: boolean;
  downloads: ArtworkDownloads;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const label = `Stringing Section ${section.number}` as const;
  return (
    <article className="chart-preview">
      <header className="chart-preview-heading">
        {allSections && <h4>{label}</h4>}
        <NativeArtworkDownload downloads={downloads} artwork={label} capture={patternName =>
          svg.current ? captureChartSvgDownload(svg.current, patternName, section.number) : undefined} />
      </header>
      <div className="chart-scroll" role="region" aria-label={`${label} preview`} tabIndex={0}>
        <NativeStringingChart chart={section} artwork={svg} />
      </div>
    </article>
  );
}

function ChartPreviews({ charts, index, select, allSections, setAllSections, downloads }: {
  charts: readonly NativeStringingChartData[];
  index: number;
  select: (index: number) => void;
  allSections: boolean;
  setAllSections: (all: boolean) => void;
  downloads: ArtworkDownloads;
}) {
  const chart = charts[index];
  const navigation = useRef<HTMLDivElement>(null);
  const atStart = index === 0;
  const atEnd = index === charts.length - 1;

  function scrollToStart() {
    const preview = navigation.current?.parentElement;
    if (preview && preview.getBoundingClientRect().top < 0) preview.scrollIntoView({ block: "start" });
  }

  function navigate(next: number) {
    if (next === index) return;
    select(next);
    scrollToStart();
  }

  return (
    <>
      <div ref={navigation} className="native-tool-row native-section-navigation" role="group" aria-label="Stringing Section navigation">
        <label>
          View
          <select value={allSections ? "all" : "single"} onChange={event => {
            setAllSections(event.currentTarget.value === "all");
            scrollToStart();
          }}>
            <option value="all">All sections</option>
            <option value="single">Single section</option>
          </select>
        </label>
        {!allSections && <>
          <label>
            Stringing Section
            <select value={chart.number} onChange={event => navigate(event.currentTarget.selectedIndex)}>
              {charts.map(({ number, layout }) => {
                const first = layout.rows.at(-1)?.number;
                const last = layout.rows[0]?.number;
                return (
                  <option key={number} value={number}>
                    {number} · {first === last ? `Row ${first}` : `Rows ${first}–${last}`}
                  </option>
                );
              })}
            </select>
          </label>
          <button type="button" className="secondary-button" aria-disabled={atStart}
            onClick={() => { if (!atStart) navigate(index - 1); }}>Previous</button>
          <button type="button" className="secondary-button" aria-disabled={atEnd}
            onClick={() => { if (!atEnd) navigate(index + 1); }}>Next</button>
        </>}
      </div>
      {(allSections ? charts : [chart]).map(section => (
        <ChartPreview key={section.number} section={section} allSections={allSections} downloads={downloads} />
      ))}
    </>
  );
}

const dimensionMessage = "Use a bead width of 8 to 8.54 and height of 10 to 12.86 for a clear fit. Try 8.43364 × 12.74252.";

export default function NativeArtworkView({ session, historyVersion, revisionCurrent, locate, commitEdit }: {
  commitEdit: (edit: (pattern: NativePattern) => NativePattern, group?: symbol) => void;
  session: NativeEditingSession;
  historyVersion: number;
  revisionCurrent: boolean;
  locate: (id: PositionId) => void;
}) {
  const fonts = useChartFonts();
  const { pattern, saved } = session;
  const { name, geometry, swatches, paint, indicatorBeadLetter, showFirstRowMarker, artworkSettings: settings } = pattern;
  const dirty = isNativeSessionDirty(session);
  const capture = useMemo(() => !dirty && saved ? deriveSavedNativeArtwork(saved) : undefined, [dirty, saved]);
  // Styling does not change structural groups, bead quantities, or Visual Preview geometry.
  const artwork = useMemo(() => deriveNativeArtwork({ name, geometry, swatches, paint, indicatorBeadLetter, showFirstRowMarker }),
    [name, geometry, swatches, paint, indicatorBeadLetter, showFirstRowMarker]);
  const [tab, setTab] = useState<ArtworkTab>("Visual Preview");
  const tabButtons = useRef<Partial<Record<ArtworkTab, HTMLButtonElement | null>>>({});
  const settingsForm = useRef<HTMLFormElement>(null);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [allSections, setAllSections] = useState(true);
  const [draft, setDraft] = useState<ArtworkInput>();
  const [resetting, setResetting] = useState(false);
  const [dimensions, setDimensions] = useState<DimensionDrafts>();
  const [layoutDrafts, setLayoutDrafts] = useState<ChartLayoutDrafts>();
  const [draftHistory, setDraftHistory] = useState(historyVersion);

  function discard() {
    setDraft(undefined);
    setResetting(false);
    setDimensions(undefined);
    setLayoutDrafts(undefined);
  }

  if (draftHistory !== historyVersion) {
    setDraftHistory(historyVersion);
    discard();
  }
  const input = useMemo<ArtworkInput>(() => ({
    ...settings, showFirstRowMarker,
    ...draft,
    chartLayout: resetting && draft ? draft.chartLayout : settings.chartLayout,
    visualPreview: resetting && draft ? draft.visualPreview : {
      ...settings.visualPreview,
      showColumnRulers: draft?.visualPreview.showColumnRulers ?? settings.visualPreview.showColumnRulers,
    },
  }), [draft, settings, showFirstRowMarker, resetting]);
  const pendingSettings = input.showFirstRowMarker !== showFirstRowMarker || !sameNativeArtworkSettings(input, settings);
  const prepared = useMemo(() => prepareNativeStringingCharts(artwork, settings.row38Format), [artwork, settings.row38Format]);
  const { chartLayout, sectionSettings } = settings;
  const charts = useMemo(() => layoutNativeStringingCharts(prepared, { chartLayout, sectionSettings }), [prepared, chartLayout, sectionSettings]);
  const lastIndex = charts.ok ? charts.charts.length - 1 : -1;
  const selectedIndex = lastIndex < 0 ? sectionIndex : Math.min(sectionIndex, lastIndex);
  if (sectionIndex !== selectedIndex) setSectionIndex(selectedIndex);
  const preview = useMemo(() => visualPreview(artwork, settings.visualPreview), [artwork, settings.visualPreview]);
  const showRulers = input.visualPreview.showColumnRulers;
  const frameError = useMemo(() => showRulers === settings.visualPreview.showColumnRulers
    ? preview.error
    : visualPreview(artwork, { ...settings.visualPreview, showColumnRulers: showRulers }).error,
  [artwork, preview.error, settings.visualPreview, showRulers]);
  const stagedConstraints = useMemo(() => {
    if (input.showFirstRowMarker === showFirstRowMarker && input.row38Format === settings.row38Format) return prepared.constraints;
    const candidate = input.showFirstRowMarker === showFirstRowMarker ? artwork
      : deriveNativeArtwork({ name, geometry, swatches, paint, indicatorBeadLetter, showFirstRowMarker: input.showFirstRowMarker });
    return prepareNativeStringingCharts(candidate, input.row38Format).constraints;
  }, [artwork, name, geometry, swatches, paint, indicatorBeadLetter, prepared, showFirstRowMarker, settings.row38Format,
    input.showFirstRowMarker, input.row38Format]);
  const inputConstraints = resetting ? stagedConstraints : prepared.constraints;

  function findStylingError(): ArtworkSettingsError | undefined {
    const number = (field: DimensionField) => {
      const raw = dimensions?.[field];
      return raw === undefined ? input.visualPreview[field] : raw === "" ? NaN : Number(raw);
    };
    const width = number("beadWidth");
    const height = number("beadHeight");
    const field = invalidVisualPreviewDimension(width, height);
    if (field) return { tab: "Visual Preview", field, message: dimensionMessage };

    let awaitingConfirmation: ArtworkSettingsError | undefined;
    for (const { key, label } of chartLayoutFields) {
      const raw = layoutDrafts?.[key];
      if (raw === undefined) continue;
      const value = raw === "" ? NaN : Number(raw);
      const layoutError = getChartLayoutError({ ...input.chartLayout, [key]: value }, inputConstraints);
      if (layoutError) return { tab: "Stringing Charts", field: key, message: layoutError.message };
      if (value !== input.chartLayout[key]) awaitingConfirmation ??= {
        tab: "Stringing Charts", field: key, message: `Press Enter in ${label} to apply the pending value, or discard input.`,
      };
    }
    if (width !== input.visualPreview.beadWidth || height !== input.visualPreview.beadHeight) {
      const field = width !== input.visualPreview.beadWidth ? "beadWidth" : "beadHeight";
      return {
        tab: "Visual Preview", field,
        message: `Press Enter in ${field === "beadWidth" ? "Bead width" : "Bead height"} to apply the pending value, or discard input.`,
      };
    }
    return awaitingConfirmation;
  }
  const stylingError = findStylingError();
  const stagedError = useMemo((): ArtworkSettingsError | undefined => {
    if (!pendingSettings) return;
    if (frameError) return { tab: "Visual Preview", field: "showColumnRulers", message: frameError };
    const groupingError = getRowsPerSectionError(input.sectionSettings.rowsPerSection);
    if (groupingError) return { tab: "Stringing Charts", field: "rowsPerSection", message: groupingError };
    const layoutError = getChartLayoutError(input.chartLayout, stagedConstraints);
    if (layoutError) return { tab: "Stringing Charts", field: layoutError.fields[0], message: layoutError.message };
  }, [pendingSettings, input, frameError, stagedConstraints]);
  const pending = resetting || pendingSettings || Boolean(stylingError);
  const error = stylingError ?? stagedError;
  const partial = artwork.status === "partial";
  const totals = Object.entries(artwork.quantities).sort(([a], [b]) => a.localeCompare(b));

  function changeLayout(next: ChartLayoutSettings, group?: symbol) {
    if (resetting) {
      setDraft({ ...input, chartLayout: next });
      return;
    }
    commitEdit(current => ({ ...current, artworkSettings: { ...current.artworkSettings, chartLayout: next } }), group);
  }

  function changeDimension(field: DimensionField, raw: string, value: number) {
    setDimensions(current => ({ ...current, [field]: raw }));
    const visualPreview = { ...input.visualPreview, [field]: value };
    if (invalidVisualPreviewDimension(visualPreview.beadWidth, visualPreview.beadHeight)) return;
    if (resetting) {
      setDraft({ ...input, visualPreview });
      return;
    }
    commitEdit(current => ({
      ...current, artworkSettings: {
        ...current.artworkSettings, visualPreview: { ...current.artworkSettings.visualPreview, [field]: value },
      },
    }));
  }

  function exportStatus() {
    if (pending) return { message: "Apply or discard settings before export." };
    if (artwork.legacyPilot) return { message: "Upgrade as a copy to include the terminal bead." };
    if (partial) return { message: "Finish coloring to export." };
    if (!charts.ok || !preview.svg) return { message: "Resolve preview errors to export." };
    if (fonts !== "ready") return { message: "Chart fonts required for export." };
    if (dirty) return { message: "Save to export" };
    if (!revisionCurrent || !capture || capture.name !== name) return { message: "Check the Pattern library and reopen the saved Pattern." };
    return { message: "Ready to export", revision: capture.revision };
  }
  const status = exportStatus();
  // Readiness guarantees the preview data comes from the saved Pattern and applied settings.
  const downloads = useNativeArtworkDownloads(saved, status.revision !== undefined);
  const appliedVisualError: ArtworkSettingsError | undefined = preview.error
    ? { tab: "Visual Preview", field: "showColumnRulers", message: preview.error } : undefined;
  const appliedChartError = charts.ok ? undefined : chartSettingsError(charts);
  const appliedError = tab === "Visual Preview" ? appliedVisualError ?? appliedChartError : appliedChartError ?? appliedVisualError;

  function focusError(error: ArtworkSettingsError) {
    flushSync(() => setTab(error.tab));
    const field = settingsForm.current?.elements.namedItem(error.field);
    if (!(field instanceof HTMLInputElement)) return;
    const advanced = field.closest("details");
    if (advanced) advanced.open = true;
    field.focus();
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    let selected: ArtworkTab;
    switch (event.key) {
      case "Home": selected = tabs[0]; break;
      case "End": selected = tabs[tabs.length - 1]; break;
      case "ArrowLeft":
      case "ArrowRight": {
        const offset = event.key === "ArrowLeft" ? -1 : 1;
        selected = tabs[(tabs.indexOf(tab) + offset + tabs.length) % tabs.length];
        break;
      }
      default: return;
    }
    event.preventDefault();
    setTab(selected);
    tabButtons.current[selected]?.focus();
  }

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
      <div className="native-tools native-artwork-tabs">
        <div className="native-tool-row">
          <div className="native-tool-row" role="tablist" aria-label="Artwork previews">
            {tabs.map((id, index) => (
              <button key={id} type="button" role="tab" className="secondary-button" id={`native-artwork-tab-${index}`}
                ref={button => { tabButtons.current[id] = button; }}
                aria-selected={tab === id} aria-controls={`native-artwork-panel-${index}`}
                tabIndex={tab === id ? 0 : -1} onKeyDown={navigateTabs} onClick={() => setTab(id)}>
                {id}
              </button>
            ))}
          </div>
          {tab === "Stringing Charts" &&
            <NativeArtworkDownload downloads={downloads} artwork="Stringing Chart ZIP" capture={patternName =>
              charts.ok && charts.charts.length ? captureNativeChartArchive(charts.charts, patternName) : undefined} />}
        </div>
      </div>
      {tabs.map((id, index) => (
        <div key={id} role="tabpanel" aria-labelledby={`native-artwork-tab-${index}`} id={`native-artwork-panel-${index}`} hidden={tab !== id}>
          {tab === id && <div className={id === "Stringing Charts" ? "native-artwork-panel native-artwork-charts" : "native-artwork-panel"}>
            <NativeArtworkControls tab={tab} input={input} formRef={settingsForm}
              change={setDraft} dimensions={dimensions} changeDimension={changeDimension}
              layout={{
                constraints: inputConstraints, drafts: layoutDrafts, setDrafts: setLayoutDrafts,
                onChange: changeLayout, staged: resetting,
              }}
              pending={pending} error={error ?? (!pending ? appliedError : undefined)}
              locateError={focusError} discard={discard}
              reset={() => {
                discard();
                const defaults = { ...createDefaultNativeArtworkSettings(), showFirstRowMarker: defaultFirstRowMarkerVisibility };
                if (defaults.showFirstRowMarker !== showFirstRowMarker || !sameNativeArtworkSettings(defaults, settings)) {
                  setResetting(true);
                  setDraft(defaults);
                }
              }}
              apply={() => {
                const { showFirstRowMarker, ...artworkSettings } = input;
                commitEdit(current => ({ ...current, artworkSettings, showFirstRowMarker }));
                discard();
              }} />
            <div className="native-artwork-preview native-tools">
              {id === "Visual Preview"
                ? preview.svg
                  ? <>
                    <NativeArtworkDownload downloads={downloads} artwork="Visual Preview" capture={patternName => {
                      const svg = preview.svg;
                      return {
                        filename: `${getPatternFileSlug(patternName)}-visual-preview.svg`,
                        createBlob: () => createSvgBlob(svg, "This Visual Preview SVG is too large to upload to Canva."),
                      };
                    }} />
                    <VisualPreview svg={preview.svg} />
                  </>
                  : <p>Visual Preview unavailable with the applied settings.</p>
                : <>
                  {fonts === "loading" && <p role="status">Loading chart fonts…</p>}
                  {fonts === "failed" && <p role="alert" className="import-error">Could not load the chart fonts. Reload the page to try again.</p>}
                  {!charts.ok && <p>Charts unavailable with the applied layout.</p>}
                  {fonts === "ready" && charts.ok && lastIndex >= 0 &&
                    <ChartPreviews charts={charts.charts} index={selectedIndex} select={setSectionIndex}
                      allSections={allSections} setAllSections={setAllSections} downloads={downloads} />}
                </>}
            </div>
          </div>}
        </div>
      ))}
    </div>
  );
}

// Only insert the renderer's local outlines and validated bead data. Keep this
// large SVG mounted unchanged while the designer types temporary settings.
const VisualPreview = memo(function VisualPreview({ svg }: { svg: string }) {
  return <div className="native-visual" role="region" aria-label="Visual Preview artwork" tabIndex={0}
    dangerouslySetInnerHTML={{ __html: svg }} />;
});
