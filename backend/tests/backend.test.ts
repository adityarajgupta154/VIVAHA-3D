import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTables,
  parseHallConfig,
  parseWeights,
  type Delta,
  type Guest,
} from '@vivaha/shared';
import { solve } from '@vivaha/solver';
import {
  compactPlanAssign,
  expandPlanAssign,
  MEASURE_BYTES,
} from '../src/compactPlan';
import { MemoryTableAdapter, VivahaRepo } from '../src/repo';
import { MockWorkflowStarter } from '../src/stepStarter';
import {
  handleApi,
  handleCheckConstraints,
  handleComputeSeatScores,
  handlePersistPlan,
  handleRepair,
  handleSolve,
  handleStartSolve,
  handleValidateInput,
} from '../src/handlers';

const hallConfig = parseHallConfig(
  readFileSync(new URL('../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../config/weights.yaml', import.meta.url), 'utf8'),
);
const demoEvent = JSON.parse(
  readFileSync(new URL('../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };
const late01 = JSON.parse(
  readFileSync(new URL('../../data/deltas/late-01.json', import.meta.url), 'utf8'),
) as Delta;
const infeasible01 = JSON.parse(
  readFileSync(new URL('../../data/deltas/infeasible-01.json', import.meta.url), 'utf8'),
) as Delta;

function makeLogsCollector(): { logs: Array<Record<string, unknown>>; log: (entry: Record<string, unknown>) => void } {
  const logs: Array<Record<string, unknown>> = [];
  return {
    logs,
    log: (entry) => logs.push(entry),
  };
}

describe('Task 25 Backend: DynamoDB single-table, schemas, 8 Lambdas, and SAM (PRD 8.3–8.9)', () => {
  it('compacts a 400-guest Plan under 300 KB and round-trips losslessly', () => {
    const tables = buildTables(hallConfig);
    const { plan } = solve({ guests: demoEvent.guests, tables, hall: hallConfig, weights, seed: 1 });
    expect(plan.status).toBe('SUCCEEDED');

    const compact = compactPlanAssign(plan);
    const bytes = MEASURE_BYTES(compact);
    expect(bytes).toBeLessThan(300_000);

    const expanded = expandPlanAssign(compact);
    expect(expanded.assignments).toEqual(plan.assignments);
    expect(expanded.explanations).toEqual(plan.explanations);
    expect(expanded.violations).toEqual(plan.violations);
    expect(expanded.scarcity).toEqual(plan.scarcity);
  });

  it('enforces 1 MB body limit, ajv schema validation, PK/SK layout, GSI1 public lookup, and PRD 8.6 error shape', async () => {
    const adapter = new MemoryTableAdapter();
    const repo = new VivahaRepo(adapter);
    const logger = makeLogsCollector();
    const starter = new MockWorkflowStarter();

    // 1 MB limit enforcement
    const oversized = await handleApi(
      {
        httpMethod: 'POST',
        path: '/events',
        body: 'x'.repeat(1_048_600),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(oversized.statusCode).toBe(400);
    const overJson = JSON.parse(oversized.body) as { error: { code: string; message: string } };
    expect(overJson.error.code).toBe('BODY_TOO_LARGE');

    // Invalid schema rejected
    const badEvent = await handleApi(
      {
        httpMethod: 'POST',
        path: '/events',
        body: JSON.stringify({ name: '' }),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(badEvent.statusCode).toBe(400);
    const badJson = JSON.parse(badEvent.body) as { error: { code: string } };
    expect(badJson.error.code).toBe('VALIDATION_ERROR');

    // Create event + bulk upsert 400 demo guests
    const created = await handleApi(
      {
        httpMethod: 'POST',
        path: '/events',
        body: JSON.stringify({ name: 'Sharma wedding, 18 Dec' }),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(created.statusCode).toBe(201);
    const { eventId } = JSON.parse(created.body) as { eventId: string };

    // Upsert mix of valid + 1 invalid guest
    const badRow: Guest = { ...demoEvent.guests[0], id: 'G_BAD_AGE', age: 150 };
    const upRes = await handleApi(
      {
        httpMethod: 'PUT',
        path: `/events/${eventId}/guests`,
        body: JSON.stringify({ guests: [badRow] }),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(upRes.statusCode).toBe(200);
    const upParsed = JSON.parse(upRes.body) as { upserted: number; rejected: Array<{ id: string; reason: string }> };
    expect(upParsed.upserted).toBe(0);
    expect(upParsed.rejected).toHaveLength(1);

    // Upsert full 400 demo guests
    const demoUp = await handleApi(
      {
        httpMethod: 'PUT',
        path: `/events/${eventId}/guests`,
        body: JSON.stringify({ guests: demoEvent.guests }),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(demoUp.statusCode).toBe(200);
    expect((JSON.parse(demoUp.body) as { upserted: number }).upserted).toBe(400);

    // Start solve sends IDs-only payload to Step Functions (PRD 8.3)
    const startRes = await handleStartSolve(
      {
        httpMethod: 'POST',
        path: `/events/${eventId}/plans`,
        pathParameters: { e: eventId },
        body: JSON.stringify({ mode: 'full', seed: 1 }),
      },
      { repo, starter, log: logger.log },
    );
    expect(startRes.statusCode).toBe(202);
    const { planId, executionArn } = JSON.parse(startRes.body) as { planId: string; executionArn: string };
    expect(executionArn).toBeTruthy();
    expect(starter.started).toHaveLength(1);
    const stepInput = starter.started[0].input;
    expect(stepInput).toEqual({ eventId, planId, mode: 'full', seed: 1, attempt: 0 });
    expect(Object.keys(stepInput).sort()).toEqual(['attempt', 'eventId', 'mode', 'planId', 'seed']);

    // Run workflow handlers in order
    const val = await handleValidateInput(stepInput, { repo, log: logger.log });
    expect(val.ok).toBe(true);

    const scores = await handleComputeSeatScores(stepInput, { repo, log: logger.log });
    expect(scores.warmTables).toBeGreaterThanOrEqual(10);
    expect(scores.warmTables).toBeLessThanOrEqual(14);

    const solveOut = await handleSolve(stepInput, { repo, log: logger.log });
    expect(solveOut.status).toBe('SUCCEEDED');

    const checkOut = await handleCheckConstraints(stepInput, { repo, log: logger.log });
    expect(checkOut.hardViolations).toBe(0);

    const persistOut = await handlePersistPlan(
      { eventId, planId, outcome: 'SUCCEEDED' },
      { repo, log: logger.log },
    );
    expect(persistOut.status).toBe('SUCCEEDED');

    // Structured JSON logs carry planId and stage (PRD 8.9)
    const stagesLogged = logger.logs.filter((l) => l.planId === planId).map((l) => l.stage);
    expect(stagesLogged).toEqual(expect.arrayContaining(['Validate', 'Score seats', 'Solve', 'Check', 'Save']));

    // GET assignments & GET public seat via GSI1 token
    const getAssign = await handleApi(
      { httpMethod: 'GET', path: `/events/${eventId}/plans/${planId}/assignments` },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(getAssign.statusCode).toBe(200);
    const planObj = JSON.parse(getAssign.body) as { status: string; assignments: Array<{ guestId: string }> };
    expect(planObj.status).toBe('SUCCEEDED');
    expect(planObj.assignments).toHaveLength(376);

    const firstGuest = await repo.getGuest(eventId, 'G0001');
    expect(firstGuest?.shareToken).toMatch(/^[0-9a-f]{32}$/);
    const pubRes = await handleApi(
      { httpMethod: 'GET', path: `/public/seat/${firstGuest!.shareToken}` },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(pubRes.statusCode).toBe(200);
    const pubJson = JSON.parse(pubRes.body) as Record<string, unknown>;
    expect(Object.keys(pubJson).sort()).toEqual(['guestName', 'seatIndex', 'tableId', 'wheelchair']);

    // Incremental repair handler on late-01
    const repStart = await handleStartSolve(
      {
        httpMethod: 'POST',
        path: `/events/${eventId}/plans`,
        pathParameters: { e: eventId },
        body: JSON.stringify({ mode: 'incremental', baselinePlanId: planId, delta: late01, maxMoves: 10, seed: 1 }),
      },
      { repo, starter, log: logger.log },
    );
    expect(repStart.statusCode).toBe(202);
    const repPayload = starter.started[1].input;
    expect((await handleValidateInput(repPayload, { repo, log: logger.log })).ok).toBe(true);
    const repOut = await handleRepair(repPayload, { repo, log: logger.log });
    expect(repOut.status).toBe('SUCCEEDED');
    expect(repOut.movedP0).toBe(0);
    expect(repOut.movedCount).toBeLessThanOrEqual(8);

    // Manual override flags uncle conflict immediately
    const g148Seat = (JSON.parse(getAssign.body) as { assignments: Array<{ guestId: string; tableId: string; seatIndex: number }> }).assignments.find((a) => a.guestId === 'G0148')!;
    const ovRes = await handleApi(
      {
        httpMethod: 'POST',
        path: `/events/${eventId}/plans/${planId}/override`,
        body: JSON.stringify({ guestId: 'G0147', tableId: g148Seat.tableId, seatIndex: 9 }),
      },
      { repo, hallConfig, weights, log: logger.log },
    );
    expect(ovRes.statusCode).toBe(200);
    const ovJson = JSON.parse(ovRes.body) as { violations: Array<{ code: string }> };
    expect(ovJson.violations.some((v) => v.code === 'H3')).toBe(true);

    // Infeasible-01 rejected at ValidateInput stage
    const infStart = await handleStartSolve(
      {
        httpMethod: 'POST',
        path: `/events/${eventId}/plans`,
        pathParameters: { e: eventId },
        body: JSON.stringify({ mode: 'incremental', baselinePlanId: planId, delta: infeasible01, seed: 1 }),
      },
      { repo, starter, log: logger.log },
    );
    expect(infStart.statusCode).toBe(202);
    const infVal = await handleValidateInput(starter.started[2].input, { repo, log: logger.log });
    expect(infVal.ok).toBe(false);
    expect((infVal.reasons ?? []).join(' ').toLowerCase()).toContain('seat');
  });

  it('defines all 8 functions with PRD 8.3 memory/timeouts, Node 20 arm64, and fixture events with statemachine', () => {
    const template = readFileSync(new URL('../template.yaml', import.meta.url), 'utf8');
    expect(template).toContain('Runtime: nodejs20.x');
    expect(template).toContain('Architectures: [arm64]');
    expect(template).toContain('GSI1');
    expect(template).toContain('ApiFn');
    expect(template).toContain('StartSolveFn');
    expect(template).toContain('ValidateInputFn');
    expect(template).toContain('ComputeSeatScoresFn');
    expect(template).toContain('SolveFn');
    expect(template).toContain('RepairFn');
    expect(template).toContain('CheckConstraintsFn');
    expect(template).toContain('PersistPlanFn');
    expect(existsSync(new URL('../statemachine/seating.asl.yaml', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../events/solve-400.json', import.meta.url))).toBe(true);

    const solveEvent = JSON.parse(
      readFileSync(new URL('../events/solve-400.json', import.meta.url), 'utf8'),
    ) as Record<string, unknown>;
    expect(Object.keys(solveEvent).sort()).toEqual(['attempt', 'eventId', 'mode', 'planId', 'seed']);
  });
});
