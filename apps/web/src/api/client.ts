import type { Guest, HallConfig, Plan, SolveRequest, Weights } from '@vivaha/shared';
import { MockApiClient } from './mock';
import type {
  EventDetails,
  OverrideRequest,
  OverrideResponse,
  PlanStatusResponse,
  PublicSeatResponse,
  StartSolveResponse,
  UpsertGuestsResponse,
  VivahaApiClient,
} from './types';

export const POLL_INTERVAL_MS = 700;
export const MAX_GUESTS_PER_PUT = 400;
export const SERVER_UNREACHABLE_MESSAGE =
  'Could not reach the server. Your plan is saved on this device. Try again';

export class ApiRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly userMessage: string;
  readonly retryable: boolean;

  constructor(opts: {
    statusCode: number;
    code: string;
    message: string;
    userMessage?: string;
    retryable?: boolean;
  }) {
    super(opts.message);
    this.name = 'ApiRequestError';
    this.statusCode = opts.statusCode;
    this.code = opts.code;
    this.retryable = opts.retryable ?? (opts.statusCode === 0 || opts.statusCode === 429 || opts.statusCode >= 500);
    this.userMessage = opts.userMessage ?? (this.retryable ? SERVER_UNREACHABLE_MESSAGE : opts.message);
  }
}

export function mapApiError(err: unknown): ApiRequestError {
  if (err instanceof ApiRequestError) return err;
  return new ApiRequestError({
    statusCode: 0,
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : 'Network error',
    userMessage: SERVER_UNREACHABLE_MESSAGE,
    retryable: true,
  });
}

async function fetchJson<T>(
  fetchImpl: typeof fetch,
  url: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch (err) {
    throw mapApiError(err);
  }

  let body: (T & { error?: { code?: string; message?: string } }) | undefined;
  try {
    body = (await res.json()) as T & { error?: { code?: string; message?: string } };
  } catch {
    body = undefined;
  }

  if (!res.ok) {
    const code = body?.error?.code ?? `HTTP_${res.status}`;
    const message = body?.error?.message ?? `Request failed (${res.status})`;
    const retryable = res.status === 429 || res.status >= 500;
    throw new ApiRequestError({
      statusCode: res.status,
      code,
      message,
      userMessage: retryable ? SERVER_UNREACHABLE_MESSAGE : message,
      retryable,
    });
  }
  return body as T;
}

/** REST client matching PRD 8.6 API Gateway contract (activated when VITE_USE_MOCK=false). */
export class HttpApiClient implements VivahaApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(baseUrl: string, fetchImpl: typeof fetch = fetch) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  createEvent(input: { name: string; demo?: boolean; closedTables?: string[] }): Promise<{ eventId: string }> {
    return fetchJson(this.fetchImpl, `${this.baseUrl}/events`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getEvent(eventId: string): Promise<EventDetails> {
    return fetchJson(this.fetchImpl, `${this.baseUrl}/events/${encodeURIComponent(eventId)}`);
  }

  async upsertGuests(eventId: string, guests: Guest[]): Promise<UpsertGuestsResponse> {
    if (guests.length === 0) return { upserted: 0, rejected: [] };
    let upserted = 0;
    const rejected: UpsertGuestsResponse['rejected'] = [];
    for (let i = 0; i < guests.length; i += MAX_GUESTS_PER_PUT) {
      const chunk = guests.slice(i, i + MAX_GUESTS_PER_PUT);
      const res = await fetchJson<UpsertGuestsResponse>(
        this.fetchImpl,
        `${this.baseUrl}/events/${encodeURIComponent(eventId)}/guests`,
        { method: 'PUT', body: JSON.stringify({ guests: chunk }) },
      );
      upserted += res.upserted;
      rejected.push(...res.rejected);
    }
    return { upserted, rejected };
  }

  patchGuest(eventId: string, guestId: string, patch: Partial<Guest>): Promise<Guest> {
    return fetchJson(
      this.fetchImpl,
      `${this.baseUrl}/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
  }

  startSolve(eventId: string, req: SolveRequest): Promise<StartSolveResponse> {
    return fetchJson(
      this.fetchImpl,
      `${this.baseUrl}/events/${encodeURIComponent(eventId)}/plans`,
      { method: 'POST', body: JSON.stringify(req) },
    );
  }

  getPlanStatus(eventId: string, planId: string): Promise<PlanStatusResponse> {
    return fetchJson(
      this.fetchImpl,
      `${this.baseUrl}/events/${encodeURIComponent(eventId)}/plans/${encodeURIComponent(planId)}`,
    );
  }

  getPlanAssignments(eventId: string, planId: string): Promise<Plan> {
    return fetchJson(
      this.fetchImpl,
      `${this.baseUrl}/events/${encodeURIComponent(eventId)}/plans/${encodeURIComponent(planId)}/assignments`,
    );
  }

  overrideAssignment(
    eventId: string,
    planId: string,
    req: OverrideRequest,
  ): Promise<OverrideResponse> {
    return fetchJson(
      this.fetchImpl,
      `${this.baseUrl}/events/${encodeURIComponent(eventId)}/plans/${encodeURIComponent(planId)}/override`,
      { method: 'POST', body: JSON.stringify(req) },
    );
  }

  getPublicSeat(token: string): Promise<PublicSeatResponse> {
    return fetchJson(this.fetchImpl, `${this.baseUrl}/public/seat/${encodeURIComponent(token)}`);
  }
}

export async function pollPlanStatus(
  client: VivahaApiClient,
  eventId: string,
  planId: string,
  callbacks: { onProgress?: (status: PlanStatusResponse) => void } = {},
  intervalMs = POLL_INTERVAL_MS,
  signal?: AbortSignal,
): Promise<PlanStatusResponse> {
  while (!signal?.aborted) {
    const status = await client.getPlanStatus(eventId, planId);
    if (signal?.aborted) break;
    callbacks.onProgress?.(status);
    if (status.status !== 'RUNNING') {
      return status;
    }
    await new Promise<void>((resolve) => {
      const id = setTimeout(resolve, intervalMs);
      signal?.addEventListener('abort', () => {
        clearTimeout(id);
        resolve();
      }, { once: true });
    });
  }
  throw new DOMException('Polling cancelled', 'AbortError');
}

export interface ApiClientEnv {
  VITE_API_URL?: string;
  VITE_USE_MOCK?: string;
}

export function createApiClient(
  hallConfig: HallConfig,
  weights: Weights,
  env: ApiClientEnv = import.meta.env as ApiClientEnv,
  forceMock?: boolean,
): VivahaApiClient {
  if (forceMock === true) {
    return new MockApiClient({ hallConfig, weights });
  }
  const useMock = forceMock === false ? false : env.VITE_USE_MOCK !== 'false';
  const apiUrl = (env.VITE_API_URL ?? '').trim();
  if (useMock) {
    return new MockApiClient({ hallConfig, weights });
  }
  if (!apiUrl) {
    throw new Error('VITE_API_URL is required when VITE_USE_MOCK=false');
  }
  return new HttpApiClient(apiUrl);
}
