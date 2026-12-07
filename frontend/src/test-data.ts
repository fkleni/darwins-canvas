import type { Creature, Lineage } from "./api/types";

const world = { gravity: 1, radiation: 1, temperature: 15, oxygen: 21, water: 70 };

export function makeCreature(id: string, overrides: Partial<Creature> = {}): Creature {
  return {
    id,
    parent_id: null,
    name: `Creature ${id}`,
    depth: 0,
    status: "alive",
    score: null,
    form_key: "base",
    image_url: "/images/base.webp",
    traits: [],
    lineage_traits: [],
    description: null,
    story: null,
    story_pending: false,
    event_label: null,
    event_description: null,
    world,
    adapted_to: world,
    mutation: null,
    physiology: [],
    ...overrides,
  };
}

export function makeLineage(id: string, ...creatures: Creature[]): Lineage {
  return { id, species_id: "human", creatures };
}