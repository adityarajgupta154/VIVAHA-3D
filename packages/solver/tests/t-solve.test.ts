import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTables,
  parseHallConfig,
  parseWeights,
  type Category,
  type Delta,
  type Guest,
  type TableDef,
} from '@vivaha/shared';
import {
  mulberry32,
  pick,
  preprocess,
  randInt,
  repair,
  solve,
  validateAssignment,
} from '../src/index';

const hall = parseHallConfig(
  readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'),
);
const tables = buildTables(hall);
const tableById = new Map(tables.map((t) => [t.id, t]));
const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };

const readDelta = (name: string): Delta =>
  JSON.parse(readFileSync(new URL(`../../../data/deltas/${name}`, import.meta.url), 'utf8')) as Delta;

const demoRes = solve({
  guests: demoEvent.guests,
  tables,
  hall,
  weights,
  seed: 1,
  eventId: 'demo',
});

const CATEGORIES: readonly Category[] = ['family', 'relatives', 'friends', 'vip'];

function makeRandomInstance(seed: number): { guests: Guest[]; tables: TableDef[] } {
  const rng = mulberry32(seed);
  const count = randInt(rng, 25, 90);
  const guests: Guest[] = [];
  let gNum = 1;
  let fNum = 1;

  while (guests.length < count) {
    const size = Math.min(randInt(rng, 1, 5), count - guests.length);
    const groupId = size > 1 || rng() < 0.5 ? `TS_F${fNum++}` : null;
    const category = pick(rng, CATEGORIES);
    for (let m = 0; m < size; m++) {
      const age = randInt(rng, 1, 85);
      guests.push({
        id: `TS_G${String(gNum++).padStart(3, '0')}`,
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

  for (let c = 0; c < 3 && guests.length >= 6; c++) {
    const a = guests[randInt(rng, 0, guests.length - 1)];
    const b = guests[randInt(rng, 0, guests.length - 1)];
    if (a.id !== b.id && a.groupId !== b.groupId && !a.cannotSitWith.includes(b.id)) {
      a.cannotSitWith.push(b.id);
      b.cannotSitWith.push(a.id);
    }
  }

  const instTables = tables.map((t, idx) =>
    !t.accessible && idx % 13 === 0 && rng() < 0.5 ? { ...t, closed: true } : { ...t },
  );
  return { guests, tables: instTables };
}

describe('PRD 7.10 Solver test suite (T-SOLVE-01 to T-SOLVE-09)', () => {
  it('T-SOLVE-01: Demo set (376 confirmed): status SUCCEEDED, every confirmed guest seated once, zero hard violations', () => {
    expect(demoRes.plan.status).toBe('SUCCEEDED');
    expect(demoRes.plan.violations).toEqual([]);
    expect(demoRes.plan.assignments).toHaveLength(376);
    const ids = new Set(demoRes.plan.assignments.map((a) => a.guestId));
    expect(ids.size).toBe(376);
    const pre = preprocess(demoEvent.guests, tables, hall);
    expect(validateAssignment(pre, demoRes.plan.assignments)).toEqual([]);
  });

  it('T-SOLVE-02: All 8 wheelchair users at accessible tables on wheelchair seat indices', () => {
    const wcGuests = demoEvent.guests.filter((g) => g.wheelchair && g.rsvp === 'confirmed');
    expect(wcGuests).toHaveLength(8);
    for (const g of wcGuests) {
      const a = demoRes.plan.assignments.find((x) => x.guestId === g.id)!;
      const tbl = tableById.get(a.tableId)!;
      expect(tbl.accessible).toBe(true);
      expect(tbl.wheelchairSeats).toContain(a.seatIndex);
    }
  });

  it('T-SOLVE-03: At least 95% of P0 guests at tables with warmth 0.6 or more', () => {
    const p0 = demoRes.plan.scarcity.byTier.P0;
    expect(p0.guests).toBe(14);
    expect(p0.warm / p0.guests).toBeGreaterThanOrEqual(0.95);
  });

  it('T-SOLVE-04: The two uncles at different tables, and 3 or more pitches apart when feasible', () => {
    const a147 = demoRes.plan.assignments.find((a) => a.guestId === 'G0147')!;
    const a148 = demoRes.plan.assignments.find((a) => a.guestId === 'G0148')!;
    expect(a147.tableId).not.toBe(a148.tableId);
    const tA = tableById.get(a147.tableId)!;
    const tB = tableById.get(a148.tableId)!;
    expect(Math.hypot(tA.x - tB.x, tA.z - tB.z)).toBeGreaterThanOrEqual(10.8);
  });

  it('T-SOLVE-05: Demand 180 versus warm supply: all P0 and P1 warm; scarcity report present and its counts correct', () => {
    const sc = demoRes.plan.scarcity;
    expect(sc.warmDemand).toBe(180);
    expect(sc.warmSeats).toBeGreaterThanOrEqual(100);
    expect(sc.byTier.P0.warm).toBe(sc.byTier.P0.guests);
    expect(sc.byTier.P1.warm).toBe(sc.byTier.P1.guests);
  });

  it('T-SOLVE-06: Late party of 6: 8 or fewer guests moved, 0 P0 moved, under 5 s', () => {
    const t0 = performance.now();
    const rep = repair({
      guests: demoEvent.guests,
      tables,
      hall,
      weights,
      baselinePlan: demoRes.plan,
      delta: readDelta('late-01.json'),
      seed: 1,
    });
    const elapsedMs = performance.now() - t0;

    expect(rep.plan.status).toBe('SUCCEEDED');
    expect(rep.movedGuests.length).toBeLessThanOrEqual(8);
    expect(rep.movedP0).toBe(0);
    expect(elapsedMs).toBeLessThan(5000);
  });

  it('T-SOLVE-07: Same seed gives an identical plan hash; different seed may differ', () => {
    const a = solve({ guests: demoEvent.guests, tables, hall, weights, seed: 5 });
    const b = solve({ guests: demoEvent.guests, tables, hall, weights, seed: 5 });
    const c = solve({ guests: demoEvent.guests, tables, hall, weights, seed: 9 });
    expect(a.hash).toBe(b.hash);
    expect(typeof c.hash).toBe('string');
  }, 30000);

  it('T-SOLVE-08: 410 guests: status INFEASIBLE with reason seats', () => {
    const extra10: Guest[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `G_EXTRA410_${idx}`,
      name: `Extra Guest ${idx}`,
      age: 32,
      category: 'friends',
      groupId: 'F_EXTRA_410',
      rsvp: 'confirmed',
      wheelchair: false,
      medical: false,
      pregnant: false,
      wantsWarm: false,
      vip: false,
      hostFamily: false,
      cannotSitWith: [],
      mustSitWith: [],
    }));
    const all410 = [...demoEvent.guests.map((g) => ({ ...g, rsvp: 'confirmed' as const })), ...extra10];
    const res = solve({ guests: all410, tables, hall, weights, seed: 1 });
    expect(res.plan.status).toBe('INFEASIBLE');
    expect((res.plan.infeasibleReasons ?? []).join(' ').toLowerCase()).toContain('seats');
  });

  it('T-SOLVE-09: Property test, 100 random instances: SUCCEEDED always means zero hard violations', () => {
    const propWeights = {
      ...weights,
      annealing: { ...weights.annealing, iterations: 1500, restarts: 1 },
    };
    for (let i = 1; i <= 100; i++) {
      const { guests, tables: instTables } = makeRandomInstance(2000 + i);
      const res = solve({ guests, tables: instTables, hall, weights: propWeights, seed: i });
      if (res.plan.status === 'SUCCEEDED') {
        expect(res.plan.violations).toEqual([]);
        const pre = preprocess(guests, instTables, hall);
        expect(validateAssignment(pre, res.plan.assignments)).toEqual([]);
      }
    }
  }, 30000);
});
