import { describe, expect, it } from "vitest";
import type { Lineage, LineageSummary } from "./api/types";
import { initialSelection, openOrStartLineage, evolveBlockedReason, type LineageSource } from "./game";
import { makeCreature, makeLineage } from "./test-data";

function makeSource(existing: LineageSummary[], lineages: Lineage[], started: Lineage) {
  const calls: string[] = [];
  const source: LineageSource = {
    listLineages: async () => {
      calls.push("list");
      return existing;
    },
    getLineage: async (id) => {
      calls.push(`get ${id}`);
      const found = lineages.find((lineage) => lineage.id === id);
      if (found === undefined) throw new Error(`unknown lineage ${id}`);
      return found;
    },
    startLineage: async () => {
      calls.push("start");
      return started;
    },
  };
  return { source, calls };
}

const fresh = makeLineage("fresh", makeCreature("root"));

describe("openOrStartLineage", () => {
  it("starts the first lineage when the player has none", async () => {
    const { source, calls } = makeSource([], [], fresh);
    expect(await openOrStartLineage(source)).toBe(fresh);
    expect(calls).toEqual(["list", "start"]);
  });

  it("opens the newest existing lineage instead of starting another", async () => {
    const newest = makeLineage("new", makeCreature("a"));
    const oldest = makeLineage("old", makeCreature("b"));
    const { source, calls } = makeSource(
      [
        { id: "new", species_id: "human" },
        { id: "old", species_id: "human" },
      ],
      [oldest, newest],
      fresh,
    );
    expect(await openOrStartLineage(source)).toBe(newest);
    expect(calls).toEqual(["list", "get new"]);
  });

  it("passes on a failure to list", async () => {
    const source: LineageSource = {
      listLineages: async () => {
        throw new Error("offline");
      },
      getLineage: async () => fresh,
      startLineage: async () => fresh,
    };
    await expect(openOrStartLineage(source)).rejects.toThrow("offline");
  });
});

describe("initialSelection", () => {
  it("picks the most recently created creature", () => {
    const lineage = makeLineage("l", makeCreature("root"), makeCreature("child"), makeCreature("grandchild"));
    expect(initialSelection(lineage).id).toBe("grandchild");
  });

  it("picks the founder of a brand new lineage", () => {
    expect(initialSelection(fresh).id).toBe("root");
  });

  it("refuses a lineage with no creatures", () => {
    expect(() => initialSelection(makeLineage("empty"))).toThrow();
  });
});

describe("evolveBlockedReason", () => {
  it("allows a living creature", () => {
    expect(evolveBlockedReason(makeCreature("a"))).toBeNull();
  });

  it("blocks an extinct creature", () => {
    expect(evolveBlockedReason(makeCreature("a", { status: "extinct" }))).toMatch(/died out/);
  });

  it("blocks a creature that waits for its story", () => {
    expect(evolveBlockedReason(makeCreature("a", { story_pending: true }))).toMatch(/story/);
  });
});