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