import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, type Delta, type Guest } from '@vivaha/shared';
import {
  applyDeltaToGuests,
  checkInfeasibility,
  needOfTier,
  necessaryChecks,
  preprocess,
  tierOfGuest,
} from '../src/index';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hall = parseHallConfig(hallYaml);
const baseTables = buildTables(hall);

const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };
const infeasible01 = JSON.parse(
  readFileSync(new URL('../../../data/deltas/infeasible-01.json', import.meta.url), 'utf8'),
) as Delta;

function makeGuest(overrides: Partial<Guest> & { id: string }): Guest {
  return {
    name: `Guest ${overrides.id}`,
    age: 35,
    category: 'friends',
    groupId: null,
    rsvp: 'confirmed',
    wheelchair: false,
    medical: false,
    pregnant: false,
    wantsWarm: false,
    vip: false,
    hostFamily: false,
    cannotSitWith: [],
    mustSitWith: [],
    ...overrides,
  };
}

describe('tiers and warmth need (PRD 7.2)', () => {
  it('assigns P0..P4 and exact warmth need values', () => {
    expect(tierOfGuest(makeGuest({ id: '1', age: 75 }))).toBe('P0');
    expect(tierOfGuest(makeGuest({ id: '2', age: 30, medical: true }))).toBe('P0');
    expect(tierOfGuest(makeGuest({ id: '3', age: 65 }))).toBe('P1');
    expect(tierOfGuest(makeGuest({ id: '4', age: 2 }))).toBe('P1');
    expect(tierOfGuest(makeGuest({ id: '5', age: 28, pregnant: true }))).toBe('P1');
    expect(tierOfGuest(makeGuest({ id: '6', age: 30, hostFamily: true }))).toBe('P2');
    expect(tierOfGuest(makeGuest({ id: '7', age: 30, vip: true }))).toBe('P2');
    expect(tierOfGuest(makeGuest({ id: '8', age: 30, wantsWarm: true }))).toBe('P3');
    expect(tierOfGuest(makeGuest({ id: '9', age: 30 }))).toBe('P4');

    expect(needOfTier('P0')).toBe(1.0);
    expect(needOfTier('P1')).toBe(0.8);
    expect(needOfTier('P2')).toBe(0.4);
    expect(needOfTier('P3')).toBe(0.3);
    expect(needOfTier('P4')).toBe(0);
  });
});

describe('preprocess() on demo dataset (PRD 7.2, T-03)', () => {
  it('computes parties, table viewBase, seat viewScores, and scarcity report', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);

    expect(pre.guests).toHaveLength(376);
    expect(pre.scarcity.warmDemand).toBe(180);
    expect(pre.scarcity.warmSeats).toBe(100);
    expect(pre.scarcity.byTier.P0.guests).toBe(14);
    expect(pre.scarcity.byTier.P1.guests).toBe(22);
    expect(pre.scarcity.byTier.P2.guests).toBe(40);
    expect(pre.scarcity.byTier.P3.guests).toBe(104);

    // Party takes most vulnerable member's tier (F009 has Kamla Devi P0 + Anita Joshi P4 -> P0)
    const f009 = pre.parties.find((p) => p.groupId === 'F009');
    expect(f009?.tier).toBe('P0');

    // Table viewBase and seat viewScores populated via shared viewScore
    expect(pre.tableFeatures.get('T05')?.viewBase).toBeGreaterThan(75);
    expect(pre.seatViews.get('T05')?.[0].score).toBeGreaterThanOrEqual(89.4);
    expect(necessaryChecks(pre)).toEqual([]);
  });

  it('splits parties larger than 10 keeping parent-child pairs and couples together', () => {
    const bigFamily: Guest[] = [
      makeGuest({ id: 'G01', name: 'Aarav Rao', age: 40, groupId: 'BIG' }),
      makeGuest({ id: 'G02', name: 'Meera Rao', age: 38, groupId: 'BIG' }),
      makeGuest({ id: 'G03', name: 'Child1 Rao', age: 6, groupId: 'BIG' }),
      makeGuest({ id: 'G04', name: 'Child2 Rao', age: 8, groupId: 'BIG' }),
      ...Array.from({ length: 10 }, (_, idx) =>
        makeGuest({ id: `G${String(idx + 5).padStart(2, '0')}`, name: `Member${idx} Rao`, age: 25 + idx, groupId: 'BIG' }),
      ),
    ];
    const pre = preprocess(bigFamily, baseTables, hall);
    expect(pre.parties.length).toBe(2);
    for (const p of pre.parties) {
      expect(p.guestIds.length).toBeLessThanOrEqual(10);
      expect(p.siblingPartyIds.length).toBe(1);
    }
    // Adults + young children stayed in the same chunk
    const firstChunk = pre.parties.find((p) => p.guestIds.includes('G01'))!;
    expect(firstChunk.guestIds).toContain('G03');
    expect(firstChunk.guestIds).toContain('G04');
  });
});

describe('necessaryChecks() (PRD 7.8, T-03)', () => {
  it('returns INFEASIBLE with reason seats for infeasible-01', () => {
    const overloaded = applyDeltaToGuests(demoEvent.guests, infeasible01);
    const pre = preprocess(overloaded, baseTables, hall);
    const issues = necessaryChecks(pre);
    const result = checkInfeasibility(pre);

    expect(issues.length).toBeGreaterThanOrEqual(1);
    expect(issues[0].reason).toBe('seats');
    expect(issues[0].message.toLowerCase()).toContain('seats');
    expect(issues[0].fix.length).toBeGreaterThan(0);
    expect(result?.status).toBe('INFEASIBLE');
    expect(result?.reasons[0]).toContain('seats');
  });

  it('catches wheelchair overflow, mustSitWith > 10, must+cannot conflict, and pinned conflicts', () => {
    // 1. Wheelchair overflow (> 16)
    const wcGuests = Array.from({ length: 17 }, (_, i) =>
      makeGuest({ id: `W${String(i).padStart(2, '0')}`, wheelchair: true }),
    );
    expect(necessaryChecks(preprocess(wcGuests, baseTables, hall))[0].reason).toBe('wheelchair');

    // 2. mustSitWith group > 10
    const mustChain = Array.from({ length: 11 }, (_, i) =>
      makeGuest({
        id: `M${String(i).padStart(2, '0')}`,
        mustSitWith: i === 0 ? ['M01'] : i === 10 ? ['M09'] : [`M${String(i - 1).padStart(2, '0')}`, `M${String(i + 1).padStart(2, '0')}`],
      }),
    );
    expect(necessaryChecks(preprocess(mustChain, baseTables, hall)).some((x) => x.reason === 'mustSitWith')).toBe(true);

    // 3. Pair both mustSitWith and cannotSitWith
    const conflictPair = [
      makeGuest({ id: 'C1', mustSitWith: ['C2'], cannotSitWith: ['C2'] }),
      makeGuest({ id: 'C2', mustSitWith: ['C1'], cannotSitWith: ['C1'] }),
    ];
    expect(necessaryChecks(preprocess(conflictPair, baseTables, hall))[0].reason).toBe('conflict');

    // 4. Two pinned guests on same seat & pinned wheelchair at non-accessible table
    const pinClash = [
      makeGuest({ id: 'P1', pinned: { tableId: 'T01', seatIndex: 0 } }),
      makeGuest({ id: 'P2', pinned: { tableId: 'T01', seatIndex: 0 } }),
      makeGuest({ id: 'P3', wheelchair: true, pinned: { tableId: 'T01', seatIndex: 1 } }),
    ];
    const pinIssues = necessaryChecks(preprocess(pinClash, baseTables, hall));
    expect(pinIssues.filter((x) => x.reason === 'pinned').length).toBe(2);
  });
});
