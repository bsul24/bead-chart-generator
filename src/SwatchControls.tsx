import { getSwatch, previewPlaceholderFill } from "./lib/swatches";
import type { Pattern } from "./types/pattern";

export default function SwatchControls({ letters, colors, onChange }: {
  letters: string[];
  colors: Pattern["colors"];
  onChange: (letter: string, input: string) => void;
}) {
  return (
    <fieldset className="swatch-controls">
      <legend>Swatches</legend>
      <p id="swatch-help">Paste or type a hex code for each Bead Letter. Blank or invalid entries use a placeholder in the previews.</p>
      <div className="swatch-list">
        {letters.map((letter) => {
          const input = colors[letter] ?? "";
          const { status, fill } = getSwatch(input);
          const statusId = `swatch-status-${letter}`;
          return (
            <div key={letter} className="swatch-field">
              <label htmlFor={`swatch-hex-${letter}`}>Bead Letter {letter}</label>
              <div className="swatch-entry">
                <span
                  className="swatch-sample"
                  aria-hidden="true"
                  style={{ backgroundColor: fill ?? previewPlaceholderFill }}
                />
                <input
                  id={`swatch-hex-${letter}`}
                  type="text"
                  aria-label={`Hex for Bead Letter ${letter}`}
                  aria-describedby={status === "assigned" ? "swatch-help" : `swatch-help ${statusId}`}
                  aria-invalid={status === "invalid" || undefined}
                  value={input}
                  placeholder="#RRGGBB"
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(event) => onChange(letter, event.currentTarget.value)}
                />
              </div>
              <small id={statusId} className={status === "invalid" ? "swatch-error" : undefined}>
                {status === "invalid" ? "Use #RGB or #RRGGBB." : status === "unassigned" ? "Unassigned" : null}
              </small>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
