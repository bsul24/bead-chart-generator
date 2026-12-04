import { useState, type FormEvent } from "react";
import { parsePattern } from "./lib/parser";
import type { Pattern } from "./types/pattern";
import "./App.css";

function App() {
  const [source, setSource] = useState("");
  const [lastImport, setLastImport] = useState<{ source: string; pattern: Pattern }>();
  const [error, setError] = useState<string>();
  const pattern = lastImport?.pattern;
  const hasPendingSource = lastImport && source !== lastImport.source;

  function importPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parsePattern(source);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLastImport({ source, pattern: result.pattern });
    setError(undefined);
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
          {pattern && (
            <>
              <h3 className="pattern-name">{pattern.name}</h3>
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
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default App;
