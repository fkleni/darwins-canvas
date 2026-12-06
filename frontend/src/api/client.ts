import type {
  Creature,
  EventsInfo,
  EvolveRequest,
  Lineage,
  LineageSummary,
} from "./types";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ApiError extends Error {
  readonly status: number; // HTTP status; 0 means the server could not be reached
  readonly code: string;
  readonly retryAfter: number | null; // seconds, when the server asked us to wait

  constructor(status: number, code: string, message: string, retryAfter: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const header = response.headers.get("Retry-After");
  const retryAfter = header !== null && Number.isFinite(Number(header)) ? Number(header) : null;
  let code = `http_${response.status}`;
  let message = `The server answered with an error (${response.status}).`;
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null) {
      const fields = body as { code?: unknown; message?: unknown };
      if (typeof fields.code === "string") code = fields.code;
      if (typeof fields.message === "string") message = fields.message;
    }
  } catch {
    // The body was not JSON: keep the generic message.
  }
  return new ApiError(response.status, code, message, retryAfter);
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly sessionId: string;
  private readonly fetchFn: FetchLike;

  // The default is a wrapper, not `fetch` itself: calling fetch as a method of another object
  // ("this.fetchFn(...)") makes browsers throw "Illegal invocation".
  constructor(
    baseUrl: string,
    sessionId: string,
    fetchFn: FetchLike = (input, init) => fetch(input, init),
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.sessionId = sessionId;
    this.fetchFn = fetchFn;
  }

  imageUrl(path: string): string {
    return this.baseUrl + path;
  }

  events(): Promise<EventsInfo> {
    return this.request("/events");
  }

  startLineage(): Promise<Lineage> {
    return this.request("/lineages", { method: "POST" });
  }

  listLineages(): Promise<LineageSummary[]> {
    return this.request("/lineages");
  }

  getLineage(lineageId: string): Promise<Lineage> {
    return this.request(`/lineages/${encodeURIComponent(lineageId)}`);
  }

  evolve(creatureId: string, body: EvolveRequest): Promise<Creature> {
    return this.request(`/creatures/${encodeURIComponent(creatureId)}/evolve`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  retryStory(creatureId: string): Promise<Creature> {
    return this.request(`/creatures/${encodeURIComponent(creatureId)}/story`, { method: "POST" });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { "X-Session-Id": this.sessionId };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await this.fetchFn(this.baseUrl + path, { ...init, headers });
    } catch {
      throw new ApiError(0, "network", "Cannot reach the server. Is the backend running?");
    }
    if (!response.ok) throw await toApiError(response);
    return (await response.json()) as T;
  }
}