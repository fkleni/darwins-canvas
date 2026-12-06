// The JSON the backend sends, written as TypeScript types.
// If the API changes, this file is the one place to update.

export type Status = "alive" | "critical" | "extinct";

export interface WorldValues {
  gravity: number;
  radiation: number;
  temperature: number;
  oxygen: number;
  water: number;
}

export interface Mutation {
  trait: string;
  old: string;
  new: string;
  adaptive: boolean;
}

export interface PhysiologyTrait {
  trait: string;
  level: number; // 0 (very low) to 4 (very high)
  label: string;
}

export interface Creature {
  id: string;
  parent_id: string | null;
  name: string;
  depth: number;
  status: Status;
  score: number | null;
  form_key: string;
  image_url: string;
  traits: string[];
  lineage_traits: string[];
  description: string | null;
  story: string | null;
  story_pending: boolean;
  event_label: string | null;
  event_description: string | null;
  world: WorldValues;
  adapted_to: WorldValues;
  mutation: Mutation | null;
  physiology: PhysiologyTrait[];
}

export interface Lineage {
  id: string;
  species_id: string;
  creatures: Creature[]; // parents always come before their children
}

export interface LineageSummary {
  id: string;
  species_id: string;
}

export interface Preset {
  id: string;
  label: string;
  description: string;
  changes: Record<string, number>;
}

export interface ParameterInfo {
  name: string;
  kind: "ratio" | "linear";
  unit: string;
  baseline: number;
  low: number;
  neutral: number;
  high: number;
}

export interface EventsInfo {
  presets: Preset[];
  parameters: ParameterInfo[];
}

// Either a preset by id, or slider values. Never both.
export type EvolveRequest = { event_id: string } | { values: Record<string, number> };