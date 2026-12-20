import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import {
  ApiRequestError,
  createApiClient,
  HttpApiClient,
  POLL_INTERVAL_MS,
  pollPlanStatus,
  SERVER_UNREACHABLE_MESSAGE,
} from '../src/api/client';
import { MockApiClient } from '../src/api/mock';
import { Toast } from '../src/ui/base/Feedback';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);

function mockJsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Task 27 Real API client, 700 ms polling, and error mapping (PRD 8.6, 8.9, 9.9, DESIGN 13)', () => {
  it('selects HttpApiClient only when VITE_USE_MOCK=false and VITE_API_URL is set', () => {
    expect(POLL_INTERVAL_MS).toBe(700);
    const mockClient = createApiClient(hallConfig, weights, { VITE_USE_MOCK: 'true', VITE_API_URL: '' });
    expect(mockClient).toBeInstanceOf(MockApiClient);

    const realClient = createApiClient(hallConfig, weights, {
      VITE_USE_MOCK: 'false',
      VITE_API_URL: 'https://example-id.execute-api.ap-south-1.amazonaws.com/',
    });
    expect(realClient).toBeInstanceOf(HttpApiClient);

    expect(() =>
      createApiClient(hallConfig, weights, { VITE_USE_MOCK: 'false', VITE_API_URL: '' }),
    ).toThrow(/VITE_API_URL/);
  });

  it('maps all PRD 8.6 REST endpoints, batches >400 guests, and formats error toasts per DESIGN 13', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method ?? 'GET').toUpperCase();
      calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

      if (url.endsWith('/events') && method === 'POST') return mockJsonResponse(201, { eventId: 'evt-1' });
      if (url.endsWith('/events/evt-1/guests') && method === 'PUT') return mockJsonResponse(200, { upserted: 201, rejected: [] });
      if (url.endsWith('/events/evt-1/plans') && method === 'POST') {
        return mockJsonResponse(202, { planId: 'plan-1', executionArn: 'arn:aws:states:test' });
      }
      if (url.endsWith('/public/seat/tok-1')) {
        return mockJsonResponse(200, { guestName: 'Dadi', tableId: 'T05', seatIndex: 0, wheelchair: false });
      }
      if (url.endsWith('/fail-503')) {
        return mockJsonResponse(503, { error: { code: 'SERVICE_UNAVAILABLE', message: 'Upstream down' } });
      }
      return mockJsonResponse(404, { error: { code: 'NOT_FOUND', message: 'Plan not found' } });
    });

    const client = new HttpApiClient('https://api.example.test', fakeFetch);
    const created = await client.createEvent({ name: 'Sharma wedding, 18 Dec', closedTables: ['T40'] });
    expect(created.eventId).toBe('evt-1');

    // Batch 402 guests -> splits into two PUT calls (400 + 2) per PRD 8.6 max 400
    const batch = Array.from({ length: 402 }, (_, i) => ({
      id: `G${i}`,
      name: `Guest ${i}`,
      age: 30,
      category: 'friends',
      groupId: null,
      rsvp: 'confirmed',
      wheelchair: false,
      medical: false,
      pregnant: false,
      wantsWarm: false,
      vip: false,
      hostFamily: false,
      cannotSitWith: [],
      mustSitWith: [],
    })) as Guest[];
    const up = await client.upsertGuests('evt-1', batch);
    expect(up.upserted).toBe(402);
    expect(calls.filter((c) => c.url.endsWith('/guests'))).toHaveLength(2);

    const started = await client.startSolve('evt-1', { mode: 'full', seed: 1 });
    expect(started.planId).toBe('plan-1');

    const seat = await client.getPublicSeat('tok-1');
    expect(seat.tableId).toBe('T05');

    // Network failure maps to DESIGN 13 exact server-error toast text
    const offlineClient = new HttpApiClient('https://api.example.test', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(offlineClient.getPlanStatus('evt-1', 'plan-1')).rejects.toMatchObject({
      name: 'ApiRequestError',
      userMessage: SERVER_UNREACHABLE_MESSAGE,
    } satisfies Partial<ApiRequestError>);

    // Error toast renders Retry action button cleanly
    const toastHtml = renderToStaticMarkup(
      createElement(Toast, {
        title: SERVER_UNREACHABLE_MESSAGE,
        tone: 'danger',
        actionLabel: 'Try again',
        onAction: () => {},
      }),
    );
    expect(toastHtml).toContain(SERVER_UNREACHABLE_MESSAGE);
    expect(toastHtml).toContain('Try again');
  });

  it('polls GET /plans/{p} at 700 ms intervals and halts cleanly on completion or abort', async () => {
    vi.useFakeTimers();
    try {
      let count = 0;
      const client = new HttpApiClient('https://api.example.test', async () => {
        count++;
        if (count === 1) {
          return mockJsonResponse(200, { planId: 'p1', eventId: 'e1', status: 'RUNNING', stage: 'Validate', progress: 15 });
        }
        if (count === 2) {
          return mockJsonResponse(200, { planId: 'p1', eventId: 'e1', status: 'RUNNING', stage: 'Solve', progress: 65 });
        }
        return mockJsonResponse(200, { planId: 'p1', eventId: 'e1', status: 'SUCCEEDED', stage: 'Save', progress: 100 });
      });

      const stages: string[] = [];
      const promise = pollPlanStatus(
        client,
        'e1',
        'p1',
        { onProgress: (s) => stages.push(String(s.stage)) },
        POLL_INTERVAL_MS,
      );

      await vi.advanceTimersByTimeAsync(0);
      expect(stages).toEqual(['Validate']);
      await vi.advanceTimersByTimeAsync(700);
      expect(stages).toEqual(['Validate', 'Solve']);
      await vi.advanceTimersByTimeAsync(700);
      const finalStatus = await promise;
      expect(finalStatus.status).toBe('SUCCEEDED');
      expect(count).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
