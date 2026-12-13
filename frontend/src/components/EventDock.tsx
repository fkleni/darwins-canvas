import { useState } from "react";
import type { Creature, EventsInfo, EvolveRequest, ParameterInfo, Preset } from "../api/types";
import { humanize } from "../format";
import { evolveBlockedReason } from "../game";
import {
  buildRequest, formatChange, isNeutral, presetToValues,
  sliderSteps, stepOfValue, valueAtStep,
} from "../sliders";

interface EventDockProps {
  info: EventsInfo | null;
  target: Creature | null;
  busy: boolean;
  onEvolve: (request: EvolveRequest) => void;
  error: string | null;
  onReload: () => void;
  cooldown: number; // seconds left of a rate limit, 0 when free
}

interface SliderRowProps {
  parameter: ParameterInfo;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}

function SliderRow({ parameter, value, disabled, onChange }: SliderRowProps) {
  const id = `slider-${parameter.name}`;
  const neutral = isNeutral(parameter, value);
  return (
    <div className="slider-row">
      <div className="slider-head">
        <label className="label" htmlFor={id}>
          {humanize(parameter.name)}
        </label>
        <output htmlFor={id} className={neutral ? "muted" : "changed"}>
          {neutral ? "unchanged" : formatChange(parameter, value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={sliderSteps(parameter)}
        value={stepOfValue(parameter, value)}
        disabled={disabled}
        onChange={(event) => onChange(valueAtStep(parameter, Number(event.target.value)))}
      />
    </div>
  );
}

export function EventDock({ info, error, onReload, target, busy, cooldown, onEvolve }: EventDockProps) {
  const [open, setOpen] = useState(true);
  const [values, setValues] = useState<Record<string, number>>({});
  const [presetId, setPresetId] = useState<string | null>(null);

  if (info === null) {
    return (
      <footer className="dock">
        {error === null ? (
          <p className="muted">Loading the event catalogue…</p>
        ) : (
          <p className="muted">
            {error}{" "}
            <button className="dock-clear" onClick={onReload}>
              Try again
            </button>
          </p>
        )}
      </footer>
    );
  }
  const { parameters, presets } = info;

  // Every slider has a value: what the player set, or the neutral one.
  const current: Record<string, number> = {};
  for (const parameter of parameters) current[parameter.name] = values[parameter.name] ?? parameter.neutral;

  const request = buildRequest(current, parameters, presetId, presets);
  const blocked = target === null ? "Nothing is selected." : evolveBlockedReason(target);
  const canEvolve = request !== null && blocked === null && !busy && cooldown === 0;
  const activePresetId = request !== null && "event_id" in request ? request.event_id : null;

  function choosePreset(preset: Preset) {
    setPresetId(preset.id);
    setValues(presetToValues(preset, parameters));
  }

  function clear() {
    setPresetId(null);
    setValues({});
  }

  return (
    <footer className={open ? "dock" : "dock collapsed"}>
      <div className="dock-header">
        <button className="dock-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "▼ Events" : "▲ Events"}
        </button>
        {target !== null && (
          <span className="dock-target">
            Evolving from <strong>{target.name}</strong> (Gen {target.depth})
          </span>
        )}
      </div>

      {open && (
        <>
          <div className="chips">
            {presets.map((preset) => (
              <button
                key={preset.id}
                className={preset.id === activePresetId ? "chip active" : "chip"}
                title={preset.description}
                onClick={() => choosePreset(preset)}
                disabled={busy}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="dock-controls">
            {parameters.map((parameter) => (
              <SliderRow
                key={parameter.name}
                parameter={parameter}
                value={current[parameter.name]}
                disabled={busy}
                onChange={(value) => setValues({ ...current, [parameter.name]: value })}
              />
            ))}
            <div className="dock-actions">
              <button
                className="button"
                disabled={!canEvolve}
                title={blocked ?? undefined}
                onClick={() => request !== null && onEvolve(request)}
              >
                {busy ? "Evolving…" : cooldown > 0 ? `Wait ${cooldown}s` : "Evolve"}
              </button>
              <button className="dock-clear" onClick={clear} disabled={busy}>
                Clear
              </button>
            </div>
          </div>
          {blocked !== null && <p className="muted dock-note">{blocked}</p>}
        </>
      )}
    </footer>
  );
}