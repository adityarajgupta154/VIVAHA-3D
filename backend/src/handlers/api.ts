import { randomUUID } from 'node:crypto';
import { buildTables, type Guest, type HallConfig, type Weights } from '@vivaha/shared';
import { preprocess, validateAssignment } from '@vivaha/solver';
import { loadDefaultConfigs, loadDemoGuests } from '../configDefaults';
import { errorResponse, HttpError, jsonResponse, parseJsonBody } from '../errors';
import { defaultLog, logStage, type JsonLogger } from '../logger';
import { getDefaultRepo, hashConfig, type VivahaRepo } from '../repo';
import {
  assertCreateEventBody,
  assertGuestPatchBody,
  assertOverrideBody,
  validateGuestBatch,
} from '../schemas';
import type { HttpEvent, HttpResult } from '../types';

export interface ApiDeps {
  repo?: VivahaRepo;
  hallConfig?: HallConfig;
  weights?: Weights;
  log?: JsonLogger;
}

function normalizeRoute(event: HttpEvent): { method: string; path: string } {
  const method = (event.httpMethod ?? event.requestContext?.http?.method ?? 'GET').toUpperCase();
  const path = event.path ?? event.rawPath ?? event.requestContext?.http?.path ?? '/';
  return { method, path };
}

export async function handleApi(event: HttpEvent, deps: ApiDeps = {}): Promise<HttpResult> {
  const log = deps.log ?? defaultLog;
  try {
    const repo = deps.repo ?? (await getDefaultRepo());
    const defaults =
      deps.hallConfig && deps.weights
        ? { hallConfig: deps.hallConfig, weights: deps.weights }
        : loadDefaultConfigs();
    const { method, path } = normalizeRoute(event);

    // POST /events
    if (method === 'POST' && path === '/events') {
      const body = assertCreateEventBody(parseJsonBody(event));
      const eventId = `evt-${randomUUID().slice(0, 8)}`;
      await repo.createEvent({
        eventId,
        name: body.name,
        hallConfigHash: hashConfig(defaults.hallConfig),
        hallConfig: defaults.hallConfig,
        weights: defaults.weights,
        closedTables: body.closedTables ?? [],
        createdAt: new Date().toISOString(),
      });
      if (body.demo) {
        await repo.upsertGuests(eventId, loadDemoGuests());
      }
      logStage(log, 'none', 'Api', 'Created event', { eventId });
      return jsonResponse(201, { eventId });
    }

    // GET /public/seat/{token}
    const pubMatch = path.match(/^\/public\/seat\/([^/]+)$/);
    if (method === 'GET' && pubMatch) {
      const token = decodeURIComponent(pubMatch[1]);
      const found = await repo.getGuestByToken(token);
      if (!found) {
        throw new HttpError(404, 'TOKEN_NOT_FOUND', 'Share link not found');
      }
      const plans = await repo.adapter.queryPrefix(`EVENT#${found.eventId}`, 'PLAN#');
      const planMetas = plans
        .filter((r) => !String(r.SK).includes('#REQ') && !String(r.SK).includes('#ASSIGN'))
        .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));

      for (const meta of planMetas) {
        if (meta.status !== 'SUCCEEDED') continue;
        const full = await repo.getFullPlan(found.eventId, String(meta.planId));
        const seat = full?.assignments.find((a) => a.guestId === found.guest.id);
        if (seat) {
          return jsonResponse(200, {
            guestName: found.guest.name,
            tableId: seat.tableId,
            seatIndex: seat.seatIndex,
            wheelchair: found.guest.wheelchair,
          });
        }
      }
      throw new HttpError(404, 'SEAT_NOT_ASSIGNED', 'Guest does not have an assigned seat yet');
    }

    // GET /events/{e}
    const eventMatch = path.match(/^\/events\/([^/]+)$/);
    if (method === 'GET' && eventMatch) {
      const eventId = decodeURIComponent(eventMatch[1]);
      const meta = await repo.getEventMeta(eventId);
      if (!meta) throw new HttpError(404, 'EVENT_NOT_FOUND', `Event ${eventId} not found`);
      const guests = await repo.listGuests(eventId);
      return jsonResponse(200, {
        eventId: meta.eventId,
        name: meta.name,
        hallConfig: meta.hallConfig,
        weights: meta.weights,
        closedTables: meta.closedTables,
        guests,
      });
    }

    // PUT /events/{e}/guests
    const guestsPutMatch = path.match(/^\/events\/([^/]+)\/guests$/);
    if (method === 'PUT' && guestsPutMatch) {
      const eventId = decodeURIComponent(guestsPutMatch[1]);
      const meta = await repo.getEventMeta(eventId);
      if (!meta) throw new HttpError(404, 'EVENT_NOT_FOUND', `Event ${eventId} not found`);

      const existing = await repo.listGuests(eventId);
      const existingIds = new Set(existing.map((g) => g.id));
      const { valid, rejected } = validateGuestBatch(parseJsonBody(event), existingIds);
      if (valid.length > 0) {
        await repo.upsertGuests(eventId, valid);
      }
      logStage(log, 'none', 'Api', 'Upserted guests', {
        eventId,
        upserted: valid.length,
        rejected: rejected.length,
      });
      return jsonResponse(200, { upserted: valid.length, rejected });
    }

    // PATCH /events/{e}/guests/{g}
    const guestPatchMatch = path.match(/^\/events\/([^/]+)\/guests\/([^/]+)$/);
    if (method === 'PATCH' && guestPatchMatch) {
      const eventId = decodeURIComponent(guestPatchMatch[1]);
      const guestId = decodeURIComponent(guestPatchMatch[2]);
      const current = await repo.getGuest(eventId, guestId);
      if (!current) throw new HttpError(404, 'GUEST_NOT_FOUND', `Guest ${guestId} not found`);
      const patch = assertGuestPatchBody(parseJsonBody(event));
      const updated: Guest = { ...current, ...patch, id: guestId };
      if (patch.pinned === null) delete updated.pinned;
      if (patch.cannotSitWith !== undefined || patch.mustSitWith !== undefined) {
        const allGuests = await repo.listGuests(eventId);
        const allIds = new Set(allGuests.map((g) => g.id));
        const missing = [...updated.cannotSitWith, ...updated.mustSitWith].find((ref) => !allIds.has(ref));
        if (missing) {
          throw new HttpError(400, 'VALIDATION_ERROR', `Referenced guest ${missing} does not exist`);
        }
      }
      await repo.upsertGuests(eventId, [updated]);
      return jsonResponse(200, updated);
    }

    // GET /events/{e}/plans/{p}
    const planGetMatch = path.match(/^\/events\/([^/]+)\/plans\/([^/]+)$/);
    if (method === 'GET' && planGetMatch) {
      const eventId = decodeURIComponent(planGetMatch[1]);
      const planId = decodeURIComponent(planGetMatch[2]);
      const planMeta = await repo.getPlanMeta(eventId, planId);
      if (!planMeta) throw new HttpError(404, 'PLAN_NOT_FOUND', `Plan ${planId} not found`);
      return jsonResponse(200, {
        planId: planMeta.planId,
        eventId: planMeta.eventId,
        status: planMeta.status,
        stage: planMeta.stage,
        progress: planMeta.progress,
        stats: planMeta.stats,
        score: planMeta.score,
        infeasibleReasons: planMeta.infeasibleReasons,
        repairSummary: planMeta.repairSummary,
        error: planMeta.error,
      });
    }

    // GET /events/{e}/plans/{p}/assignments
    const assignMatch = path.match(/^\/events\/([^/]+)\/plans\/([^/]+)\/assignments$/);
    if (method === 'GET' && assignMatch) {
      const eventId = decodeURIComponent(assignMatch[1]);
      const planId = decodeURIComponent(assignMatch[2]);
      const full = await repo.getFullPlan(eventId, planId);
      if (!full) throw new HttpError(404, 'PLAN_NOT_FOUND', `Plan ${planId} not found`);
      if (full.status === 'INFEASIBLE') {
        return jsonResponse(200, { ...full, assignments: [] });
      }
      return jsonResponse(200, full);
    }

    // POST /events/{e}/plans/{p}/override
    const overrideMatch = path.match(/^\/events\/([^/]+)\/plans\/([^/]+)\/override$/);
    if (method === 'POST' && overrideMatch) {
      const eventId = decodeURIComponent(overrideMatch[1]);
      const planId = decodeURIComponent(overrideMatch[2]);
      const req = assertOverrideBody(parseJsonBody(event));
      const meta = await repo.getEventMeta(eventId);
      const full = await repo.getFullPlan(eventId, planId);
      if (!meta || !full) throw new HttpError(404, 'PLAN_NOT_FOUND', `Plan ${planId} not found`);

      const guests = await repo.listGuests(eventId);
      const targetGuest = guests.find((g) => g.id === req.guestId);
      if (!targetGuest) throw new HttpError(404, 'GUEST_NOT_FOUND', `Guest ${req.guestId} not found`);

      const updatedGuest: Guest = {
        ...targetGuest,
        pinned: { tableId: req.tableId, seatIndex: req.seatIndex },
      };
      const nextGuests = guests.map((g) => (g.id === req.guestId ? updatedGuest : g));

      const nextAssignments = full.assignments.map((a) =>
        a.guestId === req.guestId
          ? { ...a, tableId: req.tableId, seatIndex: req.seatIndex, manual: true }
          : a,
      );
      const closed = new Set(meta.closedTables);
      const tables = buildTables(meta.hallConfig).map((t) => ({ ...t, closed: closed.has(t.id) }));
      const pre = preprocess(nextGuests, tables, meta.hallConfig);
      const violations = validateAssignment(pre, nextAssignments);

      const updatedPlan = {
        ...full,
        assignments: nextAssignments,
        violations,
        status: violations.length === 0 ? ('SUCCEEDED' as const) : ('FAILED' as const),
      };
      await repo.upsertGuests(eventId, [updatedGuest]);
      await repo.putPlanAssign(eventId, planId, updatedPlan);
      await repo.updatePlanFields(eventId, planId, { status: updatedPlan.status });
      logStage(log, planId, 'Api', 'Manual override applied', {
        guestId: req.guestId,
        violations: violations.length,
      });
      return jsonResponse(200, { plan: updatedPlan, violations });
    }

    throw new HttpError(404, 'ROUTE_NOT_FOUND', `Unsupported route ${method} ${path}`);
  } catch (err) {
    return errorResponse(err);
  }
}
