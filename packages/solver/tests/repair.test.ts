import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTables,
  parseHallConfig,
  parseWeights,
  type Delta,
  type Guest,
} from '@vivaha/shared';
import { applyDeltaToGuests } from '../src/applyDelta';
import { preprocess, repair, solve, validateAssignment } from '../src/index';

const hall = parseHallConfig(
  readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'),
);
const baseTables = buildTables(hall);
const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };

const readDelta = (name: string): Delta =>
  JSON.parse(readFileSync(new URL(`../../../data/deltas/${name}`, import.meta.url), 'utf8')) as Delta;

const fastWeights = {
  ...weights,
  annealing: { ...weights.annealing, iterations: 25000, restarts: 2 },
};

const baseline = solve({
  guests: demoEvent.guests,
  tables: baseTables,
  hall,
  weights: fastWeights,
  seed: 1,
  eventId: 'demo',
});

describe('repair() (PRD 7.6, T-08, T-SOLVE-06)', () => {
  it('late-03: party of 4 with no special needs seats with 0 moves', () => {
    const res = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: readDelta('late-03.json'),
      seed: 1,
    });

    expect(res.plan.status).toBe('SUCCEEDED');
    expect(res.plan.violations).toEqual([]);
    expect(res.movedGuests).toHaveLength(0);
    expect(res.movedP0).toBe(0);
    expect(res.plan.assignments).toHaveLength(380);
  });

  it('late-01: seats Mehta family of 6 together at a warm table with 0 P0 moved under 5s', () => {
    const t0 = performance.now();
    const res = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: readDelta('late-01.json'),
      seed: 1,
    });
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(5000);
    expect(res.plan.status).toBe('SUCCEEDED');
    expect(res.plan.violations).toEqual([]);
    expect(res.movedP0).toBe(0);
    expect(res.movedGuests.length).toBeLessThanOrEqual(8);

    // Mehta family (6 added guests) are seated together at a warm table
    const mehtaAssigns = res.plan.assignments.filter((a) => a.guestId.startsWith('G_DELTA_'));
    expect(mehtaAssigns).toHaveLength(6);
    const mehtaTables = new Set(mehtaAssigns.map((a) => a.tableId));
    expect(mehtaTables.size).toBe(1);
    const mehtaTable = baseTables.find((t) => t.id === [...mehtaTables][0])!;
    expect(mehtaTable.warmth).toBeGreaterThanOrEqual(hall.warmth.warmThreshold);
  });

  it('late-01 ejection with 3 free warm seats moves <= 3 guests', () => {
    // Remove 3 non-P0 guests from warm table T03 so 3 free seats exist -> ejecting <= 3 fits 6
    const t03NonP0 = baseline.plan.assignments
      .filter((a) => a.tableId === 'T03')
      .map((a) => a.guestId)
      .slice(0, 3);
    const deltaWithFree: Delta = {
      ...readDelta('late-01.json'),
      removeGuestIds: t03NonP0,
    };

    const res = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: deltaWithFree,
      seed: 1,
    });

    expect(res.plan.status).toBe('SUCCEEDED');
    expect(res.movedGuests.length).toBeLessThanOrEqual(3);
    expect(res.movedP0).toBe(0);
  });

  it('late-02: generates upgrade suggestions when unmet P0/P1 exist and warm seats free up', () => {
    // Run late-02 on baseline (0 auto-moves)
    const resDemo = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: readDelta('late-02.json'),
      seed: 1,
    });
    expect(resDemo.plan.status).toBe('SUCCEEDED');
    expect(resDemo.movedGuests).toHaveLength(0);

    // Explicitly place an unmet P1 guest on cold table T31 so late-02 freeing warm seats triggers suggestion
    const unmetBaseline = {
      ...baseline.plan,
      assignments: baseline.plan.assignments.map((a) => ({ ...a })),
    };
    const p1OnWarm = unmetBaseline.assignments.find(
      (a) =>
        !readDelta('late-02.json').removeGuestIds.includes(a.guestId) &&
        demoEvent.guests.find((g) => g.id === a.guestId)?.age === 68,
    );
    const p4OnCold = unmetBaseline.assignments.find((a) => a.tableId === 'T31');
    if (p1OnWarm && p4OnCold) {
      const warmTbl = p1OnWarm.tableId;
      const warmSeat = p1OnWarm.seatIndex;
      p1OnWarm.tableId = p4OnCold.tableId;
      p1OnWarm.seatIndex = p4OnCold.seatIndex;
      p4OnCold.tableId = warmTbl;
      p4OnCold.seatIndex = warmSeat;
    }

    const resWithUnmet = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: unmetBaseline,
      delta: readDelta('late-02.json'),
      seed: 1,
    });

    expect(resWithUnmet.plan.status).toBe('SUCCEEDED');
    expect(resWithUnmet.movedGuests).toHaveLength(0);
    expect(resWithUnmet.upgradeSuggestions.length).toBeGreaterThan(0);
    expect(resWithUnmet.upgradeSuggestions.every((u) => u.tier === 'P0' || u.tier === 'P1')).toBe(true);
  });

  it('late-04: handles all 24 pending guests confirming (400/400 seats) cleanly', () => {
    const res = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: readDelta('late-04.json'),
      seed: 1,
    });

    if (res.plan.status === 'SUCCEEDED') {
      expect(res.plan.violations).toEqual([]);
      expect(res.plan.assignments).toHaveLength(400);
      const updatedGuests = [
        ...demoEvent.guests,
        ...readDelta('late-04.json').addParties.flatMap((p) =>
          p.guests.map((g, idx) => ({ ...g, id: `TMP_${p.groupId}_${idx}`, rsvp: 'confirmed' as const })),
        ),
      ];
      expect(updatedGuests.filter((g) => g.rsvp === 'confirmed')).toHaveLength(400);
    } else {
      expect(res.plan.status).toBe('INFEASIBLE');
      expect((res.plan.infeasibleReasons ?? []).length).toBeGreaterThan(0);
    }
  }, 15000);

  it('infeasible-01: returns INFEASIBLE with reason seats', () => {
    const res = repair({
      guests: demoEvent.guests,
      tables: baseTables,
      hall,
      weights: fastWeights,
      baselinePlan: baseline.plan,
      delta: readDelta('infeasible-01.json'),
      seed: 1,
    });

    expect(res.plan.status).toBe('INFEASIBLE');
    expect((res.plan.infeasibleReasons ?? []).join(' ').toLowerCase()).toContain('seats');
  });

  it('never moves an explicitly locked guest in steps 2-4 and marks REPAIRED_WITH_FULL_RESOLVE when step 5 triggers', () => {
    const mk = (id: string, groupId: string): Guest => ({
      id, name: id, age: 30, category: 'family', groupId, rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: [], mustSitWith: [],
    });
    // T05 and T01 each hold 6 guests -> neither can fit a new party of 6 without moving >= 2 guests
    const baseGuests = [
      ...Array.from({ length: 3 }, (_, i) => mk(`A${i}`, 'FA')),
      ...Array.from({ length: 3 }, (_, i) => mk(`B${i}`, 'FB')),
      ...Array.from({ length: 4 }, (_, i) => mk(`C${i}`, 'FC')),
      ...Array.from({ length: 2 }, (_, i) => mk(`E${i}`, 'FE')),
    ];
    const twoTables = baseTables.map((t) =>
      t.id === 'T05' || t.id === 'T01' ? t : { ...t, closed: true },
    );
    const basePlan = solve({ guests: baseGuests, tables: twoTables, hall, weights: fastWeights, seed: 1 }).plan;

    const delta: Delta = {
      addParties: [{ groupId: 'FD', guests: Array.from({ length: 6 }, (_, i) => ({ ...mk(`D${i}`, 'FD') })) }],
      removeGuestIds: [],
      resize: [],
    };

    // Baseline puts 6 on T05 (FA + FE) and 6 on T01 (FB + FC) so FD (6) cannot fit zero-move
    const splitPlan = {
      ...basePlan,
      assignments: [
        ...Array.from({ length: 3 }, (_, i) => ({ guestId: `A${i}`, tableId: 'T05', seatIndex: i })),
        ...Array.from({ length: 2 }, (_, i) => ({ guestId: `E${i}`, tableId: 'T05', seatIndex: i + 3 })),
        ...Array.from({ length: 3 }, (_, i) => ({ guestId: `B${i}`, tableId: 'T01', seatIndex: i })),
        ...Array.from({ length: 3 }, (_, i) => ({ guestId: `C${i}`, tableId: 'T01', seatIndex: i + 3 })),
      ],
    };
    const splitGuests = baseGuests.filter((g) => g.id !== 'C3');

    // With normal maxMoves, A0 (explicitly locked) never moves
    const res = repair({
      guests: splitGuests,
      tables: twoTables,
      hall,
      weights: fastWeights,
      baselinePlan: splitPlan,
      delta,
      lockedGuestIds: ['A0'],
      seed: 1,
    });
    expect(res.plan.status).toBe('SUCCEEDED');
    const a0Next = res.plan.assignments.find((a) => a.guestId === 'A0')!;
    expect(a0Next.tableId).toBe('T05');

    // With maxMoves: 0, step 2/3/4 cannot eject -> triggers step 5 full re-solve
    const resStep5 = repair({
      guests: splitGuests,
      tables: twoTables,
      hall,
      weights: fastWeights,
      baselinePlan: splitPlan,
      delta,
      lockedGuestIds: ['A0'],
      maxMoves: 0,
      seed: 1,
    });
    expect(resStep5.plan.status).toBe('SUCCEEDED');
    expect(resStep5.repairedWithFullResolve).toBe(true);
    expect(resStep5.repairOutcome).toBe('REPAIRED_WITH_FULL_RESOLVE');
    expect(resStep5.plan.stage).toBe('REPAIRED_WITH_FULL_RESOLVE');
    const pre = preprocess(
      [...splitGuests, ...delta.addParties[0].guests.map((g, i) => ({ ...g, id: `G_DELTA_000${i + 1}`, rsvp: 'confirmed' as const }))],
      twoTables,
      hall,
    );
    expect(validateAssignment(pre, resStep5.plan.assignments)).toEqual([]);
  });

  it('keeps distinct IDs across consecutive repairs, merges cross-group mustSitWith, and handles asymmetric cannotSitWith', () => {
    const baseGuests: Guest[] = [
      { id: 'G1', name: 'Elder A', age: 80, category: 'family', groupId: 'FA', rsvp: 'confirmed', wheelchair: false, medical: false, pregnant: false, wantsWarm: true, vip: false, hostFamily: true, cannotSitWith: ['G3'], mustSitWith: ['G2'] },
      { id: 'G2', name: 'Caregiver B', age: 40, category: 'relatives', groupId: 'FB', rsvp: 'confirmed', wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [] },
      { id: 'G3', name: 'Uncle C', age: 60, category: 'relatives', groupId: 'FC', rsvp: 'confirmed', wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [] },
    ];
    const twoTables = baseTables.filter((t) => t.id === 'T05' || t.id === 'T21');
    const solved = solve({ guests: baseGuests, tables: twoTables, hall, weights: fastWeights, seed: 1 });
    expect(solved.plan.status).toBe('SUCCEEDED');
    const t1 = solved.plan.assignments.find((a) => a.guestId === 'G1')!.tableId;
    const t2 = solved.plan.assignments.find((a) => a.guestId === 'G2')!.tableId;
    const t3 = solved.plan.assignments.find((a) => a.guestId === 'G3')!.tableId;
    expect(t1).toBe(t2);
    expect(t1).not.toBe(t3);

    const d1: Delta = { addParties: [{ groupId: 'F_LATE_A', guests: [{ name: 'Late A', age: 30, category: 'friends', groupId: 'F_LATE_A', wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [] }] }], removeGuestIds: [], resize: [] };
    const after1 = applyDeltaToGuests(baseGuests, d1);
    const rep1 = repair({ guests: baseGuests, tables: twoTables, hall, weights: fastWeights, baselinePlan: solved.plan, delta: d1, seed: 1 });
    expect(rep1.plan.status).toBe('SUCCEEDED');

    const d2: Delta = { addParties: [{ groupId: 'F_LATE_B', guests: [{ name: 'Late B', age: 32, category: 'friends', groupId: 'F_LATE_B', wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [] }] }], removeGuestIds: [], resize: [] };
    const after2 = applyDeltaToGuests(after1, d2);
    const ids = after2.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    const rep2 = repair({ guests: after1, tables: twoTables, hall, weights: fastWeights, baselinePlan: rep1.plan, delta: d2, seed: 1 });
    expect(rep2.plan.status).toBe('SUCCEEDED');
    expect(rep2.plan.assignments).toHaveLength(5);
  });
});
