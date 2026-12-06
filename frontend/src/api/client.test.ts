import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient, ApiError, type FetchLike } from "./client";

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// Plays prepared answers in order and remembers every call (like the Python stubs).
function fakeFetch(...answers: Array<Response | Error>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchFn: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (next === undefined) throw new Error("fakeFetch ran out of answers");
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetchFn, calls };
}

function headersOf(call: { init: RequestInit }): Record<string, string> {
  return call.init.headers as Record<string, string>;
}

afterEach(() => vi.unstubAllGlobals());

describe("ApiClient", () => {
  it("sends the session id and parses the answer", async () => {
    const { fetchFn, calls } = fakeFetch(json({ presets: [], parameters: [] }));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    expect(await client.events()).toEqual({ presets: [], parameters: [] });
    expect(calls[0].url).toBe("http://api.test/events");
    expect(headersOf(calls[0])["X-Session-Id"]).toBe("session-12345");
  });

  it("starts a lineage with a POST and no body", async () => {
    const { fetchFn, calls } = fakeFetch(json({ id: "l1", species_id: "human", creatures: [] }, 201));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    await client.startLineage();
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeUndefined();
    expect(headersOf(calls[0])["Content-Type"]).toBeUndefined();
  });

  it("sends the event as a JSON body", async () => {
    const { fetchFn, calls } = fakeFetch(json({ id: "c2" }, 201));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    await client.evolve("c1", { event_id: "ice_age" });
    expect(calls[0].url).toBe("http://api.test/creatures/c1/evolve");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ event_id: "ice_age" });
    expect(headersOf(calls[0])["Content-Type"]).toBe("application/json");
  });

  it("sends slider values too", async () => {
    const { fetchFn, calls } = fakeFetch(json({ id: "c2" }, 201));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    await client.evolve("c1", { values: { gravity: 2 } });
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ values: { gravity: 2 } });
  });

  it("turns an error body into an ApiError", async () => {
    const { fetchFn } = fakeFetch(json({ code: "extinct", message: "It is extinct." }, 409));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    const error = await client.retryStory("c1").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "extinct", message: "It is extinct.", retryAfter: null });
  });

  it("reads the Retry-After header", async () => {
    const { fetchFn } = fakeFetch(
      json({ code: "rate_limited", message: "Slow down." }, 429, { "Retry-After": "12" }),
    );
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    const error = await client.evolve("c1", { event_id: "ice_age" }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 429, code: "rate_limited", retryAfter: 12 });
  });

  it("copes with an error that is not JSON", async () => {
    const { fetchFn } = fakeFetch(new Response("<html>oops</html>", { status: 502 }));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    const error = await client.events().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 502, code: "http_502" });
  });

  it("reports an unreachable server as a network error", async () => {
    const { fetchFn } = fakeFetch(new TypeError("Failed to fetch"));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    const error = await client.events().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 0, code: "network" });
  });

  it("builds image addresses and ignores a trailing slash in the base address", () => {
    const client = new ApiClient("http://api.test///", "session-12345", fakeFetch().fetchFn);
    expect(client.imageUrl("/images/base.webp")).toBe("http://api.test/images/base.webp");
  });

  it("encodes ids placed in a path", async () => {
    const { fetchFn, calls } = fakeFetch(json({}));
    const client = new ApiClient("http://api.test", "session-12345", fetchFn);
    await client.getLineage("a/b c");
    expect(calls[0].url).toBe("http://api.test/lineages/a%2Fb%20c");
  });

  it("uses the browser's fetch by default, looked up at call time", async () => {
    const client = new ApiClient("http://api.test", "session-12345");
    const stub = vi.fn(async () => json({ presets: [], parameters: [] }));
    vi.stubGlobal("fetch", stub);
    await client.events();
    expect(stub).toHaveBeenCalledTimes(1);
  });
});