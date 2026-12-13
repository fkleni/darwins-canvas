import type { Creature, Lineage, LineageSummary } from "./api/types";

/** The part of the API client the game needs to open a lineage (so tests can pass a small fake). */
export interface LineageSource {
  listLineages(): Promise<LineageSummary[]>;
  getLineage(lineageId: string): Promise<Lineage>;
  startLineage(): Promise<Lineage>;
}

/** Open the player's newest lineage, or start their first one. */
export async function openOrStartLineage(source: LineageSource): Promise<Lineage> {
  const existing = await source.listLineages();
  const [newest] = existing; // the API lists the newest first
  if (newest === undefined) return source.startLineage();
  return source.getLineage(newest.id);
}

/** Which creature to show first: the most recently created one. */
export function initialSelection(lineage: Lineage): Creature {
  const last = lineage.creatures[lineage.creatures.length - 1];
  if (last === undefined) throw new Error("a lineage always has at least its founder");
  return last;
}

/** Why this creature cannot be evolved right now, or null when it can. */
export function evolveBlockedReason(creature: Creature): string | null {
  if (creature.status === "extinct") return "This lineage has died out and cannot evolve.";
  if (creature.story_pending) return "This specimen is still waiting for its story.";
  return null;
}

/** A new lineage with the creature added at the end (parents always come first). */
export function appendCreature(lineage: Lineage, creature: Creature): Lineage {
  return { ...lineage, creatures: [...lineage.creatures, creature] };
}

/** A new lineage in which the creature with the same id is replaced. */
export function replaceCreature(lineage: Lineage, creature: Creature): Lineage {
  return {
    ...lineage,
    creatures: lineage.creatures.map((existing) => (existing.id === creature.id ? creature : existing)),
  };
}