import { useCallback, useEffect, useState } from "react";
import type { ApiClient } from "./api/client";
import type { EventsInfo } from "./api/types";
import { describeError } from "./feedback";

/** The presets and slider ranges. `info` is null until they arrive, `error` if they cannot. */
export function useEventsInfo(client: ApiClient) {
  const [info, setInfo] = useState<EventsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    client.events().then(
      (value) => {
        if (cancelled) return;
        setInfo(value);
        setError(null);
      },
      (failure: unknown) => {
        if (!cancelled) setError(describeError(failure));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  return { info, error, reload };
}