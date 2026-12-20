import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTables,
  parseHallConfig,
  parseWeights,
  type Assignment,
  type Category,
  type Guest,
  type TableDef,
} from '@vivaha/shared';
import {
  diagnose,
  mulberry32,
  pick,
  preprocess,
  randInt,
  solve,
  validateAssignment,
} from '../src/index';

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

const CATEGORIES: readonly Category[] = ['family', 'relatives', 'friends', 'vip'];

function makeRandomInstance(seed: number): { guests: Guest[]; tables: TableDef[] } {
  const rng = mulberry32(seed);
  const count = randInt(rng, 25, 90);
  const guests: Guest[] = [];
  let gNum = 1;
  let fNum = 1;

  while (guests.length < count) {
    const size = Math.min(randInt(rng, 1, 5), count - guests.length);
    const groupId = size > 1 || rng() < 0.5 ? `R_F${fNum++}` : null;
    const category = pick(rng, CATEGORIES);
    for (let m = 0; m < size; m++) {
      const age = randInt(rng, 1, 85);
      guests.push({
        id: `R_G${String(gNum++).padStart(3, '0')}`,
        name: `Guest ${gNum}`,
        age,
        category,
        groupId,
        rsvp: 'confirmed',
        wheelchair: rng() < 0.04,
        medical: rng() < 0.03,
        pregnant: age >= 22 && age <= 36 && rng() < 0.04,
        wantsWarm: rng() < 0.25,
        vip: category === 'vip' && rng() < 0.3,
        hostFamily: category === 'family' && rng() < 0.2,
        cannotSitWith: [],
        mustSitWith: [],
      });
    }
  }

  // Add a few random cannotSitWith constraints
  for (let c = 0; c < 3 && guests.length >= 6; c++) {
    const a = guests[randInt(rng, 0, guests.length - 1)];
    const b = guests[randInt(rng, 0, guests.length - 1)];
    if (a.id !== b.id && a.groupId !== b.groupId && !a.cannotSitWith.includes(b.id)) {
      a.cannotSitWith.push(b.id);
      b.cannotSitWith.push(a.id);
    }
  }

  // Optionally close up to 3 non-accessible tables
  const tables = baseTables.map((t, idx) =>
    !t.accessible && idx % 13 === 0 && rng() < 0.5 ? { ...t, closed: true } : { ...t },
  );
  return { guests, tables };
}

describe('validateAssignment() (PRD 7.3, 7.7)', () => {
  it('catches seat-level H1..H7 including seat collisions and non-wheelchair seat indices', () => {
    const g1: Guest = {
      id: 'G1', name: 'A', age: 78, category: 'family', groupId: 'F1', rsvp: 'confirmed',
      wheelchair: true, medical: false, pregnant: false, wantsWarm: true, vip: false, hostFamily: false,
      cannotSitWith: [], mustSitWith: [], pinned: { tableId: 'T05', seatIndex: 2 },
    };
    const g2: Guest = {
      id: 'G2', name: 'B', age: 30, category: 'family', groupId: 'F1', rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: [], mustSitWith: [],
    };
    const pre = preprocess([g1, g2], baseTables, hall);

    // G1 placed at T05 seat 0 (non-wheelchair seat + wrong pinned seatIndex) & collision with G2 on seat 0
    const bad: Assignment[] = [
      { guestId: 'G1', tableId: 'T05', seatIndex: 0 },
      { guestId: 'G2', tableId: 'T05', seatIndex: 0 },
    ];
    const codes = new Set(validateAssignment(pre, bad).map((v) => v.code));
    expect(codes.has('H2')).toBe(true);
    expect(codes.has('H5')).toBe(true);
    expect(codes.has('H6')).toBe(true);
  });
});

describe('diagnose() (PRD 7.8)', () => {
  it('identifies conflict rules and single-constraint relaxations that restore feasibility', () => {
    const g1: Guest = {
      id: 'D1', name: 'A', age: 40, category: 'friends', groupId: 'DF', rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: ['D2'], mustSitWith: ['D2'],
    };
    const g2: Guest = {
      id: 'D2', name: 'B', age: 42, category: 'friends', groupId: 'DF', rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: ['D1'], mustSitWith: ['D1'],
    };
    const pre = preprocess([g1, g2], baseTables, hall);
    const reasons = diagnose(pre, weights, mulberry32(1));
    expect(reasons.length).toBeGreaterThan(0);
    expect(reasons.join(' ').toLowerCase()).toMatch(/cannot-sit-with|must-sit-with/);

    // Passes necessaryChecks (2 pins on T01, 12 guests <= 20 seats), yet two 6-guest parties cannot share T01
    const mk = (id: string, groupId: string, pinnedTable?: string): Guest => ({
      id, name: id, age: 30, category: 'friends', groupId, rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: [], mustSitWith: [], ...(pinnedTable ? { pinned: { tableId: pinnedTable } } : {}),
    });
    const pinClashGuests = [
      mk('PA1', 'PA', 'T01'), ...Array.from({ length: 5 }, (_, i) => mk(`PA${i + 2}`, 'PA')),
      mk('PB1', 'PB', 'T01'), ...Array.from({ length: 5 }, (_, i) => mk(`PB${i + 2}`, 'PB')),
    ];
    const twoTables = baseTables.map((t) => (t.id === 'T01' || t.id === 'T02' ? t : { ...t, closed: true }));
    const diagReasons = diagnose(preprocess(pinClashGuests, twoTables, hall), weights, mulberry32(1));
    expect(diagReasons.join(' ').toLowerCase()).toContain('pinned');
  });
});

describe('solve() & finalize() (PRD 7.5 Phase E, T-07)', () => {
  it('solves the demo set with Plan contract, explanations, scarcity, and weakest list', () => {
    const fastWeights = {
      ...weights,
      annealing: { ...weights.annealing, iterations: 25000, restarts: 2 },
    };
    const res = solve(
      { guests: demoEvent.guests, tables: baseTables, hall, weights: fastWeights, seed: 1, eventId: 'demo' },
    );

    expect(res.plan.status).toBe('SUCCEEDED');
    expect(res.plan.violations).toEqual([]);
    expect(res.plan.assignments).toHaveLength(376);
    expect(res.plan.explanations).toHaveLength(376);
    expect(res.plan.scarcity.warmDemand).toBe(180);
    expect(res.plan.scarcity.byTier.P0.warm).toBeGreaterThanOrEqual(13);
    expect(res.plan.stats).toEqual({
      guests: 376,
      tables: 40,
      seatsPerTable: 10,
      assigned: 376,
      emptySeats: 24,
    });
    expect(res.weakest.length).toBeGreaterThan(0);
    expect(res.plan.explanations[0].reasons.length).toBeGreaterThan(0);
  });

  it('T-SOLVE-09: 100 random instances — SUCCEEDED always means zero hard violations', () => {
    const fastWeights = {
      ...weights,
      annealing: { ...weights.annealing, iterations: 1500, restarts: 1 },
    };

    let succeededCount = 0;
    for (let i = 1; i <= 100; i++) {
      const { guests, tables } = makeRandomInstance(1000 + i);
      const res = solve({ guests, tables, hall, weights: fastWeights, seed: i });

      if (res.plan.status === 'SUCCEEDED') {
        succeededCount++;
        expect(res.plan.violations).toEqual([]);
        const pre = preprocess(guests, tables, hall);
        expect(validateAssignment(pre, res.plan.assignments)).toEqual([]);
        expect(res.plan.assignments).toHaveLength(pre.guests.length);
      } else {
        expect(res.plan.status).toBe('INFEASIBLE');
        expect((res.plan.infeasibleReasons ?? []).length).toBeGreaterThan(0);
      }
    }
    expect(succeededCount).toBeGreaterThan(90);
  }, 30000);
});
