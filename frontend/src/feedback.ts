import { ApiError } from "./api/client";

export const MAX_COUNTDOWN_SECONDS = 120;
export const STORY_PENDING_NOTICE =
  "The archivist could not write this specimen's story. You can ask again from its card.";

/** "5s", "2 min", "6 h": a waiting time a person can read. */
export function formatWait(seconds: number): string {
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min`;
  return `${Math.ceil(seconds / 3600)} h`;
}

/** Seconds to count down on screen. Only for a short rate limit; null for everything else. */
export function cooldownSeconds(error: unknown): number | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status !== 429 || error.code !== "rate_limited") return null;
  if (error.retryAfter === null || error.retryAfter > MAX_COUNTDOWN_SECONDS) return null;
  return error.retryAfter;
}

/** The text of a notice. A short rate limit gets a live countdown instead of a "try again in". */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const counting = cooldownSeconds(error) !== null;
    if (error.retryAfter !== null && !counting) {
      return `${error.message} (try again in ${formatWait(error.retryAfter)})`;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Whole seconds left until `until` (both in milliseconds), never below zero. */
export function remainingSeconds(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}