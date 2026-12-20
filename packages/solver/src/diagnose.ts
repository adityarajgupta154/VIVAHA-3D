import type { Guest, TableDef, Weights } from '@vivaha/shared';
import { construct } from './construct';
import { necessaryChecks } from './necessaryChecks';
import { preprocess, type PreprocessedProblem } from './preprocess';
import type { Rng } from './prng';

function tryFeasibleConstruct(
  guests: Guest[],
  tables: TableDef[],
  pre: PreprocessedProblem,
  weights: Weights,
  rng: Rng,
): boolean {
  const relaxedPre = preprocess(guests, tables, pre.hall);
  if (necessaryChecks(relaxedPre).length > 0) return false;
  try {
    construct(relaxedPre, weights, rng);
    return true;
  } catch {
    return false;
  }
}

export function diagnose(
  pre: PreprocessedProblem,
  weights: Weights,
  rng: Rng,
): string[] {
  const issues = necessaryChecks(pre);
  if (issues.length > 0) {
    return issues.map((i) => `${i.reason}: ${i.message} ${i.fix}`);
  }

  const reasons: string[] = [];

  // Relax one hard constraint at a time (PRD 7.8)
  const noCannot = pre.guests.map((g) => ({ ...g, cannotSitWith: [] }));
  if (tryFeasibleConstruct(noCannot, pre.tables, pre, weights, rng)) {
    reasons.push('cannotSitWith rules conflict with available table capacities or other groups.');
  }

  const noMust = pre.guests.map((g) => ({ ...g, mustSitWith: [] }));
  if (tryFeasibleConstruct(noMust, pre.tables, pre, weights, rng)) {
    reasons.push('mustSitWith groups cannot fit together without violating capacity or separation rules.');
  }

  const noPins = pre.guests.map((g) => ({ ...g, pinned: undefined }));
  if (tryFeasibleConstruct(noPins, pre.tables, pre, weights, rng)) {
    reasons.push('Pinned guest placements block remaining parties from fitting.');
  }

  const allAccessible = pre.tables.map((t) => ({
    ...t,
    accessible: true,
    wheelchairSeats: t.wheelchairSeats.length > 0 ? t.wheelchairSeats : [0, 1],
  }));
  if (tryFeasibleConstruct(pre.guests, allAccessible, pre, weights, rng)) {
    reasons.push('Accessible tables cannot accommodate all wheelchair parties with current groupings.');
  }

  const allOpen = pre.tables.map((t) => ({ ...t, closed: false }));
  if (tryFeasibleConstruct(pre.guests, allOpen, pre, weights, rng)) {
    reasons.push('Closed tables leave too little room for the remaining party sizes.');
  }

  if (reasons.length === 0) {
    reasons.push('Multiple hard constraints conflict simultaneously; relax pins, separation rules, or open another table.');
  }
  return reasons;
}
