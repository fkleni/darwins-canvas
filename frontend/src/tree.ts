import type { Creature } from "./api/types";

export const NODE_WIDTH = 132;
export const NODE_HEIGHT = 156;
const GAP_X = 72;
const GAP_Y = 24;

export interface Point {
  x: number;
  y: number;
}

export interface TreeEdge {
  id: string;
  source: string;
  target: string;
}

/** The ids from the founder down to `id` (both included). Empty when `id` is unknown. */
export function ancestryPath(creatures: Creature[], id: string): string[] {
  const byId = new Map(creatures.map((creature) => [creature.id, creature]));
  const path: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current !== undefined && !seen.has(current.id)) {
    seen.add(current.id);
    path.push(current.id);
    current = current.parent_id === null ? undefined : byId.get(current.parent_id);
  }
  return path.reverse();
}

/** One edge per creature whose parent is known. */
export function treeEdges(creatures: Creature[]): TreeEdge[] {
  const known = new Set(creatures.map((creature) => creature.id));
  const edges: TreeEdge[] = [];
  for (const creature of creatures) {
    if (creature.parent_id !== null && known.has(creature.parent_id)) {
      edges.push({
        id: `${creature.parent_id}->${creature.id}`,
        source: creature.parent_id,
        target: creature.id,
      });
    }
  }
  return edges;
}

/**
 * Left-to-right tree layout. Each generation is one column; leaves take one row each,
 * in creation order; a parent sits halfway between its first and last child.
 */
export function layoutTree(creatures: Creature[]): Map<string, Point> {
  const known = new Set(creatures.map((creature) => creature.id));
  const children = new Map<string, Creature[]>();
  const roots: Creature[] = [];
  for (const creature of creatures) {
    if (creature.parent_id !== null && known.has(creature.parent_id)) {
      const siblings = children.get(creature.parent_id) ?? [];
      siblings.push(creature);
      children.set(creature.parent_id, siblings);
    } else {
      roots.push(creature); // a founder, or a creature whose parent we do not know
    }
  }

  const positions = new Map<string, Point>();
  const columnWidth = NODE_WIDTH + GAP_X;
  const rowHeight = NODE_HEIGHT + GAP_Y;
  let nextRow = 0;

  // Places a creature and returns its vertical position. Children are placed first.
  function place(creature: Creature, column: number): number {
    const kids = children.get(creature.id) ?? [];
    let y: number;
    if (kids.length === 0) {
      y = nextRow * rowHeight;
      nextRow += 1;
    } else {
      const kidRows = kids.map((kid) => place(kid, column + 1));
      y = (Math.min(...kidRows) + Math.max(...kidRows)) / 2;
    }
    positions.set(creature.id, { x: column * columnWidth, y });
    return y;
  }

  for (const root of roots) place(root, 0);
  return positions;
}