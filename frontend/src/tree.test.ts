import { describe, expect, it } from "vitest";
import type { Creature } from "./api/types";
import { makeCreature } from "./test-data";
import { ancestryPath, layoutTree, NODE_HEIGHT, treeEdges } from "./tree";

const root = makeCreature("root");
const a = makeCreature("a", { parent_id: "root", depth: 1 });
const b = makeCreature("b", { parent_id: "root", depth: 1 });
const a1 = makeCreature("a1", { parent_id: "a", depth: 2 });

function place(creatures: Creature[], id: string) {
  const point = layoutTree(creatures).get(id);
  if (point === undefined) throw new Error(`no position for ${id}`);
  return point;
}

describe("layoutTree", () => {
  it("puts a lone founder at the origin", () => {
    expect(place([root], "root")).toEqual({ x: 0, y: 0 });
  });

  it("lines a chain up on one row, one column per generation", () => {
    const chain = [root, a, a1];
    const xs = chain.map((creature) => place(chain, creature.id).x);
    const ys = chain.map((creature) => place(chain, creature.id).y);
    expect(xs[0]).toBeLessThan(xs[1]);
    expect(xs[1]).toBeLessThan(xs[2]);
    expect(new Set(ys).size).toBe(1);
  });

  it("stacks siblings in one column without overlap", () => {
    const tree = [root, a, b];
    expect(place(tree, "a").x).toBe(place(tree, "b").x);
    expect(Math.abs(place(tree, "a").y - place(tree, "b").y)).toBeGreaterThanOrEqual(NODE_HEIGHT);
  });

  it("centres a parent between its children", () => {
    const tree = [root, a, b];
    expect(place(tree, "root").y).toBe((place(tree, "a").y + place(tree, "b").y) / 2);
  });

  it("keeps a parent level with its only child", () => {
    const tree = [root, a, a1];
    expect(place(tree, "a").y).toBe(place(tree, "a1").y);
  });

  it("gives every leaf of a deeper tree its own row", () => {
    const tree = [root, a, b, a1];
    expect(place(tree, "b").y - place(tree, "a1").y).toBeGreaterThanOrEqual(NODE_HEIGHT);
    expect(place(tree, "a").y).toBe(place(tree, "a1").y);
    expect(place(tree, "root").y).toBe((place(tree, "a").y + place(tree, "b").y) / 2);
  });

  it("never overlaps two nodes in the same column", () => {
    const tree = [
      root,
      makeCreature("c1", { parent_id: "root" }),
      makeCreature("c2", { parent_id: "root" }),
      makeCreature("c3", { parent_id: "root" }),
      makeCreature("d1", { parent_id: "c1" }),
      makeCreature("d2", { parent_id: "c1" }),
      makeCreature("d3", { parent_id: "c3" }),
      makeCreature("e1", { parent_id: "d2" }),
    ];
    const all = [...layoutTree(tree).values()];
    expect(all).toHaveLength(tree.length);
    all.forEach((first, index) => {
      all.slice(index + 1).forEach((second) => {
        if (first.x === second.x) {
          expect(Math.abs(first.y - second.y)).toBeGreaterThanOrEqual(NODE_HEIGHT);
        }
      });
    });
  });

  it("stacks separate roots in the same column", () => {
    const tree = [root, makeCreature("other")];
    expect(place(tree, "other").x).toBe(0);
    expect(Math.abs(place(tree, "other").y - place(tree, "root").y)).toBeGreaterThanOrEqual(NODE_HEIGHT);
  });

  it("treats a creature whose parent is unknown as a root", () => {
    const orphan = makeCreature("orphan", { parent_id: "ghost" });
    expect(place([orphan], "orphan").x).toBe(0);
  });
});

describe("ancestryPath", () => {
  it("runs from the founder down to the creature", () => {
    expect(ancestryPath([root, a, b, a1], "a1")).toEqual(["root", "a", "a1"]);
  });

  it("is just the founder for the founder", () => {
    expect(ancestryPath([root, a], "root")).toEqual(["root"]);
  });

  it("is empty for an unknown id", () => {
    expect(ancestryPath([root], "nothing")).toEqual([]);
  });

  it("stops at a parent it does not know", () => {
    const orphan = makeCreature("orphan", { parent_id: "ghost" });
    expect(ancestryPath([orphan], "orphan")).toEqual(["orphan"]);
  });

  it("survives broken data that loops", () => {
    const x = makeCreature("x", { parent_id: "y" });
    const y = makeCreature("y", { parent_id: "x" });
    expect(ancestryPath([x, y], "x").length).toBeLessThanOrEqual(2);
  });
});

describe("treeEdges", () => {
  it("has one edge per child, siblings sharing a source", () => {
    expect(treeEdges([root, a, b])).toEqual([
      { id: "root->a", source: "root", target: "a" },
      { id: "root->b", source: "root", target: "b" },
    ]);
  });

  it("has no edge for a founder or a creature with an unknown parent", () => {
    expect(treeEdges([root, makeCreature("orphan", { parent_id: "ghost" })])).toEqual([]);
  });
});