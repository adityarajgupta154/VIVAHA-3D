import { buildTables, mergeWeights, viewScore, type TableDef, type Weights } from '@vivaha/shared';
import {
  applyDeltaToGuests,
  necessaryChecks,
  preprocess,
  repair,
  solve,
  validateAssignment,
} from '@vivaha/solver';
import { defaultLog, logStage, logStageError, type JsonLogger } from '../logger';
import { getDefaultRepo, hashConfig, type VivahaRepo } from '../repo';
import type { StepPayload, WorkflowOutcome } from '../types';

export interface StepDeps {
  repo?: VivahaRepo;
  log?: JsonLogger;
}

function makeTablesWithClosed(closedTables: string[], tables: TableDef[]): TableDef[] {
  const closedSet = new Set(closedTables);
  return tables.map((t) => ({ ...t, closed: closedSet.has(t.id) }));
}

export async function handleValidateInput(
  input: StepPayload,
  deps: StepDeps = {},
): Promise<{ ok: boolean; reasons?: string[] }> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  logStage(log, input.planId, 'Validate', 'Checking input and necessary conditions', {
    eventId: input.eventId,
  });

  await repo.updatePlanFields(input.eventId, input.planId, { stage: 'Validate', progress: 15 });
  const meta = await repo.getEventMeta(input.eventId);
  if (!meta) throw new Error(`Event ${input.eventId} not found`);

  const baseGuests = await repo.listGuests(input.eventId);
  const req = await repo.getPlanReq(input.eventId, input.planId);
  const effectiveGuests =
    req?.mode === 'incremental' && req.delta ? applyDeltaToGuests(baseGuests, req.delta) : baseGuests;

  const tables = makeTablesWithClosed(meta.closedTables, buildTables(meta.hallConfig));
  const pre = preprocess(effectiveGuests, tables, meta.hallConfig);
  const reasons = necessaryChecks(pre).map((r) => r.message);

  if (reasons.length > 0) {
    await repo.updatePlanFields(input.eventId, input.planId, {
      status: 'INFEASIBLE',
      infeasibleReasons: reasons,
    });
    logStage(log, input.planId, 'Validate', 'Input failed necessary checks', { reasons });
    return { ok: false, reasons };
  }
  return { ok: true };
}

export async function handleComputeSeatScores(
  input: StepPayload,
  deps: StepDeps = {},
): Promise<{ configHash: string; warmTables: number }> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  logStage(log, input.planId, 'Score seats', 'Computing or loading cached seat view scores', {
    eventId: input.eventId,
  });

  await repo.updatePlanFields(input.eventId, input.planId, { stage: 'Score seats', progress: 35 });
  const meta = await repo.getEventMeta(input.eventId);
  if (!meta) throw new Error(`Event ${input.eventId} not found`);

  const configHash = meta.hallConfigHash || hashConfig(meta.hallConfig);
  const cached = await repo.getCachedScores(input.eventId, configHash);
  if (cached) {
    return { configHash, warmTables: cached.warmTables };
  }

  const tables = buildTables(meta.hallConfig);
  const seatScores: Record<string, number[]> = {};
  for (const t of tables) {
    const arr: number[] = [];
    for (let s = 0; s < meta.hallConfig.tables.seatsPerTable; s++) {
      arr.push(viewScore(t, s, meta.hallConfig).score);
    }
    seatScores[t.id] = arr;
  }
  const warmTables = tables.filter((t) => t.warmth >= meta.hallConfig.warmth.warmThreshold).length;

  await repo.putCachedScores(input.eventId, {
    configHash,
    tables,
    seatScores,
    warmTables,
    createdAt: new Date().toISOString(),
  });
  return { configHash, warmTables };
}

export async function handleSolve(
  input: StepPayload,
  deps: StepDeps = {},
): Promise<{
  eventId: string;
  planId: string;
  status: string;
  seed: number;
  attempt: number;
  assigned: number;
  timeLimited: boolean;
}> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  logStage(log, input.planId, 'Solve', 'Running full solver', {
    eventId: input.eventId,
    seed: input.seed,
    attempt: input.attempt,
  });

  const existingMeta = await repo.getPlanMeta(input.eventId, input.planId);
  if (!existingMeta) {
    await repo.putPlanMeta({
      planId: input.planId,
      eventId: input.eventId,
      status: 'RUNNING',
      mode: 'full',
      seed: input.seed,
      stage: 'Solve',
      progress: 65,
      score: { total: 0, breakdown: {} },
      stats: { guests: 0, tables: 0, seatsPerTable: 10, assigned: 0, emptySeats: 0 },
      createdAt: new Date().toISOString(),
    });
  } else {
    await repo.updatePlanFields(input.eventId, input.planId, { stage: 'Solve', progress: 65 });
  }

  const meta = await repo.getEventMeta(input.eventId);
  if (!meta) throw new Error(`Event ${input.eventId} not found`);

  const guests = await repo.listGuests(input.eventId);
  const req = await repo.getPlanReq(input.eventId, input.planId);
  const weights: Weights = mergeWeights(meta.weights, req?.weights);
  const tables = makeTablesWithClosed(meta.closedTables, buildTables(meta.hallConfig));

  const res = solve({
    guests,
    tables,
    hall: meta.hallConfig,
    weights,
    seed: input.seed,
    planId: input.planId,
    eventId: input.eventId,
  });

  await repo.putPlanAssign(input.eventId, input.planId, res.plan);
  await repo.updatePlanFields(input.eventId, input.planId, {
    status: res.plan.status,
    score: res.plan.score,
    stats: res.plan.stats,
    timeLimited: res.plan.timeLimited,
    infeasibleReasons: res.plan.infeasibleReasons,
  });

  return {
    eventId: input.eventId,
    planId: input.planId,
    status: res.plan.status,
    seed: input.seed,
    attempt: input.attempt,
    assigned: res.plan.stats.assigned,
    timeLimited: Boolean(res.plan.timeLimited),
  };
}

export async function handleRepair(
  input: StepPayload,
  deps: StepDeps = {},
): Promise<{
  eventId: string;
  planId: string;
  status: string;
  seed: number;
  attempt: number;
  movedCount: number;
  movedP0: number;
}> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  logStage(log, input.planId, 'Solve', 'Running incremental repair', {
    eventId: input.eventId,
    seed: input.seed,
    attempt: input.attempt,
  });

  await repo.updatePlanFields(input.eventId, input.planId, { stage: 'Solve', progress: 65 });
  const meta = await repo.getEventMeta(input.eventId);
  const req = await repo.getPlanReq(input.eventId, input.planId);
  if (!meta || !req || !req.baselinePlanId || !req.delta) {
    throw new Error(`Missing baselinePlanId or delta for incremental repair ${input.planId}`);
  }

  const baselinePlan = await repo.getFullPlan(input.eventId, req.baselinePlanId);
  if (!baselinePlan) {
    throw new Error(`Baseline plan ${req.baselinePlanId} not found`);
  }

  const guests = await repo.listGuests(input.eventId);
  const weights: Weights = mergeWeights(meta.weights, req.weights);
  const tables = makeTablesWithClosed(meta.closedTables, buildTables(meta.hallConfig));

  const res = repair({
    baselinePlan,
    guests,
    delta: req.delta,
    tables,
    hall: meta.hallConfig,
    weights,
    lockedGuestIds: req.lockedGuestIds,
    maxMoves: req.maxMoves,
    seed: input.seed,
    planId: input.planId,
    eventId: input.eventId,
  });

  await repo.putPlanAssign(input.eventId, input.planId, res.plan);
  await repo.updatePlanFields(input.eventId, input.planId, {
    status: res.plan.status,
    score: res.plan.score,
    stats: res.plan.stats,
    timeLimited: res.plan.timeLimited,
    infeasibleReasons: res.plan.infeasibleReasons,
    repairSummary: {
      movedGuests: res.movedGuests,
      movedByTier: res.movedByTier,
      movedP0: res.movedP0,
      stabilityScore: res.stabilityScore,
      upgradeSuggestions: res.upgradeSuggestions.map((u) => ({
        guestId: u.guestId,
        fromTableId: u.fromTableId,
        toTableId: u.toTableId,
        reason: `${u.tier} gain ${Math.round(u.utilityGain)}`,
      })),
      repairedWithFullResolve: res.repairedWithFullResolve,
    },
  });

  return {
    eventId: input.eventId,
    planId: input.planId,
    status: res.plan.status,
    seed: input.seed,
    attempt: input.attempt,
    movedCount: res.movedGuests.length,
    movedP0: res.movedP0,
  };
}

export async function handleCheckConstraints(
  input: StepPayload,
  deps: StepDeps = {},
): Promise<{ hardViolations: number }> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  logStage(log, input.planId, 'Check', 'Independently checking hard constraints H1-H7', {
    eventId: input.eventId,
  });

  await repo.updatePlanFields(input.eventId, input.planId, { stage: 'Check', progress: 85 });
  const meta = await repo.getEventMeta(input.eventId);
  const full = await repo.getFullPlan(input.eventId, input.planId);
  if (!meta || !full) throw new Error(`Plan ${input.planId} not found`);

  if (full.status === 'INFEASIBLE') {
    return { hardViolations: 1 };
  }

  const baseGuests = await repo.listGuests(input.eventId);
  const req = await repo.getPlanReq(input.eventId, input.planId);
  const effectiveGuests =
    req?.mode === 'incremental' && req.delta ? applyDeltaToGuests(baseGuests, req.delta) : baseGuests;
  const tables = makeTablesWithClosed(meta.closedTables, buildTables(meta.hallConfig));
  const pre = preprocess(effectiveGuests, tables, meta.hallConfig);
  const violations = validateAssignment(pre, full.assignments);

  return { hardViolations: violations.length };
}

export async function handlePersistPlan(
  input: { eventId: string; planId: string; outcome: WorkflowOutcome; error?: unknown },
  deps: StepDeps = {},
): Promise<{ eventId: string; planId: string; status: WorkflowOutcome }> {
  const log = deps.log ?? defaultLog;
  const repo = deps.repo ?? (await getDefaultRepo(input.eventId));
  const errorStr =
    typeof input.error === 'string'
      ? input.error
      : input.error
        ? JSON.stringify(input.error)
        : undefined;

  if (input.outcome === 'FAILED') {
    logStageError(log, input.planId, 'Save', 'Persisting FAILED plan outcome', { error: errorStr });
  } else {
    logStage(log, input.planId, 'Save', 'Persisting final plan outcome', { outcome: input.outcome });
  }

  if (input.outcome === 'SUCCEEDED') {
    const req = await repo.getPlanReq(input.eventId, input.planId);
    if (req?.mode === 'incremental' && req.delta) {
      const baseGuests = await repo.listGuests(input.eventId);
      await repo.upsertGuests(input.eventId, applyDeltaToGuests(baseGuests, req.delta));
    }
  } else {
    const empty = await repo.getFullPlan(input.eventId, input.planId);
    if (empty) {
      await repo.putPlanAssign(input.eventId, input.planId, {
        ...empty,
        status: input.outcome,
        assignments: [],
      });
    }
  }

  await repo.updatePlanFields(input.eventId, input.planId, {
    status: input.outcome,
    stage: 'Save',
    progress: 100,
    ...(errorStr ? { error: errorStr } : {}),
  });

  return {
    eventId: input.eventId,
    planId: input.planId,
    status: input.outcome,
  };
}
