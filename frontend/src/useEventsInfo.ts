import { useEffect, useState } from "react";
import type { ApiClient } from "./api/client";
import type { EventsInfo } from "./api/types";

/** The presets and slider ranges, loaded once. null until they arrive. */
export function useEventsInfo(client: ApiClient): EventsInfo | null {
  const [info, setInfo] = useState<EventsInfo | null>(null);
  useEffect(() => {
    let cancelled = false;
    client.events().then(
      (value) => {
        if (!cancelled) setInfo(value);
      },
      () => {
        // The card works without units; step 6 adds a proper error display.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client]);
  return info;
}