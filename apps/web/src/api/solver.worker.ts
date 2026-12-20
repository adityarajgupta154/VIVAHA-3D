import { buildTables, type Delta, type Guest, type HallConfig, type Plan, type Weights } from '@vivaha/shared';
import { applyDeltaToGuests, repair, solve } from '@vivaha/solver/browser';
import type { RepairSummary } from './types';

export interface WorkerSolveRequest {
  requestId: string;
  mode: 'full' | 'incremental';
  guests: Guest[];
  closedTables: string[];
  hallConfig: HallConfig;
  weights: Weights;
  seed: number;
  planId: string;
  eventId: string;
  createdAt: string;
  baselinePlan?: Plan;
  delta?: Delta;
  lockedGuestIds?: string[];
  maxMoves?: number;
}

export interface WorkerSolveResult {
  requestId: string;
  ok: true;
  plan: Plan;
  guestsAfterDelta?: Guest[];
  repairSummary?: RepairSummary;
}

export interface WorkerSolveError {
  requestId: string;
  ok: false;
  error: string;
}

export function executeSolverJob(req: WorkerSolveRequest): WorkerSolveResult {
  const closedSet = new Set(req.closedTables);
  const tables = buildTables(req.hallConfig).map((t) => ({ ...t, closed: closedSet.has(t.id) }));

  if (req.mode === 'incremental' && req.baselinePlan && req.delta) {
    const guestsAfterDelta = applyDeltaToGuests(req.guests, req.delta);
    const res = repair({
      baselinePlan: req.baselinePlan,
      guests: req.guests,
      delta: req.delta,
      tables,
      hall: req.hallConfig,
      weights: req.weights,
      lockedGuestIds: req.lockedGuestIds,
      maxMoves: req.maxMoves,
      seed: req.seed,
      planId: req.planId,
      eventId: req.eventId,
      createdAt: req.createdAt,
    });
    return {
      requestId: req.requestId,
      ok: true,
      plan: res.plan,
      guestsAfterDelta,
      repairSummary: {
        movedGuests: res.movedGuests,
        movedByTier: res.movedByTier,
        movedP0: res.movedP0,
        stabilityScore: res.stabilityScore,
        upgradeSuggestions: res.upgradeSuggestions,
        repairedWithFullResolve: res.repairedWithFullResolve,
      },
    };
  }

  const res = solve({
    guests: req.guests,
    tables,
    hall: req.hallConfig,
    weights: req.weights,
    seed: req.seed,
    planId: req.planId,
    eventId: req.eventId,
    createdAt: req.createdAt,
  });

  return {
    requestId: req.requestId,
    ok: true,
    plan: res.plan,
  };
}

// Run inside dedicated browser Web Worker context when loaded via new Worker(...)
const workerScope = globalThis as unknown as {
  postMessage?: (msg: WorkerSolveResult | WorkerSolveError) => void;
  onmessage?: ((ev: MessageEvent<WorkerSolveRequest>) => void) | null;
};

if (typeof self !== 'undefined' && typeof workerScope.postMessage === 'function' && typeof window === 'undefined') {
  workerScope.onmessage = (ev: MessageEvent<WorkerSolveRequest>) => {
    try {
      const result = executeSolverJob(ev.data);
      workerScope.postMessage?.(result);
    } catch (err) {
      workerScope.postMessage?.({
        requestId: ev.data.requestId,
        ok: false,
        error: err instanceof Error ? err.message : 'Solve failed',
      });
    }
  };
}
