import { describe, expect, it } from "vitest";
import { ApiError } from "./api/client";
import { cooldownSeconds, describeError, formatWait, remainingSeconds } from "./feedback";

const apiError = (status: number, code: string, retryAfter: number | null = null) =>
  new ApiError(status, code, "The message.", retryAfter);

describe("formatWait", () => {
  it("uses seconds under a minute", () => expect(formatWait(5)).toBe("5s"));
  it("rounds fractions up", () => expect(formatWait(4.2)).toBe("5s"));
  it("uses minutes under an hour", () => expect(formatWait(90)).toBe("2 min"));
  it("uses hours beyond that", () => {
    expect(formatWait(3600)).toBe("1 h");
    expect(formatWait(21600)).toBe("6 h");
  });
});

describe("cooldownSeconds", () => {
  it("counts down a short rate limit", () => {
    expect(cooldownSeconds(apiError(429, "rate_limited", 12))).toBe(12);
  });
  it("does not count down a wait longer than two minutes", () => {
    expect(cooldownSeconds(apiError(429, "rate_limited", 500))).toBeNull();
  });
  it("does not count down the daily budget", () => {
    expect(cooldownSeconds(apiError(429, "daily_budget_exhausted", 60))).toBeNull();
  });
  it("does not count down an unavailable story teller", () => {
    expect(cooldownSeconds(apiError(503, "narration_unavailable", 30))).toBeNull();
  });
  it("needs a Retry-After", () => {
    expect(cooldownSeconds(apiError(429, "rate_limited"))).toBeNull();
  });
  it("ignores errors that are not API errors", () => {
    expect(cooldownSeconds(new Error("boom"))).toBeNull();
  });
});

describe("describeError", () => {
  it("leaves a counted-down rate limit to the countdown", () => {
    expect(describeError(apiError(429, "rate_limited", 12))).toBe("The message.");
  });
  it("adds a readable wait to a long one", () => {
    expect(describeError(apiError(429, "daily_budget_exhausted", 21600))).toBe(
      "The message. (try again in 6 h)",
    );
  });
  it("adds the wait to an unavailable story teller", () => {
    expect(describeError(apiError(503, "narration_unavailable", 30))).toBe(
      "The message. (try again in 30s)",
    );
  });
  it("shows an error without a wait as it is", () => {
    expect(describeError(apiError(409, "extinct"))).toBe("The message.");
  });
  it("shows a plain error's message", () => {
    expect(describeError(new Error("Offline."))).toBe("Offline.");
  });
  it("copes with anything else", () => {
    expect(describeError("what")).toBe("Something went wrong.");
  });
});

describe("remainingSeconds", () => {
  it("rounds up to whole seconds", () => expect(remainingSeconds(11500, 10000)).toBe(2));
  it("is exact on a whole second", () => expect(remainingSeconds(11000, 10000)).toBe(1));
  it("is zero when the time has come", () => expect(remainingSeconds(10000, 10000)).toBe(0));
  it("never goes negative", () => expect(remainingSeconds(5000, 10000)).toBe(0));
});