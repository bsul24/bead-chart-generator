import { useState, type FormEvent } from "react";
import ChartLayoutControls from "./ChartLayoutControls";
import { defaultChartLayoutSettings } from "./lib/chart-layout-settings";
import { parsePattern } from "./lib/parser";
import { findShoppingListDiscrepancies } from "./lib/shopping-list";
import { defaultSectionSettings, deriveStringingSections, getRowsPerSectionError } from "./lib/stringing-sections";
import { getBeadLetters, getSwatch } from "./lib/swatches";
import StringingChart from "./StringingChart";
import SwatchControls from "./SwatchControls";
import type { Pattern } from "./types/pattern";
import "./App.css";

function App() {
  const [source, setSource] = useState("");
  const [lastImport, setLastImport] = useState<{ source: string; pattern: Pattern }>();
  const [error, setError] = useState<string>();
  const [sectionSettings, setSectionSettings] = useState(defaultSectionSettings);
  const [rowsPerSectionInput, setRowsPerSectionInput] = useState(String(defaultSectionSettings.rowsPerSection));
  const [sectionSizeError, setSectionSizeError] = useState<string>();
  const [layoutSettings, setLayoutSettings] = useState(defaultChartLayoutSettings);
  const pattern = lastImport?.pattern;
  const shoppingListDiscrepancies = pattern ? findShoppingListDiscrepancies(pattern) : [];
  const grouping = pattern && deriveStringingSections(pattern.rows, sectionSettings);
  const hasPendingSource = lastImport && source !== lastImport.source;

  function importPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parsePattern(source);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLastImport((current) => {
      const colors: Pattern["colors"] = {};
      for (const letter of getBeadLetters(result.pattern.rows)) {
        const { fill } = getSwatch(current?.pattern.colors[letter]);
        if (fill) colors[letter] = fill;
      }
      return { source, pattern: { ...result.pattern, colors } };
    });
    setError(undefined);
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
    setLastImport((current) => current && {
      ...current,
      pattern: {
        ...current.pattern,
        colors: { ...current.pattern.colors, [letter]: input },
      },
    });
  }

  return (
    <main className="import-workspace">
      <h1>Bead Chart Generator</h1>
      <div className="import-layout">
        <section className="import-panel" aria-labelledby="import-heading">
          <h2 id="import-heading">Import a Pattern</h2>
          <form onSubmit={importPattern}>
            <label htmlFor="pattern-source">Bead-n-String webpage text</label>
            <p id="paste-help">Copy and paste the full page, including Design Info and Instructions.</p>
            <textarea
              id="pattern-source"
              aria-describedby={error ? "paste-help import-error" : "paste-help"}
              aria-invalid={error ? true : undefined}
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setError(undefined);
              }}
              spellCheck={false}
              rows={12}
            />
            {error && <p className="import-error" id="import-error" role="alert">{error}</p>}
            <button type="submit">Import Pattern</button>
          </form>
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
      {pattern && grouping?.ok && (
        <section className="import-panel chart-panel" aria-labelledby="preview-heading">
          <h2 id="preview-heading">Chart Previews</h2>
          {hasPendingSource && (
            <p className="pending-source">These charts show the last successfully imported Pattern.</p>
          )}
          <div className="section-settings">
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
          </div>
          {sectionSizeError && (
            <p className="import-error" id="section-size-error" role="alert">
              {sectionSizeError} Using the last valid setting of {sectionSettings.rowsPerSection}.
            </p>
          )}
          <ChartLayoutControls settings={layoutSettings} onChange={setLayoutSettings} />
          <SwatchControls letters={getBeadLetters(pattern.rows)} colors={pattern.colors} onChange={changeSwatch} />
          {grouping.sections.map((section) => (
            <StringingChart key={section.number} section={section} settings={layoutSettings} colors={pattern.colors} />
          ))}
        </section>
      )}
    </main>
  );
}

export default App;
