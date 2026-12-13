import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClient } from "./api/client";
import type { EvolveRequest, Lineage } from "./api/types";
import { cooldownSeconds, describeError, STORY_PENDING_NOTICE } from "./feedback";
import { appendCreature, initialSelection, openOrStartLineage, replaceCreature } from "./game";

export type LineageState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; lineage: Lineage; selectedId: string };

export type Activity = "starting" | "evolving" | "narrating";

export interface Notice {
  text: string;
  tone: "error" | "info";
}

function ready(lineage: Lineage): LineageState {
  return { phase: "ready", lineage, selectedId: initialSelection(lineage).id };
}

export function useLineage(client: ApiClient) {
  const [state, setState] = useState<LineageState>({ phase: "loading" });
  const [activity, setActivity] = useState<Activity | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const shared = useRef<{ attempt: number; promise: Promise<Lineage> } | null>(null);
  const working = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // In development React runs every effect twice. Both runs share ONE request,
    // otherwise a first-time player would get two lineages.
    let current = shared.current;
    if (current === null || current.attempt !== attempt) {
      current = { attempt, promise: openOrStartLineage(client) };
      shared.current = current;
    }
    current.promise.then(
      (lineage) => {
        if (!cancelled) setState(ready(lineage));
      },
      (error: unknown) => {
        if (!cancelled) setState({ phase: "error", message: describeError(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, attempt]);

  const retry = useCallback(() => {
    setState({ phase: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  // Runs one action at a time. The ref is a lock that works instantly, unlike state, which
  // only changes on the next render (two quick clicks would both slip through).
  const run = useCallback(async (kind: Activity, work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setActivity(kind);
    try {
      await work();
    } catch (error) {
      setNotice({ text: describeError(error), tone: "error" });
      const wait = cooldownSeconds(error);
      if (wait !== null) setCooldownUntil(Date.now() + wait * 1000);
    } finally {
      working.current = false;
      setActivity(null);
    }
  }, []);

  const startNew = useCallback(
    () =>
      run("starting", async () => {
        setState(ready(await client.startLineage()));
        setNotice(null);
      }),
    [client, run],
  );

  const evolve = useCallback(
    (creatureId: string, request: EvolveRequest) =>
      run("evolving", async () => {
        const child = await client.evolve(creatureId, request);
        setState((previous) =>
          previous.phase === "ready"
            ? { phase: "ready", lineage: appendCreature(previous.lineage, child), selectedId: child.id }
            : previous,
        );
        if (child.story_pending) setNotice({ text: STORY_PENDING_NOTICE, tone: "info" });
      }),
    [client, run],
  );

  const retryStory = useCallback(
    (creatureId: string) =>
      run("narrating", async () => {
        const creature = await client.retryStory(creatureId);
        setState((previous) =>
          previous.phase === "ready"
            ? { ...previous, lineage: replaceCreature(previous.lineage, creature) }
            : previous,
        );
        setNotice((previous) => (previous?.tone === "info" ? null : previous));
      }),
    [client, run],
  );

  const select = useCallback((creatureId: string) => {
    setState((previous) =>
      previous.phase === "ready" ? { ...previous, selectedId: creatureId } : previous,
    );
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return {
    state, activity, notice, cooldownUntil,
    startNew, evolve, retryStory, select, retry, dismissNotice,
  };
}