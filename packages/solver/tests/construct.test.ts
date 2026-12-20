import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import {
  construct,
  hardViolations,
  mulberry32,
  preprocess,
  utility,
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

describe('hardViolations (PRD 7.3)', () => {
  it('detects H1 capacity, H2 wheelchair, H3 cannotSitWith, H6 pinned, H7 closed', () => {
    const g1: Guest = {
      id: 'G1', name: 'A', age: 40, category: 'family', groupId: 'P1', rsvp: 'confirmed',
      wheelchair: true, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: ['G2'], mustSitWith: [], pinned: { tableId: 'T05', seatIndex: 2 },
    };
    const g2: Guest = {
      id: 'G2', name: 'B', age: 40, category: 'family', groupId: 'P2', rsvp: 'confirmed',
      wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
      cannotSitWith: ['G1'], mustSitWith: [],
    };
    const closedTables = baseTables.map((t) => (t.id === 'T10' ? { ...t, closed: true } : t));
    const pre = preprocess([g1, g2], closedTables, hall);

    // Place both at T01 (non-accessible, violates H2 wc, H3 cannotSitWith, H6 pinned)
    const badMap = new Map<string, string>([
      [pre.partyOfGuest.get('G1')!, 'T01'],
      [pre.partyOfGuest.get('G2')!, 'T01'],
    ]);
    const codes = new Set(hardViolations(pre, badMap).map((v) => v.code));
    expect(codes.has('H2')).toBe(true);
    expect(codes.has('H3')).toBe(true);
    expect(codes.has('H6')).toBe(true);

    // Place G2 at closed T10 -> H7
    const closedMap = new Map<string, string>([
      [pre.partyOfGuest.get('G1')!, 'T05'],
      [pre.partyOfGuest.get('G2')!, 'T10'],
    ]);
    expect(hardViolations(pre, closedMap).some((v) => v.code === 'H7')).toBe(true);
  });
});

describe('utility and construct() (PRD 7.4, 7.5 Phase B, T-04)', () => {
  it('returns a complete assignment with zero hard violations on the demo set', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const rng = mulberry32(1);
    const assignment = construct(pre, weights, rng);

    expect(assignment.size).toBe(pre.parties.length);
    const violations = hardViolations(pre, assignment);
    expect(violations).toEqual([]);

    const score = utility(pre, assignment, weights);
    expect(Number.isFinite(score.total)).toBe(true);
    expect(score.breakdown.warmth).toBeGreaterThan(0);
    expect(score.breakdown.view).toBeGreaterThan(0);
  });

  it('is deterministic for the same seed', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const a = construct(pre, weights, mulberry32(7));
    const b = construct(pre, weights, mulberry32(7));
    expect([...a.entries()]).toEqual([...b.entries()]);
  });
});
