import { useEffect, useState } from "react";
import { remainingSeconds } from "./feedback";

/** Whole seconds left until `until` (a Date.now() time), refreshed four times a second. */
export function useRemainingSeconds(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return;
    const immediate = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(timer);
    };
  }, [until]);
  return until === null ? 0 : remainingSeconds(until, now);
}