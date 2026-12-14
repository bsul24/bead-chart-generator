import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { getChartLayoutError, getPermittedLayoutRange, getRecoveryLayoutRange, type PatternLabelConstraints } from "./lib/chart-layout";
import { chartLayoutFields, type ChartLayoutSettings } from "./lib/chart-layout-settings";

type LayoutField = keyof ChartLayoutSettings;
export type ChartLayoutDrafts = Partial<Record<LayoutField, string>>;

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
  const [drafts, setDrafts] = useState<ChartLayoutDrafts>();
  return (
    <>
      <ChartLayoutFields settings={settings} constraints={constraints} isSuggestion={isSuggestion}
        drafts={drafts} setDrafts={setDrafts} onChange={onChange} />
      <div className="chart-layout-actions">
        {isSuggestion && (
          <button type="button" onClick={() => {
            setDrafts(undefined);
            onApplySuggestion();
          }}>Apply suggested layout</button>
        )}
        <button type="button" onClick={() => {
          setDrafts(undefined);
          onReset();
        }}>Reset layout</button>
      </div>
    </>
  );
}

export function ChartLayoutFields({
  settings, constraints, drafts, setDrafts, onChange, isSuggestion, staged, idPrefix = "chart", announceErrors = true,
}: {
  settings: ChartLayoutSettings;
  constraints: PatternLabelConstraints;
  drafts?: ChartLayoutDrafts;
  setDrafts: Dispatch<SetStateAction<ChartLayoutDrafts | undefined>>;
  onChange: (settings: ChartLayoutSettings, group?: symbol) => void;
  isSuggestion?: boolean;
  staged?: boolean;
  idPrefix?: string;
  announceErrors?: boolean;
}) {
  const dragGroup = useRef<symbol>(undefined);
  const controls = useMemo(() => {
    const recovering = Boolean(getChartLayoutError(settings, constraints));
    return chartLayoutFields.map(field => {
      const range = recovering ? getRecoveryLayoutRange(settings, field.key, constraints)
        : getPermittedLayoutRange(settings, field.key, constraints);
      return { ...field, range };
    });
  }, [settings, constraints]);

  function applyNumericValue(field: LayoutField, value: number, group?: symbol) {
    const next = { ...settings, [field]: value };
    if (getChartLayoutError(next, constraints)) return;
    if (value !== settings[field]) onChange(next, group);
  }

  function clearDraft(field: LayoutField) {
    setDrafts((current) => current?.[field] === undefined ? current : { ...current, [field]: undefined });
  }

  return (
    <>
      {!staged && <p>Sliders and valid numeric edits update the previews immediately.</p>}
      <div className="chart-layout-fields">
        {controls.map(({ key, label, min, max, range }) => {
          const recoveringBound = range && (settings[key] < range.min || settings[key] > range.max);
          const draft = drafts?.[key];
          const draftValue = draft ? Number(draft) : NaN;
          const error = draft === undefined ? undefined : getChartLayoutError({ ...settings, [key]: draftValue }, constraints);
          const awaitingApply = draft !== undefined && !error && draftValue !== settings[key];
          const inputId = `${idPrefix}-${key}`;
          const labelId = `${inputId}-label`;
          const rangeId = `${inputId}-range`;
          const feedbackId = `${inputId}-feedback`;
          return (
            <div className="chart-layout-field" key={key}>
              <label id={labelId} htmlFor={inputId}>{label}</label>
              <div className="chart-layout-inputs">
                <input
                  type="range"
                  min={range?.min ?? min}
                  max={range?.max ?? max}
                  disabled={!range}
                  step={1}
                  value={settings[key]}
                  aria-labelledby={labelId}
                  aria-describedby={rangeId}
                  onPointerDown={() => { dragGroup.current = Symbol(); }}
                  onPointerUp={(event) => {
                    // A restored invalid value can already be clamped to the recovery bound by the browser.
                    if (recoveringBound) {
                      clearDraft(key);
                      applyNumericValue(key, event.currentTarget.valueAsNumber, dragGroup.current);
                    }
                    dragGroup.current = undefined;
                  }}
                  onPointerCancel={() => { dragGroup.current = undefined; }}
                  onBlur={() => { dragGroup.current = undefined; }}
                  onKeyDown={() => { dragGroup.current = undefined; }}
                  onKeyUp={(event) => {
                    if (recoveringBound && (event.key === "Home" || event.key === "End")) {
                      clearDraft(key);
                      applyNumericValue(key, event.currentTarget.valueAsNumber);
                    }
                  }}
                  onChange={(event) => {
                    clearDraft(key);
                    onChange({ ...settings, [key]: event.currentTarget.valueAsNumber }, dragGroup.current);
                  }}
                />
                <input
                  id={inputId}
                  name={key}
                  type="number"
                  inputMode="numeric"
                  min={range?.min ?? min}
                  max={range?.max ?? max}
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
              <small id={rangeId}>
                {range ? `Allowed range ${range.min} to ${range.max}` : "Adjust another layout setting first."}
              </small>
              {error && (
                <p id={feedbackId} className="import-error" role={announceErrors ? "alert" : undefined}>
                  {error.message} {staged ? "Correct the value before applying the reset." : `The preview still uses the ${isSuggestion ? "temporary layout" : "last valid applied settings"}.`}
                </p>
              )}
              {awaitingApply && <p id={feedbackId} role="status">Press Enter to apply this value.</p>}
            </div>
          );
        })}
      </div>
    </>
  );
}
