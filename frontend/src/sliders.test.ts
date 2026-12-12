import { describe, expect, it } from "vitest";
import type { ParameterInfo, Preset } from "./api/types";
import {
  activeValues, buildRequest, formatChange, isNeutral, matchesPreset,
  presetToValues, sliderSteps, stepOfValue, valueAtStep,
} from "./sliders";

const gravity: ParameterInfo = { name: "gravity", kind: "ratio", unit: "x", baseline: 1, low: 1 / 3, neutral: 1, high: 3 };
const radiation: ParameterInfo = { ...gravity, name: "radiation" };
const temperature: ParameterInfo = { name: "temperature", kind: "linear", unit: " C", baseline: 15, low: -25, neutral: 0, high: 25 };
const oxygen: ParameterInfo = { name: "oxygen", kind: "linear", unit: "%", baseline: 21, low: -8, neutral: 0, high: 8 };
const water: ParameterInfo = { name: "water", kind: "linear", unit: "%", baseline: 70, low: -30, neutral: 0, high: 30 };
const parameters = [gravity, radiation, temperature, oxygen, water];

const heavy: Preset = { id: "heavy_gravity", label: "Heavy Gravity", description: "", changes: { gravity: 2 } };
const heat: Preset = { id: "heatwave", label: "Heatwave", description: "", changes: { temperature: 20, water: -10 } };
const presets = [heavy, heat];

describe("slider scale", () => {
  it("has 60 notches for ratios and one per unit for amounts", () => {
    expect(sliderSteps(gravity)).toBe(60);
    expect(sliderSteps(temperature)).toBe(50);
    expect(sliderSteps(oxygen)).toBe(16);
  });

  it.each(parameters)("puts the neutral value in the middle for $name", (parameter) => {
    expect(valueAtStep(parameter, sliderSteps(parameter) / 2)).toBe(parameter.neutral);
  });

  it.each(parameters)("reaches both ends exactly for $name", (parameter) => {
    expect(valueAtStep(parameter, 0)).toBe(parameter.low);
    expect(valueAtStep(parameter, sliderSteps(parameter))).toBe(parameter.high);
  });

  it.each(parameters)("never goes down as the slider moves right for $name", (parameter) => {
    let previous = -Infinity;
    for (let step = 0; step <= sliderSteps(parameter); step += 1) {
      const value = valueAtStep(parameter, step);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it.each(parameters)("maps every notch to a value and back for $name", (parameter) => {
    for (let step = 0; step <= sliderSteps(parameter); step += 1) {
      expect(stepOfValue(parameter, valueAtStep(parameter, step))).toBe(step);
    }
  });

  it("is a log scale: doubling and halving are equally far from neutral", () => {
    const middle = stepOfValue(gravity, 1);
    expect(stepOfValue(gravity, 2) - middle).toBeCloseTo(middle - stepOfValue(gravity, 0.5), 0);
  });

  it("keeps a value outside the range on the nearest end", () => {
    expect(stepOfValue(temperature, 99)).toBe(50);
    expect(stepOfValue(temperature, -99)).toBe(0);
  });
});

describe("values", () => {
  it("knows neutral", () => {
    expect(isNeutral(gravity, 1)).toBe(true);
    expect(isNeutral(gravity, 1.05)).toBe(false);
    expect(isNeutral(temperature, 0)).toBe(true);
  });

  it("writes changes readably", () => {
    expect(formatChange(gravity, 2)).toBe("×2.00");
    expect(formatChange(temperature, 15)).toBe("+15 C");
    expect(formatChange(temperature, -10)).toBe("-10 C");
    expect(formatChange(water, 4)).toBe("+4%");
  });

  it("fills every slider from a preset, neutral where the preset is silent", () => {
    expect(presetToValues(heat, parameters)).toEqual({
      gravity: 1, radiation: 1, temperature: 20, oxygen: 0, water: -10,
    });
  });

  it("drops the sliders that were not moved", () => {
    expect(activeValues({ gravity: 2, radiation: 1, temperature: 0 }, parameters)).toEqual({ gravity: 2 });
  });
});

describe("matchesPreset", () => {
  it("is true right after the preset filled the sliders", () => {
    expect(matchesPreset(presetToValues(heat, parameters), heat, parameters)).toBe(true);
  });

  it("is false once a slider is moved", () => {
    const moved = { ...presetToValues(heat, parameters), temperature: 21 };
    expect(matchesPreset(moved, heat, parameters)).toBe(false);
  });

  it("is false when another slider is added", () => {
    const extra = { ...presetToValues(heavy, parameters), oxygen: 3 };
    expect(matchesPreset(extra, heavy, parameters)).toBe(false);
  });
});

describe("buildRequest", () => {
  it("is null when nothing was changed", () => {
    expect(buildRequest(presetToValues({ ...heavy, changes: {} }, parameters), parameters, null, presets)).toBeNull();
  });

  it("sends the preset's id while the sliders still match it", () => {
    expect(buildRequest(presetToValues(heavy, parameters), parameters, "heavy_gravity", presets)).toEqual({
      event_id: "heavy_gravity",
    });
  });

  it("sends the values once a slider was moved", () => {
    const moved = { ...presetToValues(heavy, parameters), gravity: 2.5 };
    expect(buildRequest(moved, parameters, "heavy_gravity", presets)).toEqual({ values: { gravity: 2.5 } });
  });

  it("sends only the moved sliders when no preset was chosen", () => {
    expect(buildRequest({ temperature: -10, water: 0 }, parameters, null, presets)).toEqual({
      values: { temperature: -10 },
    });
  });
});