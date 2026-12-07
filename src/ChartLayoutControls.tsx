import { useMemo, useState } from "react";
import { getChartLayoutError, getPermittedLayoutRange, type PatternLabelConstraints } from "./lib/chart-layout";
import { chartLayoutFields, type ChartLayoutSettings } from "./lib/chart-layout-settings";

type LayoutField = keyof ChartLayoutSettings;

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
  const [drafts, setDrafts] = useState<Partial<Record<LayoutField, string>>>({});
  const controls = useMemo(() => chartLayoutFields.map(({ key, label }) => ({
    key,
    label,
    ...getPermittedLayoutRange(settings, key, constraints),
  })), [settings, constraints]);

  function applyNumericValue(field: LayoutField, value: number) {
    const next = { ...settings, [field]: value };
    if (getChartLayoutError(next, constraints)) return;
    if (value !== settings[field]) onChange(next);
  }

  function clearDraft(field: LayoutField) {
    setDrafts((current) => current[field] === undefined ? current : { ...current, [field]: undefined });
  }

  return (
    <>
      <p>Sliders and valid numeric edits update the previews immediately.</p>
      <div className="chart-layout-fields">
        {controls.map(({ key, label, min, max }) => {
          const draft = drafts[key];
          const draftValue = draft ? Number(draft) : NaN;
          const error = draft === undefined ? undefined : getChartLayoutError({ ...settings, [key]: draftValue }, constraints);
          const awaitingApply = draft !== undefined && !error && draftValue !== settings[key];
          const inputId = `chart-${key}`;
          const labelId = `${inputId}-label`;
          const rangeId = `${inputId}-range`;
          const feedbackId = `${inputId}-feedback`;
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
                  onChange={(event) => {
                    clearDraft(key);
                    onChange({ ...settings, [key]: event.currentTarget.valueAsNumber });
                  }}
                />
                <input
                  id={inputId}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  max={max}
                  step={1}
                  value={draft ?? settings[key]}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error || awaitingApply ? `${rangeId} ${feedbackId}` : rangeId}
                  onChange={(event) => {
                    const { value, valueAsNumber } = event.currentTarget;
                    setDrafts((current) => ({ ...current, [key]: value }));
                    applyNumericValue(key, valueAsNumber);
                  }}
                  onBlur={(event) => {
                    if (event.currentTarget.valueAsNumber === settings[key]) clearDraft(key);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyNumericValue(key, event.currentTarget.valueAsNumber);
                    }
                  }}
                />
              </div>
              <small id={rangeId}>Allowed range {min} to {max}</small>
              {error && (
                <p id={feedbackId} className="import-error" role="alert">
                  {error.message} The preview still uses the {isSuggestion ? "temporary layout" : "last valid applied settings"}.
                </p>
              )}
              {awaitingApply && <p id={feedbackId} role="status">Press Enter to apply this value.</p>}
            </div>
          );
        })}
      </div>
      <div className="chart-layout-actions">
        {isSuggestion && (
          <button type="button" onClick={() => {
            setDrafts({});
            onApplySuggestion();
          }}>Apply suggested layout</button>
        )}
        <button type="button" onClick={() => {
          setDrafts({});
          onReset();
        }}>Reset layout</button>
      </div>
    </>
  );
}
