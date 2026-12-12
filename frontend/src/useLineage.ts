import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type ApiClient } from "./api/client";
import type { EvolveRequest, Lineage } from "./api/types";
import { initialSelection, openOrStartLineage } from "./game";

export type LineageState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; lineage: Lineage; selectedId: string };

function describe(error: unknown): string {
  if (error instanceof ApiError && error.retryAfter !== null) {
    return `${error.message} (try again in ${error.retryAfter}s)`;
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

function ready(lineage: Lineage): LineageState {
  return { phase: "ready", lineage, selectedId: initialSelection(lineage).id };
}

export function useLineage(client: ApiClient) {
  const [state, setState] = useState<LineageState>({ phase: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const shared = useRef<{ attempt: number; promise: Promise<Lineage> } | null>(null);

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
        if (!cancelled) setState({ phase: "error", message: describe(error) });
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

  const startNew = useCallback(async () => {
    setBusy(true);
    try {
      setState(ready(await client.startLineage()));
    } catch (error) {
      setNotice(describe(error));
    } finally {
      setBusy(false);
    }
  }, [client]);

  const select = useCallback((creatureId: string) => {
    setState((previous) =>
      previous.phase === "ready" ? { ...previous, selectedId: creatureId } : previous,
    );
  }, []);

  const evolve = useCallback(
    async (creatureId: string, request: EvolveRequest) => {
      setBusy(true);
      try {
        const child = await client.evolve(creatureId, request);
        setState((previous) =>
          previous.phase === "ready"
            ? {
                phase: "ready",
                lineage: { ...previous.lineage, creatures: [...previous.lineage.creatures, child] },
                selectedId: child.id,
              }
            : previous,
        );
      } catch (error) {
        setNotice(describe(error));
      } finally {
        setBusy(false);
      }
    },
    [client],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  return { state, busy, notice, startNew, select, retry, dismissNotice, evolve }; 
}