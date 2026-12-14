import type { Dispatch, Ref, SetStateAction } from "react";
import { ChartLayoutFields, type ChartLayoutDrafts } from "./ChartLayoutControls";
import type { PatternLabelConstraints } from "./lib/chart-layout";
import type { ChartLayoutSettings } from "./lib/chart-layout-settings";
import type { NativeArtworkSettings } from "./lib/native-artwork-settings";

export type ArtworkTab = "Visual Preview" | "Stringing Charts";
export type DimensionField = "beadWidth" | "beadHeight";
export type DimensionDrafts = Partial<Record<DimensionField, string>>;
export type ArtworkInput = NativeArtworkSettings & { showFirstRowMarker: boolean };
export type ArtworkSettingsError = {
  tab: ArtworkTab;
  field: "beadWidth" | "beadHeight" | "showColumnRulers" | "rowsPerSection" | keyof ChartLayoutSettings;
  message: string;
};

export default function NativeArtworkControls({
  tab, input, change, error, pending, apply, discard, reset, locateError, formRef,
  dimensions, changeDimension, layout,
}: {
  tab: ArtworkTab;
  input: ArtworkInput;
  change: (input: ArtworkInput) => void;
  error?: ArtworkSettingsError;
  pending: boolean;
  apply: () => void;
  discard: () => void;
  reset: () => void;
  dimensions?: DimensionDrafts;
  changeDimension: (field: DimensionField, raw: string, value: number) => void;
  layout: {
    constraints: PatternLabelConstraints;
    drafts?: ChartLayoutDrafts;
    setDrafts: Dispatch<SetStateAction<ChartLayoutDrafts | undefined>>;
    onChange: (settings: ChartLayoutSettings, group?: symbol) => void;
    staged: boolean;
  };
  locateError: (error: ArtworkSettingsError) => void;
  formRef: Ref<HTMLFormElement>;
}) {
  const { visualPreview, sectionSettings, chartLayout } = input;
  function fieldProps(field: string) {
    const invalid = error?.tab === tab && error.field === field;
    return {
      id: `native-artwork-field-${field}`,
      name: field,
      "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? "native-artwork-error" : undefined,
    };
  }

  return (
    <form ref={formRef} className="native-tools native-settings" noValidate onSubmit={event => {
      event.preventDefault();
      if (pending && !error) apply();
    }}>
      <h3>{tab} settings</h3>
      <div className="native-settings-fields">
        {tab === "Visual Preview" ? (
          <>
            <label className="native-setting-toggle">
              <input type="checkbox" checked={visualPreview.showColumnRulers} {...fieldProps("showColumnRulers")}
                onChange={event => change({ ...input, visualPreview: { ...visualPreview, showColumnRulers: event.currentTarget.checked } })} />
              Show column rulers
            </label>
            <details className="customization-group">
              <summary>Advanced settings</summary>
              <div className="native-dimensions">
                {(["beadWidth", "beadHeight"] as const).map(key => (
                  <label className="section-size" key={key}>
                    {key === "beadWidth" ? "Bead width" : "Bead height"}
                    <input type="number" step="any" {...fieldProps(key)}
                      value={dimensions?.[key] ?? visualPreview[key]}
                      onChange={event => {
                        const { value, valueAsNumber } = event.currentTarget;
                        changeDimension(key, value, valueAsNumber);
                      }}
                      onBlur={event => {
                        if (event.currentTarget.valueAsNumber === visualPreview[key]) {
                          changeDimension(key, String(visualPreview[key]), visualPreview[key]);
                        }
                      }}
                      onKeyDown={event => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          const { value, valueAsNumber } = event.currentTarget;
                          changeDimension(key, value, valueAsNumber);
                        }
                      }} />
                  </label>
                ))}
              </div>
            </details>
          </>
        ) : (
          <>
            <label className="section-size">
              Crochet Rows per Stringing Section
              <input type="number" min="1" {...fieldProps("rowsPerSection")}
                value={Number.isFinite(sectionSettings.rowsPerSection) ? sectionSettings.rowsPerSection : ""}
                onChange={event => change({ ...input, sectionSettings: { ...sectionSettings, rowsPerSection: event.currentTarget.valueAsNumber } })} />
            </label>
            <label className="native-setting-toggle">
              <input type="checkbox" checked={sectionSettings.mergeFinalPartialSection}
                onChange={event => change({ ...input, sectionSettings: { ...sectionSettings, mergeFinalPartialSection: event.currentTarget.checked } })} />
              Merge final partial section
            </label>
            <label className="native-tool-row">
              Row 38 format
              <select value={input.row38Format} onChange={event => change({
                ...input, row38Format: event.currentTarget.value === "combined" ? "combined" : "broken-out",
              })}>
                <option value="combined">Combined</option>
                <option value="broken-out">Broken out</option>
              </select>
            </label>
            <label className="native-setting-toggle">
              <input type="checkbox" checked={input.showFirstRowMarker}
                onChange={event => change({ ...input, showFirstRowMarker: event.currentTarget.checked })} />
              Show First-Row Marker
            </label>
            <details className="customization-group">
              <summary>Advanced settings</summary>
              <div role="group" aria-labelledby="native-chart-layout-label">
                <h4 id="native-chart-layout-label">Chart Layout Settings</h4>
                <ChartLayoutFields settings={chartLayout} idPrefix="native-artwork-layout" announceErrors={false} {...layout} />
              </div>
            </details>
          </>
        )}
      </div>
      <div className="native-settings-actions">
        {error && <>
          <p id="native-artwork-error" className="import-error" role="alert">{error.message}</p>
          <button type="button" className="secondary-button" onClick={() => locateError(error)}>
            {error.tab === tab ? "Go to setting" : `Go to ${error.tab} settings`}
          </button>
        </>}
        {pending && <p>{layout.staged
          ? "Apply settings to commit the reset."
          : "Apply structural changes or discard pending input. Save Pattern uses applied settings."}</p>}
        <div className="native-tool-row">
          <button type="submit" disabled={!pending || Boolean(error)}>Apply settings</button>
          <button type="button" className="secondary-button" disabled={!pending} onClick={discard}>Discard input</button>
          <button type="button" className="secondary-button" onClick={reset}>Reset to defaults</button>
        </div>
      </div>
    </form>
  );
}
