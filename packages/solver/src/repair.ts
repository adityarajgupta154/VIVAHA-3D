import type {
  Assignment,
  Delta,
  Guest,
  HallConfig,
  MovedGuest,
  Plan,
  SeatRef,
  TableDef,
  Tier,
  Weights,
} from '@vivaha/shared';
import { planHash } from './anneal';
import { assignSeats } from './assignSeats';
import { finalize, type WeakDecision } from './finalize';
import { necessaryChecks } from './necessaryChecks';
import { applyDeltaToGuests, preprocess, type Party, type PreprocessedProblem } from './preprocess';
import {
  canSeatGuestsAt,
  findBestEjectionForParty,
  guestMovePenalty,
  type MovableUnit,
} from './repairEjection';
import {
  collectUpgradeSuggestions,
  runFullResolveStep,
  runNeighbourhoodStep,
  type UpgradeSuggestion,
} from './repairSteps';
import { guestTableScore } from './utility';

export interface RepairInput {
  guests: Guest[];
  tables: TableDef[];
  hall: HallConfig;
  weights: Weights;
  baselinePlan: Plan;
  delta: Delta;
  lockedGuestIds?: string[];
  maxMoves?: number;
  seed?: number;
  planId?: string;
  eventId?: string;
  createdAt?: string;
  now?: () => number;
}

export interface RepairResult {
  plan: Plan;
  movedGuests: MovedGuest[];
  movedByTier: Record<Tier, number>;
  movedP0: number;
  stabilityScore: number;
  upgradeSuggestions: UpgradeSuggestion[];
  repairedWithFullResolve: boolean;
  repairOutcome: 'INCREMENTAL' | 'REPAIRED_WITH_FULL_RESOLVE';
  weakest: WeakDecision[];
  hash: string;
}

const TIER_RANK: Record<Tier, number> = { P0: 0, P1: 1, P2: 2, P3: 3, P4: 4 };

function buildOccupancy(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
  lockedGuests: Set<string>,
  weights: Weights,
): {
  guestsByTable: Map<string, Set<string>>;
  lockedAtTable: Map<string, Set<string>>;
  unitsByTable: Map<string, MovableUnit[]>;
} {
  const guestsByTable = new Map<string, Set<string>>();
  const lockedAtTable = new Map<string, Set<string>>();
  const unitsByTable = new Map<string, MovableUnit[]>();

  for (const t of pre.tables) {
    guestsByTable.set(t.id, new Set<string>());
    lockedAtTable.set(t.id, new Set<string>());
    unitsByTable.set(t.id, []);
  }

  for (const [gid, tId] of tableOfGuest) {
    guestsByTable.get(tId)?.add(gid);
    if (lockedGuests.has(gid)) lockedAtTable.get(tId)?.add(gid);
  }

  for (const p of pre.parties) {
    const tablesForParty = new Set(
      p.guestIds.map((gid) => tableOfGuest.get(gid)).filter((x): x is string => Boolean(x)),
    );
    if (tablesForParty.size !== 1) continue;
    const tId = [...tablesForParty][0];
    if (p.guestIds.some((gid) => lockedGuests.has(gid))) continue;

    let wcCount = 0;
    let penalty = 0;
    for (const gid of p.guestIds) {
      if (pre.guestById.get(gid)?.wheelchair) wcCount++;
      penalty += guestMovePenalty(pre, gid, weights);
    }
    unitsByTable.get(tId)!.push({
      id: p.id,
      guestIds: [...p.guestIds],
      tableId: tId,
      wcCount,
      penalty,
    });
  }

  return { guestsByTable, lockedAtTable, unitsByTable };
}

export function repair(input: RepairInput): RepairResult {
  const seed = input.seed ?? input.baselinePlan.seed ?? 1;
  const maxMoves = input.maxMoves ?? 10;
  const planId = input.planId ?? `repair-${seed}`;
  const eventId = input.eventId ?? input.baselinePlan.eventId;
  const createdAt = input.createdAt ?? '1970-01-01T00:00:00.000Z';

  // Step 1: apply cancellations/delta to guests & preprocess
  const updatedGuests = applyDeltaToGuests(input.guests, input.delta);
  const pre = preprocess(updatedGuests, input.tables, input.hall);
  const infeasible = necessaryChecks(pre);
  const emptyMovedByTier: Record<Tier, number> = { P0: 0, P1: 0, P2: 0, P3: 0, P4: 0 };

  if (infeasible.length > 0) {
    const openTables = pre.tables.filter((t) => !t.closed);
    return {
      plan: {
        planId,
        eventId,
        status: 'INFEASIBLE',
        mode: 'incremental',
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
        infeasibleReasons: infeasible.map((i) => `${i.reason}: ${i.message} ${i.fix}`),
      },
      movedGuests: [],
      movedByTier: emptyMovedByTier,
      movedP0: 0,
      stabilityScore: 0,
      upgradeSuggestions: [],
      repairedWithFullResolve: false,
      repairOutcome: 'INCREMENTAL',
      weakest: [],
      hash: 'infeasible',
    };
  }

  const baseAssignByGuest = new Map<string, Assignment>();
  for (const a of input.baselinePlan.assignments) {
    if (pre.guestById.has(a.guestId)) baseAssignByGuest.set(a.guestId, a);
  }

  const explicitLocked = new Set(input.lockedGuestIds ?? []);
  const lockedGuests = new Set<string>(explicitLocked);
  for (const g of pre.guests) {
    if (g.pinned || baseAssignByGuest.get(g.id)?.manual) lockedGuests.add(g.id);
    if (pre.guestTier.get(g.id) === 'P0' && baseAssignByGuest.has(g.id)) lockedGuests.add(g.id);
  }

  const tableOfGuest = new Map<string, string>();
  for (const [gid, a] of baseAssignByGuest) tableOfGuest.set(gid, a.tableId);

  const newParties: Party[] = pre.parties
    .filter((p) => p.guestIds.some((gid) => !baseAssignByGuest.has(gid)))
    .sort(
      (a, b) =>
        TIER_RANK[a.tier] - TIER_RANK[b.tier] ||
        b.guestIds.length - a.guestIds.length ||
        a.id.localeCompare(b.id),
    );

  // Step 2: Zero-move placement
  const unplaced: Party[] = [];
  for (const p of newParties) {
    const { guestsByTable } = buildOccupancy(pre, tableOfGuest, lockedGuests, input.weights);
    const preferWarm = p.need >= 0.8;
    let bestTable: string | null = null;
    let bestGain = -Infinity;

    for (const tbl of pre.tables) {
      if (preferWarm && !pre.tableFeatures.get(tbl.id)!.isWarm) continue;
      if (!canSeatGuestsAt(pre, p.guestIds, tbl, guestsByTable.get(tbl.id)!)) continue;
      const gain = p.guestIds.reduce(
        (s, gid) => s + guestTableScore(pre, pre.guestById.get(gid)!, tbl.id, input.weights),
        0,
      );
      if (gain > bestGain) {
        bestGain = gain;
        bestTable = tbl.id;
      }
    }

    if (bestTable) {
      for (const gid of p.guestIds) tableOfGuest.set(gid, bestTable);
    } else {
      unplaced.push(p);
    }
  }

  // Step 3: Ejection search (budgets 1, 2, 3, 5, 8 up to maxMoves)
  let movesUsed = 0;
  const stillUnplaced: Party[] = [];
  const baseBudgets = [1, 2, 3, 5, 8, maxMoves].filter(
    (b, idx, arr) => b > 0 && b <= maxMoves && arr.indexOf(b) === idx,
  );

  for (const p of unplaced) {
    const { guestsByTable, lockedAtTable, unitsByTable } = buildOccupancy(
      pre,
      tableOfGuest,
      lockedGuests,
      input.weights,
    );

    let chosenPlan = null;
    for (const warmOnly of p.need >= 0.8 ? [true, false] : [false]) {
      for (const k of baseBudgets) {
        const budgetLeft = Math.min(k, maxMoves - movesUsed);
        if (budgetLeft <= 0) break;
        const plan = findBestEjectionForParty(
          pre,
          p,
          unitsByTable,
          guestsByTable,
          lockedAtTable,
          input.weights,
          budgetLeft,
          warmOnly,
        );
        if (plan) {
          chosenPlan = plan;
          break;
        }
      }
      if (chosenPlan) break;
    }

    if (chosenPlan) {
      for (const m of chosenPlan.moves) {
        for (const gid of m.unit.guestIds) tableOfGuest.set(gid, m.toTable);
      }
      for (const gid of p.guestIds) tableOfGuest.set(gid, chosenPlan.targetTable);
      movesUsed += chosenPlan.movedGuestCount;
    } else {
      stillUnplaced.push(p);
    }
  }

  // Step 4: Neighbourhood anneal
  const nbRes =
    stillUnplaced.length > 0 && maxMoves - movesUsed > 0
      ? runNeighbourhoodStep(
          pre,
          stillUnplaced,
          tableOfGuest,
          () => buildOccupancy(pre, tableOfGuest, lockedGuests, input.weights),
          input.weights,
          maxMoves - movesUsed,
        )
      : { remaining: stillUnplaced, movesUsed: 0 };

  // Step 5: Full re-solve fallback with stability weight 20
  let repairedWithFullResolve = false;
  let finalAssignments: Assignment[] | null = null;

  if (nbRes.remaining.length > 0) {
    repairedWithFullResolve = true;
    const fullRes = runFullResolveStep(
      updatedGuests,
      input.tables,
      input.hall,
      input.weights,
      baseAssignByGuest,
      explicitLocked,
      { seed, planId, eventId, createdAt, now: input.now },
    );
    if (fullRes.plan.status !== 'SUCCEEDED') {
      return {
        plan: { ...fullRes.plan, mode: 'incremental' },
        movedGuests: [],
        movedByTier: emptyMovedByTier,
        movedP0: 0,
        stabilityScore: 0,
        upgradeSuggestions: [],
        repairedWithFullResolve: true,
        repairOutcome: 'REPAIRED_WITH_FULL_RESOLVE',
        weakest: fullRes.weakest,
        hash: fullRes.hash,
      };
    }
    finalAssignments = fullRes.plan.assignments;
    for (const a of finalAssignments) tableOfGuest.set(a.guestId, a.tableId);
  }

  // Seat assignment preserving unmoved seats on untouched tables
  if (!finalAssignments) {
    const dirtyTables = new Set<string>();
    for (const g of pre.guests) {
      const tId = tableOfGuest.get(g.id)!;
      const baseA = baseAssignByGuest.get(g.id);
      if (!baseA || baseA.tableId !== tId) dirtyTables.add(tId);
    }

    const keptAssignments: Assignment[] = [];
    const dirtyGuestMap = new Map<string, string>();
    for (const g of pre.guests) {
      const tId = tableOfGuest.get(g.id)!;
      if (dirtyTables.has(tId)) dirtyGuestMap.set(g.id, tId);
      else keptAssignments.push({ ...baseAssignByGuest.get(g.id)! });
    }

    const dirtyPre: PreprocessedProblem = {
      ...pre,
      guests: pre.guests.filter((g) => dirtyGuestMap.has(g.id)),
    };
    const seatedDirty =
      dirtyGuestMap.size > 0 ? assignSeats(dirtyPre, dirtyGuestMap, input.weights) : [];
    finalAssignments = [...keptAssignments, ...seatedDirty].sort((a, b) =>
      a.guestId.localeCompare(b.guestId),
    );
  }

  // Step 7: movedGuests[], movedByTier, stabilityScore
  const movedGuests: MovedGuest[] = [];
  const movedByTier: Record<Tier, number> = { P0: 0, P1: 0, P2: 0, P3: 0, P4: 0 };
  let stabilityScore = 0;

  for (const a of finalAssignments) {
    const baseA = baseAssignByGuest.get(a.guestId);
    if (!baseA || baseA.tableId === a.tableId) continue;
    const tier = pre.guestTier.get(a.guestId)!;
    movedByTier[tier]++;
    const from: SeatRef = { tableId: baseA.tableId, index: baseA.seatIndex };
    const to: SeatRef = { tableId: a.tableId, index: a.seatIndex };
    movedGuests.push({
      guestId: a.guestId,
      from,
      to,
      tier,
      reason: repairedWithFullResolve
        ? `Full re-solve relocated from ${from.tableId} to ${to.tableId}`
        : `Relocated from ${from.tableId} to ${to.tableId} to accommodate late RSVP`,
    });
    stabilityScore += repairedWithFullResolve
      ? input.weights.stability.fullResolve
      : guestMovePenalty(pre, a.guestId, input.weights);
  }

  // Step 6: Upgrade pass
  const upgradeSuggestions =
    input.delta.removeGuestIds.length > 0
      ? collectUpgradeSuggestions(
          pre,
          tableOfGuest,
          buildOccupancy(pre, tableOfGuest, lockedGuests, input.weights).guestsByTable,
          input.weights,
        )
      : [];

  const { plan, weakest } = finalize(pre, finalAssignments, input.weights, {
    planId,
    eventId,
    mode: 'incremental',
    seed,
    createdAt,
  });

  plan.movedGuests = movedGuests;
  if (repairedWithFullResolve) plan.stage = 'REPAIRED_WITH_FULL_RESOLVE';
  if (plan.violations.length > 0) plan.status = 'FAILED';

  return {
    plan,
    movedGuests,
    movedByTier,
    movedP0: movedByTier.P0,
    stabilityScore,
    upgradeSuggestions,
    repairedWithFullResolve,
    repairOutcome: repairedWithFullResolve ? 'REPAIRED_WITH_FULL_RESOLVE' : 'INCREMENTAL',
    weakest,
    hash: planHash(tableOfGuest),
  };
}
