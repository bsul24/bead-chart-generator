import { useState, type FormEvent, type RefObject } from "react";
import { normalizeHexColor } from "./lib/hex-color";

export default function OutlineControls({ description, color, dock, inputRef, onChange, onCancel }: {
  description: string;
  color?: string;
  dock: "top" | "bottom";
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (color?: string) => void;
  onCancel: () => void;
}) {
  const [input, setInput] = useState(color ?? "");
  const [invalid, setInvalid] = useState(false);

  function applyOutline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextColor = normalizeHexColor(input);
    setInvalid(!nextColor);
    if (nextColor) onChange(nextColor);
  }

  return (
    <form className="outline-controls" data-dock={dock} aria-label="Edit Bead Group Outline" onSubmit={applyOutline}>
      <p id="selected-group" role="status">{description}</p>
      <label htmlFor="outline-color">Outline color</label>
      <input
        id="outline-color"
        ref={inputRef}
        type="text"
        value={input}
        placeholder="#RRGGBB"
        spellCheck={false}
        autoComplete="off"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "selected-group outline-error" : "selected-group"}
        onChange={(event) => {
          setInput(event.currentTarget.value);
          setInvalid(false);
        }}
      />
      {invalid && <p id="outline-error" className="import-error" role="alert">Enter a color in #RGB or #RRGGBB format.</p>}
      <p role="status">{color ? `Applied Outline ${color}` : "No Outline applied."}</p>
      <div className="import-actions">
        <button type="submit">Apply Outline</button>
        {color && <button type="button" className="secondary-button" onClick={() => onChange(undefined)}>Remove Outline</button>}
        <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
