import { randomUUID } from 'node:crypto';
import { errorResponse, HttpError, jsonResponse, parseJsonBody } from '../errors';
import { defaultLog, logStage, type JsonLogger } from '../logger';
import { getDefaultRepo, type VivahaRepo } from '../repo';
import { assertStartSolveBody } from '../schemas';
import { getDefaultWorkflowStarter, type WorkflowStarter } from '../stepStarter';
import type { HttpEvent, HttpResult, StepPayload } from '../types';

export interface StartSolveDeps {
  repo?: VivahaRepo;
  starter?: WorkflowStarter;
  log?: JsonLogger;
}

export async function handleStartSolve(
  event: HttpEvent,
  deps: StartSolveDeps = {},
): Promise<HttpResult> {
  const log = deps.log ?? defaultLog;
  try {
    const repo = deps.repo ?? (await getDefaultRepo());
    const starter = deps.starter ?? getDefaultWorkflowStarter();

    const path = event.path ?? event.rawPath ?? event.requestContext?.http?.path ?? '';
    const match = path.match(/^\/events\/([^/]+)\/plans$/);
    const eventId =
      event.pathParameters?.e ??
      event.pathParameters?.eventId ??
      (match ? decodeURIComponent(match[1]) : undefined);

    if (!eventId) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Missing eventId in route');
    }

    const eventMeta = await repo.getEventMeta(eventId);
    if (!eventMeta) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', `Event ${eventId} not found`);
    }

    const req = assertStartSolveBody(parseJsonBody(event));
    const planId = `plan-${randomUUID().slice(0, 8)}`;
    const seed = req.seed ?? 1;

    await repo.putPlanReq(eventId, planId, {
      mode: req.mode,
      seed,
      baselinePlanId: req.baselinePlanId,
      delta: req.delta,
      lockedGuestIds: req.lockedGuestIds,
      maxMoves: req.maxMoves,
      weights: req.weights,
    });

    await repo.putPlanMeta({
      planId,
      eventId,
      status: 'RUNNING',
      mode: req.mode,
      seed,
      stage: 'Validate',
      progress: 5,
      baselinePlanId: req.baselinePlanId,
      score: { total: 0, breakdown: {} },
      stats: { guests: 0, tables: 0, seatsPerTable: 10, assigned: 0, emptySeats: 0 },
      createdAt: new Date().toISOString(),
    });

    // State machine payload carries IDs only (PRD 8.3, 256 KB limit)
    const stepInput: StepPayload = {
      eventId,
      planId,
      mode: req.mode,
      seed,
      attempt: 0,
    };
    const { executionArn } = await starter.startExecution(stepInput);
    await repo.updatePlanFields(eventId, planId, { executionArn });
    logStage(log, planId, 'Validate', 'Started solve workflow', { eventId, mode: req.mode, seed });

    return jsonResponse(202, { planId, executionArn });
  } catch (err) {
    return errorResponse(err);
  }
}
