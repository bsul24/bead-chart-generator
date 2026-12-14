import { chartLayoutFields, defaultChartLayoutSettings } from "./lib/chart-layout-settings";
import type { NativeArtworkSettings } from "./lib/native-artwork-settings";

export type ArtworkInput = NativeArtworkSettings & { showFirstRowMarker: boolean };

export default function NativeArtworkControls({ input, change, error, pending, apply, discard }: {
  input: ArtworkInput;
  change: (input: ArtworkInput) => void;
  error?: string;
  pending: boolean;
  apply: () => void;
  discard: () => void;
}) {
  const { visualPreview, sectionSettings, chartLayout } = input;
  return (
    <form className="native-tools native-settings" noValidate onSubmit={event => {
      event.preventDefault();
      if (pending && !error) apply();
    }}>
      <div className="native-tool-row native-dimensions">
        {(["beadWidth", "beadHeight"] as const).map(key => (
          <label className="section-size" key={key}>
            {key === "beadWidth" ? "Bead width" : "Bead height"}
            <input type="number" step="any" value={Number.isFinite(visualPreview[key]) ? visualPreview[key] : ""}
              onChange={event => change({ ...input, visualPreview: { ...visualPreview, [key]: event.currentTarget.valueAsNumber } })} />
          </label>
        ))}
        <label>
          <input type="checkbox" checked={visualPreview.showColumnRulers}
            onChange={event => change({ ...input, visualPreview: { ...visualPreview, showColumnRulers: event.currentTarget.checked } })} />
          Show column rulers
        </label>
      </div>
      <div className="native-tool-row">
        <label className="section-size">
          Crochet Rows per Stringing Section
          <input type="number" min="1" value={Number.isFinite(sectionSettings.rowsPerSection) ? sectionSettings.rowsPerSection : ""}
            onChange={event => change({ ...input, sectionSettings: { ...sectionSettings, rowsPerSection: event.currentTarget.valueAsNumber } })} />
        </label>
        <label>
          <input type="checkbox" checked={sectionSettings.mergeFinalPartialSection}
            onChange={event => change({ ...input, sectionSettings: { ...sectionSettings, mergeFinalPartialSection: event.currentTarget.checked } })} />
          Merge final partial section
        </label>
        <label>
          Row 38 format
          <select value={input.row38Format} onChange={event => change({
            ...input, row38Format: event.currentTarget.value === "combined" ? "combined" : "broken-out",
          })}>
            <option value="combined">Combined</option>
            <option value="broken-out">Broken out</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={input.showFirstRowMarker}
            onChange={event => change({ ...input, showFirstRowMarker: event.currentTarget.checked })} />
          Show First-Row Marker
        </label>
      </div>
      <details className="customization-group">
        <summary>Chart Layout Settings</summary>
        <div className="chart-layout-fields">
          {chartLayoutFields.map(({ key, label, min, max }) => {
            const value = chartLayout[key];
            const update = (value: number) => change({ ...input, chartLayout: { ...chartLayout, [key]: value } });
            return (
              <div className="chart-layout-field" key={key}>
                <label htmlFor={`native-${key}`}>{label}</label>
                <div className="chart-layout-inputs">
                  <input type="range" aria-label={label} min={min} max={max} value={Number.isFinite(value) ? value : min}
                    onChange={event => update(event.currentTarget.valueAsNumber)} />
                  <input type="number" id={`native-${key}`} min={min} max={max} value={Number.isFinite(value) ? value : ""}
                    onChange={event => update(event.currentTarget.valueAsNumber)} />
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" className="secondary-button"
          onClick={() => change({ ...input, chartLayout: defaultChartLayoutSettings })}>Reset layout</button>
      </details>
      {error && <p className="import-error" role="alert">{error}</p>}
      <div className="native-tool-row">
        <button type="submit" disabled={!pending || Boolean(error)}>Apply settings</button>
        {pending && <>
          <button type="button" className="secondary-button" onClick={discard}>Discard input</button>
          <p>Previews and Save Pattern use the applied settings. Returning to Designer discards this input.</p>
        </>}
      </div>
    </form>
  );
}
