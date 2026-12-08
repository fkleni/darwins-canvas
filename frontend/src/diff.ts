import type { Creature, ParameterInfo, PhysiologyTrait, WorldValues } from "./api/types";

export type Direction = "up" | "down";

export interface ScoreChange {
  from: number;
  to: number;
  delta: number;
  direction: Direction;
}

export interface ParameterChange {
  parameter: ParameterInfo;
  from: number;
  to: number;
  direction: Direction;
}

export interface TraitChange {
  trait: string;
  from: PhysiologyTrait;
  to: PhysiologyTrait;
  direction: Direction;
}

export interface CreatureDiff {
  score: ScoreChange | null;
  adaptations: ParameterChange[];
  physiology: TraitChange[];
}

const EPSILON = 1e-9;

function directionOf(delta: number): Direction | null {
  if (delta > EPSILON) return "up";
  if (delta < -EPSILON) return "down";
  return null;
}

function valueOf(values: WorldValues, name: string): number {
  return (values as unknown as Record<string, number>)[name];
}

/** What changed between a creature and its parent. Everything here is real simulation data. */
export function diffAgainstParent(
  child: Creature,
  parent: Creature | null,
  parameters: ParameterInfo[],
): CreatureDiff {
  if (parent === null) return { score: null, adaptations: [], physiology: [] };

  // The founder has no score, so the first generation has nothing to compare against.
  let score: ScoreChange | null = null;
  if (child.score !== null && parent.score !== null) {
    const delta = child.score - parent.score;
    const direction = directionOf(delta);
    if (direction !== null) score = { from: parent.score, to: child.score, delta, direction };
  }

  const adaptations: ParameterChange[] = [];
  for (const parameter of parameters) {
    const from = valueOf(parent.adapted_to, parameter.name);
    const to = valueOf(child.adapted_to, parameter.name);
    const direction = directionOf(to - from);
    if (direction !== null) adaptations.push({ parameter, from, to, direction });
  }

  const before = new Map(parent.physiology.map((item) => [item.trait, item]));
  const physiology: TraitChange[] = [];
  for (const now of child.physiology) {
    const was = before.get(now.trait);
    if (was === undefined) continue;
    const direction = directionOf(now.level - was.level);
    if (direction !== null) physiology.push({ trait: now.trait, from: was, to: now, direction });
  }
  return { score, adaptations, physiology };
}