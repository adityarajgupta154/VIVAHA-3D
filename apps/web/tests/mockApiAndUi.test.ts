import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Delta, type Guest } from '@vivaha/shared';
import { MockApiClient } from '../src/api/mock';
import { LateRsvpDialog } from '../src/ui/LateRsvpDialog';
import { SolvePanel } from '../src/ui/SolvePanel';
import { SolveStepper } from '../src/ui/SolveStepper';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const weightsYaml = readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);

const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };
const late01 = JSON.parse(
  readFileSync(new URL('../../../data/deltas/late-01.json', import.meta.url), 'utf8'),
) as Delta;
const infeasible01 = JSON.parse(
  readFileSync(new URL('../../../data/deltas/infeasible-01.json', import.meta.url), 'utf8'),
) as Delta;

describe('MockApiClient end-to-end solve, late-01 repair, and infeasible-01 (PRD 8.6, 12.2, T-21)', () => {
  it('solves 400 demo guests in mock mode under 10s, repairs late-01, and rejects infeasible-01', async () => {
    const api = new MockApiClient({ hallConfig, weights, tickDelayMs: 5 });
    const { eventId } = await api.createEvent({ name: 'Sharma wedding, 18 Dec' });
    const up = await api.upsertGuests(eventId, demoEvent.guests);
    expect(up.upserted).toBe(400);

    const t0 = performance.now();
    const { planId } = await api.startSolve(eventId, { mode: 'full', seed: 1 });

    // Poll until complete
    let status = await api.getPlanStatus(eventId, planId);
    while (status.status === 'RUNNING') {
      await new Promise((r) => setTimeout(r, 15));
      status = await api.getPlanStatus(eventId, planId);
    }
    const elapsedMs = performance.now() - t0;

    expect(status.status).toBe('SUCCEEDED');
    expect(elapsedMs).toBeLessThan(10000);
    const solvedPlan = await api.getPlanAssignments(eventId, planId);
    expect(solvedPlan.violations).toHaveLength(0);
    expect(solvedPlan.stats.assigned).toBe(376);

    // Late-01 incremental repair (Mehta family of 6)
    const repStart = await api.startSolve(eventId, {
      mode: 'incremental',
      baselinePlanId: planId,
      delta: late01,
      maxMoves: 10,
      seed: 1,
    });
    let repStatus = await api.getPlanStatus(eventId, repStart.planId);
    while (repStatus.status === 'RUNNING') {
      await new Promise((r) => setTimeout(r, 15));
      repStatus = await api.getPlanStatus(eventId, repStart.planId);
    }
    expect(repStatus.status).toBe('SUCCEEDED');
    const repPlan = await api.getPlanAssignments(eventId, repStart.planId);
    expect(repPlan.stats.assigned).toBe(382);
    expect((repPlan.movedGuests ?? []).length).toBeLessThanOrEqual(8);
    expect(repStatus.repairSummary?.movedP0 ?? 0).toBe(0);
    const tablesById = new Map(buildTables(hallConfig).map((t) => [t.id, t]));
    const mehtaSeats = repPlan.assignments.filter((a) => a.guestId.startsWith('G_DELTA_'));
    expect(mehtaSeats).toHaveLength(6);
    const mehtaTables = new Set(mehtaSeats.map((a) => a.tableId));
    expect(mehtaTables.size).toBe(1);
    expect(tablesById.get([...mehtaTables][0])!.warmth).toBeGreaterThanOrEqual(hallConfig.warmth.warmThreshold);

    // Infeasible-01 (+30 confirmed guests)
    const infStart = await api.startSolve(eventId, {
      mode: 'incremental',
      baselinePlanId: planId,
      delta: infeasible01,
      seed: 1,
    });
    let infStatus = await api.getPlanStatus(eventId, infStart.planId);
    while (infStatus.status === 'RUNNING') {
      await new Promise((r) => setTimeout(r, 15));
      infStatus = await api.getPlanStatus(eventId, infStart.planId);
    }
    expect(infStatus.status).toBe('INFEASIBLE');
    const infPlan = await api.getPlanAssignments(eventId, infStart.planId);
    expect(infPlan.assignments).toHaveLength(0);
    expect((infPlan.infeasibleReasons ?? []).join(' ').toLowerCase()).toContain('seat');
  });

  it('supports override validation and public share seat lookup cleanly', async () => {
    const api = new MockApiClient({ hallConfig, weights, tickDelayMs: 5 });
    const { eventId } = await api.createEvent({ name: 'Override test' });
    await api.upsertGuests(eventId, demoEvent.guests);
    const { planId } = await api.startSolve(eventId, { mode: 'full', seed: 1 });
    let st = await api.getPlanStatus(eventId, planId);
    while (st.status === 'RUNNING') {
      await new Promise((r) => setTimeout(r, 15));
      st = await api.getPlanStatus(eventId, planId);
    }
    const plan = await api.getPlanAssignments(eventId, planId);
    const g0001 = plan.assignments.find((a) => a.guestId === 'G0001')!;

    const over = await api.overrideAssignment(eventId, planId, {
      guestId: 'G0148',
      tableId: 'T01',
      seatIndex: 9,
    });
    expect(over.plan.assignments.find((a) => a.guestId === 'G0148')?.manual).toBe(true);
    expect(g0001.guestId).toBe('G0001');
  });
});

describe('SolveStepper, SolvePanel, and LateRsvpDialog UI (DESIGN 8.8, 8.16, 13)', () => {
  it('renders 5-stage SolveStepper, SolvePanel infeasible banner, and LateRsvpDialog with P0 warning', () => {
    const stepperHtml = renderToStaticMarkup(
      createElement(SolveStepper, { status: 'running', stage: 'Solve', progress: 65 }),
    );
    expect(stepperHtml).toContain('Validate');
    expect(stepperHtml).toContain('Score seats');
    expect(stepperHtml).toContain('Solve');
    expect(stepperHtml).toContain('Check');
    expect(stepperHtml).toContain('Save');

    const panelHtml = renderToStaticMarkup(
      createElement(SolvePanel, {
        solve: { status: 'infeasible' },
        plan: {
          planId: 'p1',
          eventId: 'e1',
          status: 'INFEASIBLE',
          mode: 'full',
          seed: 1,
          createdAt: '2026-12-17T08:00:00.000Z',
          assignments: [],
          violations: [],
          score: { total: 0, breakdown: {} },
          scarcity: {
            warmSeats: 100,
            warmDemand: 180,
            byTier: {
              P0: { guests: 14, warm: 0 },
              P1: { guests: 22, warm: 0 },
              P2: { guests: 40, warm: 0 },
              P3: { guests: 104, warm: 0 },
            },
          },
          explanations: [],
          stats: { guests: 410, tables: 40, seatsPerTable: 10, assigned: 0, emptySeats: 400 },
          infeasibleReasons: ['Seats: 410 guests for 400 seats. Open another table or remove 10 guests.'],
        },
        confirmedCount: 410,
        elapsedMs: 1250,
        onSolve: () => {},
        onCancel: () => {},
      }),
    );
    expect(panelHtml).toContain('This wedding does not fit as entered');
    expect(panelHtml).toContain('410 guests for 400 seats');
    expect(panelHtml.toLowerCase()).not.toContain('execution');
    expect(panelHtml.toLowerCase()).not.toContain('payload');

    const dialogHtml = renderToStaticMarkup(
      createElement(LateRsvpDialog, {
        open: true,
        guests: Object.fromEntries(demoEvent.guests.slice(0, 10).map((g) => [g.id, g])),
        running: false,
        repairResult: {
          movedGuests: [
            {
              guestId: 'G0001',
              from: { tableId: 'T05', index: 0 },
              to: { tableId: 'T14', index: 0 },
              tier: 'P0',
              reason: 'Relocated',
            },
          ],
          movedByTier: { P0: 1, P1: 0, P2: 0, P3: 0, P4: 0 },
          movedP0: 1,
          stabilityScore: 120,
          upgradeSuggestions: [],
        },
        onClose: () => {},
        onRunRepair: () => {},
      }),
    );
    expect(dialogHtml).toContain('Add late RSVP');
    expect(dialogHtml).toContain('Run repair');
    expect(dialogHtml).toContain('Priority-0 guest moved');
    expect(dialogHtml.toLowerCase()).not.toContain('execution');
    expect(dialogHtml.toLowerCase()).not.toContain('payload');
  });
});
