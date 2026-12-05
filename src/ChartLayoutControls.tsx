import { useMemo, useState } from "react";
import { getChartLayoutError, getPermittedLayoutRange } from "./lib/chart-layout";
import {
  chartLayoutFields,
  defaultChartLayoutSettings,
  type ChartLayoutSettings,
} from "./lib/chart-layout-settings";

type LayoutField = keyof ChartLayoutSettings;

type NumericEdit = {
  field: LayoutField;
  text: string;
  error?: string;
};

export default function ChartLayoutControls({
  settings,
  onChange,
}: {
  settings: ChartLayoutSettings;
  onChange: (settings: ChartLayoutSettings) => void;
}) {
  const [edit, setEdit] = useState<NumericEdit>();
  const controls = useMemo(() => chartLayoutFields.map(({ key, label }) => ({
    key,
    label,
    ...getPermittedLayoutRange(settings, key),
  })), [settings]);

  function apply(next: ChartLayoutSettings) {
    setEdit(undefined);
    onChange(next);
  }

  function completeEdit(field: LayoutField, value: number) {
    if (edit?.field !== field) return;

    const next = { ...settings, [field]: value };
    const error = getChartLayoutError(next);
    if (error) {
      setEdit({ ...edit, error: error.message });
      return;
    }
    apply(next);
  }

  return (
    <fieldset className="chart-layout-settings">
      <legend>Chart Layout Settings</legend>
      <p>Sliders update the previews immediately. Typed values apply on Enter or when you leave the field.</p>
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
                  onChange={(event) => apply({ ...settings, [key]: event.currentTarget.valueAsNumber })}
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
          {edit.error} Previews and any exports still use the last valid applied settings.
        </p>
      )}
      <button type="button" onClick={() => apply(defaultChartLayoutSettings)}>Reset layout</button>
    </fieldset>
  );
}
