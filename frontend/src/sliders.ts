import type { EvolveRequest, ParameterInfo, Preset } from "./api/types";

const RATIO_STEPS = 60;
const EPSILON = 1e-6;

/** How many notches a slider has. The middle notch is always the neutral value. */
export function sliderSteps(parameter: ParameterInfo): number {
  return parameter.kind === "ratio" ? RATIO_STEPS : Math.round(parameter.high - parameter.low);
}

/** The value at a notch. Ratios move on a log scale; both ends are exactly low and high. */
export function valueAtStep(parameter: ParameterInfo, step: number): number {
  const steps = sliderSteps(parameter);
  if (step <= 0) return parameter.low;
  if (step >= steps) return parameter.high;
  const t = step / steps;
  if (parameter.kind === "ratio") {
    const logLow = Math.log(parameter.low);
    const raw = Math.exp(logLow + t * (Math.log(parameter.high) - logLow));
    return Math.round(raw * 100) / 100;
  }
  return Math.round(parameter.low + t * (parameter.high - parameter.low));
}

/** The notch closest to a value (used to place the slider's thumb). */
export function stepOfValue(parameter: ParameterInfo, value: number): number {
  const steps = sliderSteps(parameter);
  const t =
    parameter.kind === "ratio"
      ? (Math.log(value) - Math.log(parameter.low)) / (Math.log(parameter.high) - Math.log(parameter.low))
      : (value - parameter.low) / (parameter.high - parameter.low);
  return Math.min(steps, Math.max(0, Math.round(t * steps)));
}

export function isNeutral(parameter: ParameterInfo, value: number): boolean {
  return Math.abs(value - parameter.neutral) < EPSILON;
}

/** "×2.00" for ratios, "+15 C" or "-10 C" for amounts. */
export function formatChange(parameter: ParameterInfo, value: number): string {
  if (parameter.kind === "ratio") return `×${value.toFixed(2)}`;
  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : ""}${rounded}${parameter.unit}`;
}

/** Every slider's value for a preset: the preset's own changes, neutral for the rest. */
export function presetToValues(preset: Preset, parameters: ParameterInfo[]): Record<string, number> {
  return Object.fromEntries(parameters.map((p) => [p.name, preset.changes[p.name] ?? p.neutral]));
}

/** Only the sliders that were moved. This is what the backend gets as "values". */
export function activeValues(
  values: Record<string, number>,
  parameters: ParameterInfo[],
): Record<string, number> {
  const active: Record<string, number> = {};
  for (const parameter of parameters) {
    const value = values[parameter.name];
    if (value !== undefined && !isNeutral(parameter, value)) active[parameter.name] = value;
  }
  return active;
}

function sameValues(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => b[key] !== undefined && Math.abs(a[key] - b[key]) < EPSILON);
}

export function matchesPreset(
  values: Record<string, number>,
  preset: Preset,
  parameters: ParameterInfo[],
): boolean {
  return sameValues(activeValues(values, parameters), activeValues(preset.changes, parameters));
}

/**
 * What to send when the player presses Evolve: null when nothing was changed; the preset's id
 * when the sliders still match the chosen preset (so the card says "Ice Age"); otherwise the values.
 */
export function buildRequest(
  values: Record<string, number>,
  parameters: ParameterInfo[],
  presetId: string | null,
  presets: Preset[],
): EvolveRequest | null {
  const active = activeValues(values, parameters);
  if (Object.keys(active).length === 0) return null;
  const preset = presets.find((candidate) => candidate.id === presetId);
  if (preset !== undefined && matchesPreset(values, preset, parameters)) return { event_id: preset.id };
  return { values: active };
}