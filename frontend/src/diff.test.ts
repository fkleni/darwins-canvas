import { describe, expect, it } from "vitest";
import type { ParameterInfo, PhysiologyTrait, WorldValues } from "./api/types";
import { diffAgainstParent } from "./diff";
import { makeCreature } from "./test-data";

const parameters: ParameterInfo[] = [
  { name: "gravity", kind: "ratio", unit: "x", baseline: 1, low: 0.33, neutral: 1, high: 3 },
  { name: "temperature", kind: "linear", unit: " C", baseline: 15, low: -25, neutral: 0, high: 25 },
];

const NAMES = ["very low", "low", "average", "high", "very high"];
const level = (trait: string, value: number): PhysiologyTrait => ({ trait, level: value, label: NAMES[value] });
const world = (overrides: Partial<WorldValues> = {}): WorldValues => ({
  gravity: 1, radiation: 1, temperature: 15, oxygen: 21, water: 70, ...overrides,
});

describe("diffAgainstParent", () => {
  it("has nothing to compare for a founder", () => {
    const diff = diffAgainstParent(makeCreature("a"), null, parameters);
    expect(diff).toEqual({ score: null, adaptations: [], physiology: [] });
  });

  it("shows no score change when the parent has no score", () => {
    const diff = diffAgainstParent(makeCreature("c", { score: 94 }), makeCreature("p", { score: null }), parameters);
    expect(diff.score).toBeNull();
  });

  it("reports a score that went down", () => {
    const diff = diffAgainstParent(makeCreature("c", { score: 78 }), makeCreature("p", { score: 94 }), parameters);
    expect(diff.score).toMatchObject({ from: 94, to: 78, direction: "down" });
    expect(diff.score?.delta).toBeCloseTo(-16);
  });

  it("reports a score that went up", () => {
    const diff = diffAgainstParent(makeCreature("c", { score: 60 }), makeCreature("p", { score: 40 }), parameters);
    expect(diff.score?.direction).toBe("up");
  });

  it("ignores an unchanged score", () => {
    const diff = diffAgainstParent(makeCreature("c", { score: 50 }), makeCreature("p", { score: 50 }), parameters);
    expect(diff.score).toBeNull();
  });

  it("lists only the adaptations that changed, in the order of the parameters", () => {
    const child = makeCreature("c", { adapted_to: world({ gravity: 1.6, temperature: 7 }) });
    const diff = diffAgainstParent(child, makeCreature("p"), parameters);
    expect(diff.adaptations.map((c) => [c.parameter.name, c.direction])).toEqual([
      ["gravity", "up"],
      ["temperature", "down"],
    ]);
    expect(diff.adaptations[0]).toMatchObject({ from: 1, to: 1.6 });
  });

  it("ignores parameters that are not in the list", () => {
    const child = makeCreature("c", { adapted_to: world({ radiation: 2 }) });
    expect(diffAgainstParent(child, makeCreature("p"), parameters).adaptations).toEqual([]);
  });

  it("detects an inner trait that rose", () => {
    const parent = makeCreature("p", { physiology: [level("bone_density", 2), level("night_vision", 2)] });
    const child = makeCreature("c", { physiology: [level("bone_density", 3), level("night_vision", 2)] });
    const diff = diffAgainstParent(child, parent, parameters);
    expect(diff.physiology).toHaveLength(1);
    expect(diff.physiology[0]).toMatchObject({ trait: "bone_density", direction: "up" });
    expect(diff.physiology[0].from.label).toBe("average");
    expect(diff.physiology[0].to.label).toBe("high");
  });

  it("detects an inner trait that fell", () => {
    const parent = makeCreature("p", { physiology: [level("night_vision", 2)] });
    const child = makeCreature("c", { physiology: [level("night_vision", 1)] });
    expect(diffAgainstParent(child, parent, parameters).physiology[0].direction).toBe("down");
  });

  it("skips a trait the parent does not have", () => {
    const child = makeCreature("c", { physiology: [level("bone_density", 3)] });
    expect(diffAgainstParent(child, makeCreature("p"), parameters).physiology).toEqual([]);
  });

  it("finds nothing when child and parent are alike", () => {
    const same = makeCreature("x", { score: 80, physiology: [level("bone_density", 2)] });
    expect(diffAgainstParent(same, same, parameters)).toEqual({ score: null, adaptations: [], physiology: [] });
  });
});