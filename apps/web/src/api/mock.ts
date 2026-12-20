import { buildTables, mergeWeights, type Guest, type HallConfig, type Plan, type SolveRequest, type Weights } from '@vivaha/shared';
import { preprocess, validateAssignment } from '@vivaha/solver/browser';
import {
  executeSolverJob,
  type WorkerSolveError,
  type WorkerSolveRequest,
  type WorkerSolveResult,
} from './solver.worker';
import type {
  EventDetails,
  OverrideRequest,
  OverrideResponse,
  PlanStatusResponse,
  PublicSeatResponse,
  RepairSummary,
  StartSolveResponse,
  UpsertGuestsResponse,
  VivahaApiClient,
} from './types';

interface StoredEvent {
  eventId: string;
  name: string;
  closedTables: string[];
  guests: Guest[];
}

interface StoredPlan {
  status: PlanStatusResponse;
  plan?: Plan;
  repairSummary?: RepairSummary;
}

const STAGES: readonly { stage: string; progress: number }[] = [
  { stage: 'Validate', progress: 15 },
  { stage: 'Score seats', progress: 35 },
  { stage: 'Solve', progress: 65 },
  { stage: 'Check', progress: 85 },
  { stage: 'Save', progress: 100 },
];

export interface MockApiOptions {
  hallConfig: HallConfig;
  weights: Weights;
  tickDelayMs?: number;
}

/** In-memory mock implementing VivahaApiClient with Web Worker execution (PRD 8.9, 9.2). */
export class MockApiClient implements VivahaApiClient {
  private readonly hallConfig: HallConfig;
  private readonly weights: Weights;
  private readonly tickDelayMs: number;
  private readonly events = new Map<string, StoredEvent>();
  private readonly plans = new Map<string, StoredPlan>();
  private seq = 1;

  constructor(opts: MockApiOptions) {
    this.hallConfig = opts.hallConfig;
    this.weights = opts.weights;
    this.tickDelayMs = opts.tickDelayMs ?? 90;
  }

  async createEvent(input: { name: string; closedTables?: string[] }): Promise<{ eventId: string }> {
    const eventId = `evt-${this.seq++}`;
    this.events.set(eventId, {
      eventId,
      name: input.name,
      closedTables: input.closedTables ?? [],
      guests: [],
    });
    return { eventId };
  }

  async getEvent(eventId: string): Promise<EventDetails> {
    const ev = this.events.get(eventId);
    if (!ev) throw new Error(`Event ${eventId} not found`);
    return {
      eventId: ev.eventId,
      name: ev.name,
      hallConfig: this.hallConfig,
      weights: this.weights,
      closedTables: [...ev.closedTables],
      guests: ev.guests.map((g) => ({ ...g })),
    };
  }

  setClosedTables(eventId: string, closedTables: string[]): void {
    const ev = this.events.get(eventId);
    if (ev) ev.closedTables = [...closedTables];
  }

  private randomTokenHex(): string {
    const bytes = new Uint8Array(16);
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = (i * 17 + 42) & 0xff;
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async upsertGuests(eventId: string, guests: Guest[]): Promise<UpsertGuestsResponse> {
    const ev = this.events.get(eventId);
    if (!ev) throw new Error(`Event ${eventId} not found`);
    const existingTokens = new Map(ev.guests.map((g) => [g.id, g.shareToken]));
    ev.guests = guests.map((g) => ({
      ...g,
      shareToken: g.shareToken ?? existingTokens.get(g.id) ?? this.randomTokenHex(),
    }));
    return { upserted: guests.length, rejected: [] };
  }

  async patchGuest(eventId: string, guestId: string, patch: Partial<Guest>): Promise<Guest> {
    const ev = this.events.get(eventId);
    if (!ev) throw new Error(`Event ${eventId} not found`);
    const idx = ev.guests.findIndex((g) => g.id === guestId);
    if (idx < 0) throw new Error(`Guest ${guestId} not found`);
    const updated = { ...ev.guests[idx], ...patch, id: guestId };
    ev.guests[idx] = updated;
    return updated;
  }

  async startSolve(eventId: string, req: SolveRequest): Promise<StartSolveResponse> {
    const ev = this.events.get(eventId);
    if (!ev) throw new Error(`Event ${eventId} not found`);
    const planId = `plan-${this.seq++}`;
    const baselinePlan = req.baselinePlanId ? this.plans.get(req.baselinePlanId)?.plan : undefined;

    this.plans.set(planId, {
      status: {
        planId,
        eventId,
        status: 'RUNNING',
        stage: STAGES[0].stage,
        progress: STAGES[0].progress,
      },
    });

    const jobReq: WorkerSolveRequest = {
      requestId: planId,
      mode: req.mode,
      guests: ev.guests.map((g) => ({ ...g })),
      closedTables: [...ev.closedTables],
      hallConfig: this.hallConfig,
      weights: mergeWeights(this.weights, req.weights),
      seed: req.seed ?? 1,
      planId,
      eventId,
      createdAt: new Date().toISOString(),
      baselinePlan,
      delta: req.delta,
      lockedGuestIds: req.lockedGuestIds,
      maxMoves: req.maxMoves,
    };

    void this.runJobAsync(eventId, planId, jobReq);
    return { planId, executionArn: `local-mock:${planId}` };
  }

  async getPlanStatus(_eventId: string, planId: string): Promise<PlanStatusResponse> {
    const rec = this.plans.get(planId);
    if (!rec) throw new Error(`Plan ${planId} not found`);
    return { ...rec.status };
  }

  async getPlanAssignments(_eventId: string, planId: string): Promise<Plan> {
    const rec = this.plans.get(planId);
    if (!rec || !rec.plan) throw new Error(`Plan ${planId} is not finished`);
    return rec.plan;
  }

  async overrideAssignment(
    eventId: string,
    _planId: string,
    req: OverrideRequest,
  ): Promise<OverrideResponse> {
    const ev = this.events.get(eventId);
    const rec = this.plans.get(_planId);
    if (!ev || !rec || !rec.plan) throw new Error('Plan not found for override');

    const nextAssignments = rec.plan.assignments.map((a) =>
      a.guestId === req.guestId
        ? { ...a, tableId: req.tableId, seatIndex: req.seatIndex, manual: true }
        : a,
    );
    const closed = new Set(ev.closedTables);
    const tables = buildTables(this.hallConfig).map((t) => ({ ...t, closed: closed.has(t.id) }));
    const pre = preprocess(ev.guests, tables, this.hallConfig);
    const violations = validateAssignment(pre, nextAssignments);

    const updatedPlan: Plan = {
      ...rec.plan,
      assignments: nextAssignments,
      violations,
      status: violations.length === 0 ? 'SUCCEEDED' : 'FAILED',
    };
    rec.plan = updatedPlan;
    rec.status.status = updatedPlan.status;
    return { plan: updatedPlan, violations };
  }

  async getPublicSeat(token: string): Promise<PublicSeatResponse> {
    for (const ev of this.events.values()) {
      const g = ev.guests.find((x) => x.shareToken === token);
      if (!g) continue;
      for (const rec of [...this.plans.values()].reverse()) {
        const a = rec.plan?.assignments.find((x) => x.guestId === g.id);
        if (a) {
          return {
            guestName: g.name,
            tableId: a.tableId,
            seatIndex: a.seatIndex,
            wheelchair: g.wheelchair,
          };
        }
      }
    }
    throw new Error('Seat link not found');
  }

  private async runJobAsync(eventId: string, planId: string, req: WorkerSolveRequest): Promise<void> {
    const rec = this.plans.get(planId);
    if (!rec) return;

    try {
      const workerPromise = this.dispatchWorker(req);
      for (const step of STAGES.slice(1, 4)) {
        await new Promise((r) => setTimeout(r, this.tickDelayMs));
        rec.status = { ...rec.status, stage: step.stage, progress: step.progress };
      }
      const res = await workerPromise;
      await new Promise((r) => setTimeout(r, this.tickDelayMs));

      if (!res.ok) {
        rec.status = { ...rec.status, status: 'FAILED', error: res.error };
        return;
      }

      if (res.guestsAfterDelta && res.plan.status !== 'INFEASIBLE') {
        const ev = this.events.get(eventId);
        if (ev) ev.guests = res.guestsAfterDelta;
      }

      rec.plan = res.plan;
      rec.repairSummary = res.repairSummary;
      rec.status = {
        planId,
        eventId,
        status: res.plan.status,
        stage: 'Save',
        progress: 100,
        stats: res.plan.stats,
        score: res.plan.score,
        scarcity: res.plan.scarcity,
        infeasibleReasons: res.plan.infeasibleReasons,
        repairSummary: res.repairSummary,
      };
    } catch (err) {
      rec.status = {
        ...rec.status,
        status: 'FAILED',
        error: err instanceof Error ? err.message : 'Solve error',
      };
    }
  }

  private dispatchWorker(req: WorkerSolveRequest): Promise<WorkerSolveResult | WorkerSolveError> {
    if (typeof Worker !== 'undefined') {
      return new Promise((resolve) => {
        const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = (ev: MessageEvent<WorkerSolveResult | WorkerSolveError>) => {
          worker.terminate();
          resolve(ev.data);
        };
        worker.onerror = (err) => {
          worker.terminate();
          resolve({ requestId: req.requestId, ok: false, error: err.message || 'Worker error' });
        };
        worker.postMessage(req);
      });
    }
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(executeSolverJob(req));
      }, this.tickDelayMs);
    });
  }
}
