import type { Guest, HallConfig, Plan, TableDef, Weights } from '@vivaha/shared';
import { anneal, planHash } from './anneal';
import { assignSeats } from './assignSeats';
import { construct } from './construct';
import { diagnose } from './diagnose';
import { finalize, type WeakDecision } from './finalize';
import { necessaryChecks } from './necessaryChecks';
import { preprocess } from './preprocess';
import { mulberry32 } from './prng';
import { hardViolationsForGuests } from './validate';

export interface SolveInput {
  guests: Guest[];
  tables: TableDef[];
  hall: HallConfig;
  weights: Weights;
  seed?: number;
  planId?: string;
  eventId?: string;
  createdAt?: string;
  now?: () => number;
}

export interface SolveResult {
  plan: Plan;
  weakest: WeakDecision[];
  hash: string;
}

export function solve(input: SolveInput): SolveResult {
  const seed = input.seed ?? 1;
  const planId = input.planId ?? `plan-${seed}`;
  const eventId = input.eventId ?? 'event-1';
  const createdAt = input.createdAt ?? '1970-01-01T00:00:00.000Z';

  const pre = preprocess(input.guests, input.tables, input.hall);
  const infeasible = necessaryChecks(pre);

  const makeInfeasible = (reasons: string[]): SolveResult => {
    const openTables = pre.tables.filter((t) => !t.closed);
    return {
      plan: {
        planId,
        eventId,
        status: 'INFEASIBLE',
        mode: 'full',
        seed,
        createdAt,
        assignments: [],
        violations: [],
        score: { total: 0, breakdown: {} },
        scarcity: pre.scarcity,
        explanations: [],
        stats: {
          guests: pre.guests.length,
          tables: openTables.length,
          seatsPerTable: input.hall.tables.seatsPerTable,
          assigned: 0,
          emptySeats: openTables.reduce((s, t) => s + t.capacity, 0),
        },
        infeasibleReasons: reasons,
      },
      weakest: [],
      hash: 'infeasible',
    };
  };

  if (infeasible.length > 0) {
    return makeInfeasible(infeasible.map((i) => `${i.reason}: ${i.message} ${i.fix}`));
  }

  let bestTableMap: Map<string, string> | null = null;
  let bestUtil = -Infinity;
  let anyTimeLimited = false;

  const restarts = Math.max(1, input.weights.annealing.restarts);
  for (let attempt = 0; attempt < restarts; attempt++) {
    const rng = mulberry32(seed + attempt * 7919);
    let initial: Map<string, string>;
    try {
      initial = construct(pre, input.weights, rng);
    } catch {
      continue;
    }
    const annealed = anneal(pre, initial, input.weights, rng, { now: input.now });
    if (annealed.timeLimited) anyTimeLimited = true;
    if (
      hardViolationsForGuests(pre, annealed.tableOfGuest).length === 0 &&
      (!bestTableMap || annealed.bestUtility > bestUtil)
    ) {
      bestTableMap = annealed.tableOfGuest;
      bestUtil = annealed.bestUtility;
    }
  }

  if (!bestTableMap) {
    return makeInfeasible(diagnose(pre, input.weights, mulberry32(seed)));
  }

  const assignments = assignSeats(pre, bestTableMap, input.weights);
  const { plan, weakest } = finalize(pre, assignments, input.weights, {
    planId,
    eventId,
    mode: 'full',
    seed,
    createdAt,
    timeLimited: anyTimeLimited,
  });

  // Safety guarantee (PRD 11.1 Rule 9): never return SUCCEEDED with any hard violation
  if (plan.violations.length > 0) {
    plan.status = 'FAILED';
  }

  return {
    plan,
    weakest,
    hash: planHash(bestTableMap),
  };
}
