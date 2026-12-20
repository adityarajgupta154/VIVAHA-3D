import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import {
  anneal,
  construct,
  hardViolationsForGuests,
  mulberry32,
  planHash,
  preprocess,
  utilityForGuests,
  type PreprocessedProblem,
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

function firstFitFeasible(pre: PreprocessedProblem): Map<string, string> {
  const map = new Map<string, string>();
  const load = new Map<string, number>();
  const wc = new Map<string, number>();
  const seated = new Map<string, Set<string>>();

  const ordered = [...pre.parties].sort(
    (a, b) =>
      Number(b.pinnedTableIds.length > 0) - Number(a.pinnedTableIds.length > 0) ||
      Number(b.wheelchairCount > 0) - Number(a.wheelchairCount > 0) ||
      a.id.localeCompare(b.id),
  );
  const revTables = [...pre.tables].reverse();

  for (const p of ordered) {
    for (const t of revTables) {
      if (t.closed) continue;
      if (p.pinnedTableIds.length > 0 && !p.pinnedTableIds.includes(t.id)) continue;
      if ((load.get(t.id) ?? 0) + p.guestIds.length > t.capacity) continue;
      if (
        p.wheelchairCount > 0 &&
        (!t.accessible || (wc.get(t.id) ?? 0) + p.wheelchairCount > t.wheelchairSeats.length)
      ) {
        continue;
      }
      const st = seated.get(t.id) ?? new Set<string>();
      const clash = p.guestIds.some((gid) =>
        pre.guestById.get(gid)!.cannotSitWith.some((bad) => st.has(bad)),
      );
      if (clash) continue;
      map.set(p.id, t.id);
      load.set(t.id, (load.get(t.id) ?? 0) + p.guestIds.length);
      wc.set(t.id, (wc.get(t.id) ?? 0) + p.wheelchairCount);
      for (const gid of p.guestIds) st.add(gid);
      seated.set(t.id, st);
      break;
    }
  }
  return map;
}

describe('anneal() (PRD 7.5 Phase C, T-05)', () => {
  it('strictly improves over regret construction with exact delta utility and zero hard violations', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const initial = construct(pre, weights, mulberry32(1));
    const initialScore = utilityForGuests(
      pre,
      new Map(pre.guests.map((g) => [g.id, initial.get(pre.partyOfGuest.get(g.id)!)!])),
      weights,
    ).total;

    const result = anneal(pre, initial, weights, mulberry32(1));
    const finalScore = utilityForGuests(pre, result.tableOfGuest, weights).total;

    expect(result.bestUtility).toBeCloseTo(finalScore, 6);
    expect(hardViolationsForGuests(pre, result.tableOfGuest)).toEqual([]);
    expect(finalScore).toBeGreaterThan(initialScore);
  });

  it('improves utility by well over 10% from a valid first-fit placement', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const baseline = firstFitFeasible(pre);
    const baseScore = utilityForGuests(
      pre,
      new Map(pre.guests.map((g) => [g.id, baseline.get(pre.partyOfGuest.get(g.id)!)!])),
      weights,
    ).total;

    const result = anneal(pre, baseline, weights, mulberry32(1));
    const finalScore = utilityForGuests(pre, result.tableOfGuest, weights).total;

    expect(result.bestUtility).toBeCloseTo(finalScore, 6);
    expect(hardViolationsForGuests(pre, result.tableOfGuest)).toEqual([]);
    expect(finalScore).toBeGreaterThanOrEqual(baseScore * 1.1);
  });

  it('is deterministic: same seed gives identical plan hash', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const initA = construct(pre, weights, mulberry32(3));
    const resA = anneal(pre, initA, weights, mulberry32(3));

    const initB = construct(pre, weights, mulberry32(3));
    const resB = anneal(pre, initB, weights, mulberry32(3));

    expect(planHash(resA.tableOfGuest)).toBe(planHash(resB.tableOfGuest));
  });

  it('sets timeLimited: true when the time limit stops the run', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const initial = construct(pre, weights, mulberry32(1));
    let ticks = 0;
    const fakeNow = () => {
      ticks += 500;
      return ticks;
    };

    const limitedWeights = {
      ...weights,
      annealing: { ...weights.annealing, timeLimitMs: 1000 },
    };
    const res = anneal(pre, initial, limitedWeights, mulberry32(1), { now: fakeNow });
    expect(res.timeLimited).toBe(true);
    expect(hardViolationsForGuests(pre, res.tableOfGuest)).toEqual([]);
  });
});
