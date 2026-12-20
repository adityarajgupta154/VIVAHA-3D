import type { Assignment, Guest, HallConfig, TableDef, Tier, Weights } from '@vivaha/shared';
import type { Party, PreprocessedProblem } from './preprocess';
import { canSeatGuestsAt, findBestEjectionForParty, guestMovePenalty, type MovableUnit } from './repairEjection';
import { solve, type SolveResult } from './solve';
import { guestTableScore } from './utility';

export interface UpgradeSuggestion {
  guestId: string;
  tier: Tier;
  fromTableId: string;
  toTableId: string;
  utilityGain: number;
  movePenalty: number;
}

export function runNeighbourhoodStep(
  pre: PreprocessedProblem,
  unplaced: Party[],
  tableOfGuest: Map<string, string>,
  buildOcc: () => {
    guestsByTable: Map<string, Set<string>>;
    lockedAtTable: Map<string, Set<string>>;
    unitsByTable: Map<string, MovableUnit[]>;
  },
  weights: Weights,
  budgetRemaining: number,
): { remaining: Party[]; movesUsed: number } {
  let movesUsed = 0;
  const remaining: Party[] = [];

  for (const p of unplaced) {
    const left = budgetRemaining - movesUsed;
    if (left <= 0) {
      remaining.push(p);
      continue;
    }
    const { guestsByTable, lockedAtTable, unitsByTable } = buildOcc();
    const anchors = pre.tables
      .filter((t) => !t.closed && (p.need < 0.8 || pre.tableFeatures.get(t.id)!.isWarm))
      .slice(0, 6);
    const nbIds = new Set<string>();
    for (const a of anchors) {
      for (const t of pre.tables) {
        if (!t.closed && Math.hypot(t.x - a.x, t.z - a.z) <= 11.2) nbIds.add(t.id);
      }
    }
    const nbLocked = new Map(lockedAtTable);
    for (const t of pre.tables) {
      if (!nbIds.has(t.id)) {
        nbLocked.set(t.id, new Set(guestsByTable.get(t.id) ?? []));
      }
    }
    const nbPlan = findBestEjectionForParty(
      pre,
      p,
      unitsByTable,
      guestsByTable,
      nbLocked,
      weights,
      left,
      false,
    );
    if (nbPlan) {
      for (const m of nbPlan.moves) {
        for (const gid of m.unit.guestIds) tableOfGuest.set(gid, m.toTable);
      }
      for (const gid of p.guestIds) tableOfGuest.set(gid, nbPlan.targetTable);
      movesUsed += nbPlan.movedGuestCount;
    } else {
      remaining.push(p);
    }
  }

  return { remaining, movesUsed };
}

export function runFullResolveStep(
  updatedGuests: Guest[],
  tables: TableDef[],
  hall: HallConfig,
  weights: Weights,
  baseAssignByGuest: Map<string, Assignment>,
  explicitLocked: Set<string>,
  meta: { seed: number; planId: string; eventId: string; createdAt: string; now?: () => number },
): SolveResult {
  const pinnedGuests = updatedGuests.map((g) => {
    if (!explicitLocked.has(g.id)) return g;
    const base = baseAssignByGuest.get(g.id);
    return base ? { ...g, pinned: { tableId: base.tableId, seatIndex: base.seatIndex } } : g;
  });

  let bestRes: SolveResult | null = null;
  let bestObj = -Infinity;
  const restarts = Math.max(1, weights.annealing.restarts);

  for (let r = 0; r < restarts; r++) {
    const candidate = solve({
      guests: pinnedGuests,
      tables,
      hall,
      weights,
      seed: meta.seed + r * 7919,
      planId: meta.planId,
      eventId: meta.eventId,
      createdAt: meta.createdAt,
      now: meta.now,
    });
    if (candidate.plan.status !== 'SUCCEEDED') continue;

    let moved = 0;
    for (const a of candidate.plan.assignments) {
      const b = baseAssignByGuest.get(a.guestId);
      if (b && b.tableId !== a.tableId) moved++;
    }
    const obj = candidate.plan.score.total - weights.stability.fullResolve * moved;
    if (obj > bestObj) {
      bestObj = obj;
      bestRes = candidate;
    }
  }

  return (
    bestRes ??
    solve({
      guests: pinnedGuests,
      tables,
      hall,
      weights,
      seed: meta.seed,
      planId: meta.planId,
      eventId: meta.eventId,
      createdAt: meta.createdAt,
      now: meta.now,
    })
  );
}

export function collectUpgradeSuggestions(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
  guestsByTable: Map<string, Set<string>>,
  weights: Weights,
): UpgradeSuggestion[] {
  const freedWarmTables = pre.tables.filter(
    (t) => !t.closed && pre.tableFeatures.get(t.id)!.isWarm && guestsByTable.get(t.id)!.size < t.capacity,
  );
  if (freedWarmTables.length === 0) return [];

  const suggestions: UpgradeSuggestion[] = [];
  for (const g of pre.guests) {
    const tier = pre.guestTier.get(g.id)!;
    if (tier !== 'P0' && tier !== 'P1') continue;
    const curTable = tableOfGuest.get(g.id)!;
    if (pre.tableFeatures.get(curTable)!.isWarm) continue;

    for (const warmTbl of freedWarmTables) {
      if (!canSeatGuestsAt(pre, [g.id], warmTbl, guestsByTable.get(warmTbl.id)!)) continue;
      const utilityGain =
        guestTableScore(pre, g, warmTbl.id, weights) -
        guestTableScore(pre, g, curTable, weights);
      const movePenalty = guestMovePenalty(pre, g.id, weights);
      if (utilityGain > 0) {
        suggestions.push({
          guestId: g.id,
          tier,
          fromTableId: curTable,
          toTableId: warmTbl.id,
          utilityGain,
          movePenalty,
        });
        break;
      }
    }
  }
  suggestions.sort((a, b) => b.utilityGain - a.utilityGain);
  return suggestions;
}
