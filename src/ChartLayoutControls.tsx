import { useMemo, useState } from "react";
import { getChartLayoutError, getPermittedLayoutRange, type PatternLabelConstraints } from "./lib/chart-layout";
import { chartLayoutFields, type ChartLayoutSettings } from "./lib/chart-layout-settings";

type LayoutField = keyof ChartLayoutSettings;

type NumericEdit = {
  field: LayoutField;
  text: string;
  error?: string;
};

export default function ChartLayoutControls({
  settings,
  constraints,
  isSuggestion,
  onChange,
  onReset,
  onApplySuggestion,
}: {
  settings: ChartLayoutSettings;
  constraints: PatternLabelConstraints;
  isSuggestion: boolean;
  onChange: (settings: ChartLayoutSettings) => void;
  onReset: () => void;
  onApplySuggestion: () => void;
}) {
  const [edit, setEdit] = useState<NumericEdit>();
  const controls = useMemo(() => chartLayoutFields.map(({ key, label }) => ({
    key,
    label,
    ...getPermittedLayoutRange(settings, key, constraints),
  })), [settings, constraints]);

  function updatePreview(next: ChartLayoutSettings) {
    setEdit(undefined);
    onChange(next);
  }

  function completeEdit(field: LayoutField, value: number) {
    if (edit?.field !== field) return;

    const next = { ...settings, [field]: value };
    const error = getChartLayoutError(next, constraints);
    if (error) {
      setEdit({ ...edit, error: error.message });
      return;
    }
    updatePreview(next);
  }

  return (
    <fieldset className="chart-layout-settings">
      <legend>Chart Layout Settings</legend>
      {isSuggestion && (
        <p className="pending-source" role="status">
          These charts use a temporary layout. Apply it to replace your preferred Chart Layout Settings.
        </p>
      )}
      <p>Sliders update the previews immediately. Typed values update the preview on Enter or when you leave the field.</p>
      <div className="chart-layout-fields">
        {controls.map(({ key, label, min, max }) => {
          const fieldEdit = edit?.field === key ? edit : undefined;
          const inputId = `chart-${key}`;
          const labelId = `${inputId}-label`;
          const rangeId = `${inputId}-range`;
          return (
            <div className="chart-layout-field" key={key}>
              <label id={labelId} htmlFor={inputId}>{label}</label>
              <div className="chart-layout-inputs">
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={1}
                  value={settings[key]}
                  aria-labelledby={labelId}
                  aria-describedby={rangeId}
                  onChange={(event) => updatePreview({ ...settings, [key]: event.currentTarget.valueAsNumber })}
                />
                <input
                  id={inputId}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  max={max}
                  step={1}
                  value={fieldEdit?.text ?? settings[key]}
                  aria-invalid={fieldEdit?.error ? true : undefined}
                  aria-describedby={fieldEdit?.error ? `${rangeId} chart-layout-error` : rangeId}
                  onChange={(event) => setEdit({ field: key, text: event.currentTarget.value })}
                  onBlur={(event) => completeEdit(key, event.currentTarget.valueAsNumber)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      completeEdit(key, event.currentTarget.valueAsNumber);
                    }
                  }}
                />
              </div>
              <small id={rangeId}>Allowed range {min} to {max}</small>
            </div>
          );
        })}
      </div>
      {edit?.error && (
        <p id="chart-layout-error" className="import-error" role="alert">
          {edit.error} The preview still uses the {isSuggestion ? "temporary layout" : "last valid applied settings"}.
        </p>
      )}
      <div className="chart-layout-actions">
        {isSuggestion && (
          <button type="button" onClick={() => {
            setEdit(undefined);
            onApplySuggestion();
          }}>Apply suggested layout</button>
        )}
        <button type="button" onClick={() => {
          setEdit(undefined);
          onReset();
        }}>Reset layout</button>
      </div>
    </fieldset>
  );
}
