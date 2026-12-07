import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import ChartLayoutControls from "./ChartLayoutControls";
import { describeBeadGroup, formatBeadGroupLabel } from "./lib/bead-group-label";
import { reconcileOutlines, type BeadGroupOutlines } from "./lib/bead-group-outlines";
import { loadChartFonts } from "./lib/chart-fonts";
import { getPatternLabelConstraints } from "./lib/chart-layout";
import { resolveChartLayout, type ChartLayoutChoice } from "./lib/chart-layout-recovery";
import { defaultChartLayoutSettings, type ChartLayoutSettings } from "./lib/chart-layout-settings";
import { ChartArchiveError, downloadChartSvg, downloadChartSvgArchive } from "./lib/chart-downloads";
import { ChartSvgError } from "./lib/chart-svg";
import { importPattern, type PatternImportState } from "./lib/pattern-import";
import { findShoppingListDiscrepancies } from "./lib/shopping-list";
import { defaultSectionSettings, deriveStringingSections, getRowsPerSectionError } from "./lib/stringing-sections";
import { getBeadLetters, getSwatch } from "./lib/swatches";
import OutlineControls from "./OutlineControls";
import StringingChart from "./StringingChart";
import SwatchControls from "./SwatchControls";
import "./App.css";

type ImportWorkspace = PatternImportState & {
  source: string;
  layout: ChartLayoutChoice;
  outlines: BeadGroupOutlines;
  changedOutlinedRows: number[];
};

const emptyImportWorkspace: ImportWorkspace = {
  source: "",
  layout: { preferred: defaultChartLayoutSettings },
  outlines: {},
  changedOutlinedRows: [],
};

function App() {
  const sourceInput = useRef<HTMLTextAreaElement>(null);
  const newPatternDialog = useRef<HTMLDialogElement>(null);
  const chartSidebar = useRef<HTMLElement>(null);
  const chartPanel = useRef<HTMLElement>(null);
  const outlinePanel = useRef<HTMLDetailsElement>(null);
  const outlineInput = useRef<HTMLInputElement>(null);
  const selectedGroupButton = useRef<HTMLButtonElement>(null);
  const [workspace, setWorkspace] = useState(emptyImportWorkspace);
  const { source, lastImport, error, layout, outlines, changedOutlinedRows } = workspace;
  const [sectionSettings, setSectionSettings] = useState(defaultSectionSettings);
  const [rowsPerSectionInput, setRowsPerSectionInput] = useState(String(defaultSectionSettings.rowsPerSection));
  const [sectionSizeError, setSectionSizeError] = useState<string>();
  const [outlineSession, setOutlineSession] = useState<{ groupId: string; dock: "top" | "bottom" }>();
  const patternSession = useRef(0);
  const pendingDownloads = useRef(new Set<number | "all">());
  const [sectionDownloads, setSectionDownloads] = useState<Partial<Record<number, "working" | { error: string }>>>({});
  const [batchDownload, setBatchDownload] = useState<{ progress: string } | { error: string }>();
  const [chartFonts, setChartFonts] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let active = true;
    void loadChartFonts().then(
      () => { if (active) setChartFonts("ready"); },
      () => { if (active) setChartFonts("failed"); },
    );
    return () => { active = false; };
  }, []);
  const pattern = lastImport?.pattern;
  const patternRows = pattern?.rows;
  const labelConstraints = useMemo(() => getPatternLabelConstraints(patternRows ?? []), [patternRows]);
  const recovery = layout.recovery;
  const previewSettings = recovery?.kind === "conflict" ? undefined : recovery?.settings ?? layout.preferred;
  const beadLetters = pattern ? getBeadLetters(pattern.rows) : [];
  const allSwatchesValid = pattern && beadLetters.every((letter) => getSwatch(pattern.colors[letter]).status === "assigned");
  const svgExportEnabled = Boolean(allSwatchesValid && !recovery && chartFonts === "ready");
  const batchInProgress = Boolean(batchDownload && "progress" in batchDownload);
  const indicatorBeadLetter = lastImport?.indicatorBeadLetter;
  const selectedGroupId = outlineSession?.groupId;
  const selectedRow = selectedGroupId && patternRows?.find((row) =>
    row.groups.some(({ id }) => id === selectedGroupId));
  const selectedPosition = selectedRow ? selectedRow.groups.findIndex(({ id }) => id === selectedGroupId) + 1 : 0;
  const selectedGroup = selectedRow ? selectedRow.groups[selectedPosition - 1] : undefined;
  const shoppingListDiscrepancies = pattern ? findShoppingListDiscrepancies(pattern) : [];
  const grouping = pattern && deriveStringingSections(pattern.rows, sectionSettings);
  const hasPendingSource = lastImport && source !== lastImport.source;

  async function downloadSection(artwork: SVGSVGElement, number: number) {
    if (!pattern || !svgExportEnabled || pendingDownloads.current.has(number)) return;
    const session = patternSession.current;
    pendingDownloads.current.add(number);
    setSectionDownloads((current) => ({ ...current, [number]: "working" }));

    let error: string | undefined;
    try {
      await downloadChartSvg(artwork, pattern.name, number);
    } catch (cause) {
      if (session === patternSession.current) {
        error = cause instanceof ChartSvgError ? cause.message : "Try downloading again.";
      }
    } finally {
      pendingDownloads.current.delete(number);
      setSectionDownloads((current) => {
        const next = { ...current };
        if (error) next[number] = { error };
        else delete next[number];
        return next;
      });
    }
  }

  async function downloadAllCharts() {
    if (!pattern || !grouping?.ok || !svgExportEnabled || pendingDownloads.current.has("all")) return;
    const session = patternSession.current;
    pendingDownloads.current.add("all");
    setBatchDownload({ progress: "Preparing chart artwork…" });
    try {
      const charts = chartPanel.current?.querySelectorAll<SVGSVGElement>("svg[data-section-number]");
      if (charts?.length !== grouping.sections.length) {
        throw new ChartArchiveError("The Chart Previews are still loading. Try downloading all SVGs again.");
      }
      await downloadChartSvgArchive(
        Array.from(charts, (svg, index) => ({ svg, number: grouping.sections[index].number })),
        pattern.name,
        (current, total) => setBatchDownload({ progress: `Generating SVG ${current} of ${total}…` }),
      );
      setBatchDownload(undefined);
    } catch (error) {
      const message = error instanceof ChartArchiveError
        ? error.message
        : "Could not build the ZIP archive. Try downloading all SVGs again.";
      setBatchDownload(session === patternSession.current ? { error: message } : undefined);
    } finally {
      pendingDownloads.current.delete("all");
    }
  }

  function finishOutlineEditing(restoreFocus: boolean) {
    setOutlineSession(undefined);
    if (restoreFocus) {
      selectedGroupButton.current?.focus({ preventScroll: true });
    }
  }

  function editBeadGroup(groupId: string, button: HTMLButtonElement, fromKeyboard: boolean) {
    if (groupId === selectedGroupId) {
      button.focus({ preventScroll: true });
      finishOutlineEditing(false);
      return;
    }

    if (outlinePanel.current) outlinePanel.current.open = true;
    const { top, height } = button.getBoundingClientRect();
    // In the stacked workspace, dock the editor away from the group just activated.
    const dock = top + height / 2 < window.innerHeight / 2 ? "bottom" : "top";
    const session = { groupId, dock } as const;
    if (fromKeyboard) {
      flushSync(() => setOutlineSession(session));
    } else {
      button.focus({ preventScroll: true });
      setOutlineSession(session);
    }
    chartSidebar.current?.scrollTo({ top: 0 });
    if (fromKeyboard) {
      outlineInput.current?.focus({ preventScroll: true });
      outlineInput.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function cancelOutlineOnEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || !outlineSession || event.nativeEvent.isComposing || event.defaultPrevented) return;
    event.preventDefault();
    finishOutlineEditing(outlinePanel.current?.contains(document.activeElement) ?? false);
  }

  function changeOutline(groupId: string, color?: string) {
    setWorkspace((current) => {
      const outlines = { ...current.outlines };
      if (color) outlines[groupId] = color;
      else delete outlines[groupId];
      return { ...current, outlines };
    });
    finishOutlineEditing(true);
  }

  function startNewPattern() {
    patternSession.current += 1;
    setBatchDownload((current) => current && "progress" in current ? current : undefined);
    setSectionDownloads((current) => Object.fromEntries(
      Object.entries(current).filter(([, status]) => status === "working"),
    ));
    setWorkspace(({ layout }) => ({ ...emptyImportWorkspace, layout: { preferred: layout.preferred } }));
    setOutlineSession(undefined);
    setRowsPerSectionInput(String(sectionSettings.rowsPerSection));
    setSectionSizeError(undefined);
    newPatternDialog.current?.close();
    sourceInput.current?.focus();
  }

  function submitPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextImport = importPattern(source, lastImport);
    if (nextImport.error || !nextImport.lastImport) {
      setWorkspace({ ...workspace, error: nextImport.error });
      return;
    }

    const nextRows = nextImport.lastImport.pattern.rows;
    const reconciled = reconcileOutlines(outlines, patternRows ?? [], nextRows);
    setWorkspace({
      source,
      lastImport: nextImport.lastImport,
      ...reconciled,
      layout: resolveChartLayout(layout.preferred, getPatternLabelConstraints(nextRows)),
    });
    setOutlineSession(undefined);
  }

  function changeLayout(settings: ChartLayoutSettings) {
    setWorkspace((current) => ({
      ...current,
      layout: current.layout.recovery
        ? { preferred: current.layout.preferred, recovery: { kind: "suggestion", settings } }
        : { preferred: settings },
    }));
  }

  function resetLayout() {
    setWorkspace((current) => ({
      ...current,
      layout: resolveChartLayout(current.layout.preferred, labelConstraints, defaultChartLayoutSettings),
    }));
  }

  function applySuggestedLayout() {
    setWorkspace((current) => {
      const { recovery } = current.layout;
      return recovery?.kind === "suggestion" ? { ...current, layout: { preferred: recovery.settings } } : current;
    });
  }

  function changeRowsPerSection(value: string) {
    setRowsPerSectionInput(value);
    const digits = value.trim().match(/^\d+$/)?.[0];
    const rowsPerSection = Number(digits);
    const error = getRowsPerSectionError(rowsPerSection);
    setSectionSizeError(error);
    if (!error) {
      setSectionSettings((settings) => ({ ...settings, rowsPerSection }));
    }
  }

  function changeSwatch(letter: string, input: string) {
    setWorkspace((current) => {
      const lastImport = current.lastImport;
      if (!lastImport) return current;
      const { pattern } = lastImport;
      return {
        ...current,
        lastImport: {
          ...lastImport,
          pattern: { ...pattern, colors: { ...pattern.colors, [letter]: input } },
        },
      };
    });
  }

  function changeIndicatorBeadLetter(value: string) {
    setWorkspace((current) => {
      if (!current.lastImport) return current;
      return {
        ...current,
        lastImport: { ...current.lastImport, indicatorBeadLetter: value || undefined },
      };
    });
  }

  return (
    <main className="import-workspace">
      <h1>Bead Chart Generator</h1>
      <div className="import-layout">
        <section className="import-panel" aria-labelledby="import-heading">
          <h2 id="import-heading">{lastImport ? "Correct the current Pattern" : "Import a Pattern"}</h2>
          <form onSubmit={submitPattern}>
            <label htmlFor="pattern-source">Bead-n-String webpage text</label>
            <p id="paste-help">Copy and paste the full page, including Design Info and Instructions. Open Edit Colors before copying to import Original Swatches.</p>
            {lastImport && <p>Re-import to update this Pattern and keep eligible customizations. To switch Patterns, choose New Pattern.</p>}
            <textarea
              id="pattern-source"
              ref={sourceInput}
              aria-describedby={error ? "paste-help import-error" : "paste-help"}
              aria-invalid={error ? true : undefined}
              value={source}
              onChange={(event) => {
                const source = event.currentTarget.value;
                setWorkspace((current) => ({ ...current, source, error: undefined }));
              }}
              spellCheck={false}
              rows={12}
            />
            {error && <p className="import-error" id="import-error" role="alert">{error}</p>}
            <div className="import-actions">
              <button type="submit">{lastImport ? "Re-import Pattern" : "Import Pattern"}</button>
              <button type="button" className="secondary-button" onClick={() => newPatternDialog.current?.showModal()}>New Pattern</button>
            </div>
          </form>
          <dialog
            className="import-panel new-pattern-dialog"
            ref={newPatternDialog}
            aria-labelledby="new-pattern-heading"
            aria-describedby="new-pattern-description"
          >
            <h2 id="new-pattern-heading">Start a New Pattern?</h2>
            <p id="new-pattern-description">This discards the current Pattern, paste, Swatch edits, and Outlines. Your layout and grouping preferences will carry forward.</p>
            <div className="import-actions">
              <button type="button" className="secondary-button" onClick={() => newPatternDialog.current?.close()}>Cancel</button>
              <button type="button" onClick={startNewPattern}>Discard and start New Pattern</button>
            </div>
          </dialog>
        </section>

        <section className="import-panel" aria-labelledby="review-heading">
          <h2 id="review-heading">Pattern review</h2>
          <p className={hasPendingSource ? "pending-source" : undefined} role="status">
            {hasPendingSource
              ? "Showing the last successfully imported Pattern. Import the current text to update this review."
              : pattern
                ? `${pattern.rows.length} Crochet ${pattern.rows.length === 1 ? "Row" : "Rows"} imported.`
                : "Import a Pattern to review its Crochet Rows."}
          </p>
          {pattern && <h3 className="pattern-name">{pattern.name}</h3>}
          <div role="status">
            {lastImport?.swatchWarning && <p className="swatch-warning">{lastImport.swatchWarning}</p>}
          </div>
          <div role="status">
            {changedOutlinedRows.length > 0 && (
              <p className="outline-warning">
                Outlines were cleared from changed Crochet {changedOutlinedRows.length === 1 ? "Row" : "Rows"} {changedOutlinedRows.join(", ")}.
              </p>
            )}
          </div>
          <div role="status">
            {shoppingListDiscrepancies.length > 0 && (
              <div className="shopping-list-warning">
                <table>
                  <caption>Shopping list discrepancies</caption>
                  <thead>
                    <tr>
                      <th scope="col">Bead Letter</th>
                      <th scope="col">Shopping list total</th>
                      <th scope="col">Instruction total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shoppingListDiscrepancies.map(({ letter, shoppingListTotal, instructionTotal }) => (
                      <tr key={letter}>
                        <th scope="row">{letter}</th>
                        <td>{shoppingListTotal.toLocaleString()}</td>
                        <td>{instructionTotal.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>Chart previews use the imported instructions.</p>
              </div>
            )}
          </div>
          {pattern && (
            <details>
              <summary>Imported Crochet Rows</summary>
              <ol className="crochet-rows" aria-label="Crochet Rows" role="list">
                {pattern.rows.map((row) => (
                  <li key={row.number} className="crochet-row">
                    <span className="row-label">Row {row.number}</span>
                    <ul className="bead-groups" aria-label={`Bead Groups for Row ${row.number}`} role="list">
                      {row.groups.map((group) => (
                        <li key={group.id}>{group.count}{group.color}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </section>
      </div>
      {lastImport && pattern && grouping?.ok && (
        <div className="chart-workspace">
          <aside className="import-panel chart-sidebar" ref={chartSidebar} aria-labelledby="customization-heading" tabIndex={0}>
            <h2 id="customization-heading">Chart customization</h2>
            <details
              className="customization-group outline-panel"
              ref={outlinePanel}
              onKeyDown={cancelOutlineOnEscape}
              open
            >
              <summary>Bead Group Outline</summary>
              <div className="customization-fields">
                <p className="outline-prompt">Select a Bead Group in a Chart Preview to edit its Outline.</p>
                {outlineSession && selectedRow && selectedGroup && (
                  <OutlineControls
                    key={selectedGroup.id}
                    description={describeBeadGroup(selectedRow.number, selectedPosition, formatBeadGroupLabel(selectedGroup, indicatorBeadLetter))}
                    color={outlines[selectedGroup.id]}
                    dock={outlineSession.dock}
                    inputRef={outlineInput}
                    onChange={(color) => changeOutline(selectedGroup.id, color)}
                    onCancel={() => finishOutlineEditing(true)}
                  />
                )}
              </div>
            </details>
            <details className="customization-group" open>
              <summary>Section grouping</summary>
              <div className="customization-fields">
                <div className="section-size">
                  <label htmlFor="rows-per-section">Crochet Rows per Stringing Section</label>
                  <input
                    id="rows-per-section"
                    type="text"
                    inputMode="numeric"
                    value={rowsPerSectionInput}
                    aria-invalid={sectionSizeError ? true : undefined}
                    aria-describedby={sectionSizeError ? "section-size-error" : undefined}
                    onChange={(event) => changeRowsPerSection(event.currentTarget.value)}
                  />
                </div>
                <label className="merge-section">
                  <input
                    type="checkbox"
                    checked={sectionSettings.mergeFinalPartialSection}
                    onChange={(event) => {
                      const mergeFinalPartialSection = event.currentTarget.checked;
                      setSectionSettings((settings) => ({ ...settings, mergeFinalPartialSection }));
                    }}
                  />
                  Merge final partial section
                </label>
                {sectionSizeError && (
                  <p className="import-error" id="section-size-error" role="alert">
                    {sectionSizeError} Using the last valid setting of {sectionSettings.rowsPerSection}.
                  </p>
                )}
              </div>
            </details>
            <details className="customization-group">
              <summary>Indicator Beads</summary>
              <div className="customization-fields indicator-bead-setting">
                <label htmlFor="indicator-bead-letter">Indicator Bead Letter</label>
                <select
                  id="indicator-bead-letter"
                  value={indicatorBeadLetter ?? ""}
                  onChange={(event) => changeIndicatorBeadLetter(event.currentTarget.value)}
                >
                  <option value="">None</option>
                  {beadLetters.map((letter) => <option key={letter}>{letter}</option>)}
                </select>
              </div>
            </details>
            <details className="customization-group">
              <summary>Chart Layout</summary>
              <div className="customization-fields">
                {previewSettings && (
                  <ChartLayoutControls
                    key={lastImport.source}
                    settings={previewSettings}
                    constraints={labelConstraints}
                    isSuggestion={recovery?.kind === "suggestion"}
                    onChange={changeLayout}
                    onReset={resetLayout}
                    onApplySuggestion={applySuggestedLayout}
                  />
                )}
                {recovery?.kind === "conflict" && (
                  <button type="button" onClick={resetLayout}>Reset layout</button>
                )}
              </div>
            </details>
            <details className="customization-group">
              <summary>Swatches</summary>
              <div className="customization-fields">
                <SwatchControls letters={beadLetters} colors={pattern.colors} onChange={changeSwatch} />
              </div>
            </details>
          </aside>
          <section className="import-panel chart-panel" ref={chartPanel} aria-labelledby="preview-heading" onKeyDown={cancelOutlineOnEscape}>
            <header className="chart-preview-heading">
              <h2 id="preview-heading">Chart Previews</h2>
              <button type="button" onClick={downloadAllCharts} disabled={!svgExportEnabled || batchInProgress}>
                Download All SVGs
              </button>
            </header>
            <p className="batch-progress" role="status">{batchDownload && "progress" in batchDownload && batchDownload.progress}</p>
            {batchDownload && "error" in batchDownload && <p className="import-error" role="alert">{batchDownload.error}</p>}
            <div role="status">
              {hasPendingSource && (
                <p className="pending-source">These charts show the last successfully imported Pattern.</p>
              )}
              {!allSwatchesValid && (
                <p className="pending-source">Assign a valid Swatch to every Bead Letter to download SVGs.</p>
              )}
              {recovery?.kind === "suggestion" && (
                <p className="pending-source">
                  These charts use a temporary layout. Apply it in Chart Layout to replace your preferred settings and make this layout available for SVG downloads.
                </p>
              )}
            </div>
            {recovery?.kind === "conflict" && (
              <p className="import-error" role="alert">
                {recovery.message} Open Chart Layout and use Reset layout to try the default settings.
              </p>
            )}
            {previewSettings && chartFonts === "loading" && <p role="status">Loading chart fonts…</p>}
            {previewSettings && chartFonts === "failed" && (
              <p className="import-error" role="alert">Could not load the chart fonts. Reload the page to try again.</p>
            )}
            {previewSettings && chartFonts === "ready" && grouping.sections.map((section) => (
              <StringingChart
                key={section.number}
                section={section}
                settings={previewSettings}
                labelGutter={labelConstraints.labelGutter}
                colors={pattern.colors}
                svgExport={{
                  enabled: svgExportEnabled,
                  status: sectionDownloads[section.number],
                  onDownload: downloadSection,
                }}
                indicatorBeadLetter={indicatorBeadLetter}
                outlines={outlines}
                selection={{ groupId: selectedGroupId, buttonRef: selectedGroupButton, onSelect: editBeadGroup }}
              />
            ))}
          </section>
        </div>
      )}
    </main>
  );
}

export default App;
