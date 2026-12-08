import { describe, expect, it } from "vitest";
import type { ParameterInfo } from "./api/types";
import { formatValue, humanize } from "./format";

const gravity: ParameterInfo = { name: "gravity", kind: "ratio", unit: "x", baseline: 1, low: 0.33, neutral: 1, high: 3 };
const temperature: ParameterInfo = { name: "temperature", kind: "linear", unit: " C", baseline: 15, low: -25, neutral: 0, high: 25 };
const water: ParameterInfo = { name: "water", kind: "linear", unit: "%", baseline: 70, low: -30, neutral: 0, high: 30 };

describe("formatValue", () => {
  it("writes ratios with two decimals", () => expect(formatValue(gravity, 1.6)).toBe("1.60x"));
  it("rounds amounts", () => expect(formatValue(temperature, 7.4)).toBe("7 C"));
  it("keeps negative amounts", () => expect(formatValue(temperature, -5)).toBe("-5 C"));
  it("appends percent signs", () => expect(formatValue(water, 70)).toBe("70%"));
});

describe("humanize", () => {
  it("turns identifiers into words", () => expect(humanize("bone_density")).toBe("Bone density"));
  it("handles single words", () => expect(humanize("gravity")).toBe("Gravity"));
});