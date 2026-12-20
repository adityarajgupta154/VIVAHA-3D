import type { TableDef, Weights } from '@vivaha/shared';
import type { Party, PreprocessedProblem } from './preprocess';
import { guestTableScore } from './utility';

export interface MovableUnit {
  id: string;
  guestIds: string[];
  tableId: string;
  wcCount: number;
  penalty: number;
}

export interface EjectionMove {
  unit: MovableUnit;
  fromTable: string;
  toTable: string;
}

export interface EjectionPlan {
  targetTable: string;
  moves: EjectionMove[];
  movedGuestCount: number;
  cost: number;
}

export function guestMovePenalty(
  pre: PreprocessedProblem,
  guestId: string,
  weights: Weights,
): number {
  const tier = pre.guestTier.get(guestId)!;
  const mult =
    tier === 'P0'
      ? weights.stability.p0Multiplier
      : tier === 'P1'
        ? weights.stability.p1Multiplier
        : 1;
  return weights.stability.perMove * mult;
}

export function canSeatGuestsAt(
  pre: PreprocessedProblem,
  guestIds: string[],
  table: TableDef,
  tableGuests: Set<string>,
): boolean {
  if (table.closed) return false;
  if (tableGuests.size + guestIds.length > table.capacity) return false;

  let wcAdding = 0;
  for (const gid of guestIds) {
    const g = pre.guestById.get(gid)!;
    if (g.pinned && g.pinned.tableId !== table.id) return false;
    if (g.wheelchair) wcAdding++;
    const badSet = pre.cannotByGuest.get(gid);
    if (badSet) {
      for (const bad of badSet) {
        if (tableGuests.has(bad)) return false;
      }
    }
  }
  if (wcAdding > 0) {
    if (!table.accessible) return false;
    let existingWc = 0;
    for (const seatedId of tableGuests) {
      if (pre.guestById.get(seatedId)?.wheelchair) existingWc++;
    }
    if (existingWc + wcAdding > table.wheelchairSeats.length) return false;
  }
  return true;
}

function unitLoss(
  pre: PreprocessedProblem,
  unit: MovableUnit,
  fromTable: string,
  toTable: string,
  weights: Weights,
): number {
  let scoreDiff = 0;
  for (const gid of unit.guestIds) {
    const g = pre.guestById.get(gid)!;
    scoreDiff += guestTableScore(pre, g, fromTable, weights) - guestTableScore(pre, g, toTable, weights);
  }
  return unit.penalty + Math.max(0, scoreDiff);
}

function canEnterWithIncoming(
  pre: PreprocessedProblem,
  incomingIds: string[],
  tableGuests: Set<string>,
): boolean {
  for (const gid of incomingIds) {
    const badSet = pre.cannotByGuest.get(gid);
    if (!badSet) continue;
    for (const bad of badSet) {
      if (tableGuests.has(bad)) return false;
    }
  }
  return true;
}

export function findBestEjectionForParty(
  pre: PreprocessedProblem,
  incoming: Party,
  unitsByTable: Map<string, MovableUnit[]>,
  guestsByTable: Map<string, Set<string>>,
  lockedAtTable: Map<string, Set<string>>,
  weights: Weights,
  maxBudget: number,
  warmOnly: boolean,
): EjectionPlan | null {
  const tableById = new Map(pre.tables.map((t) => [t.id, t]));
  const candidates = pre.tables
    .filter((t) => {
      if (t.closed) return false;
      if (incoming.pinnedTableIds.length > 0 && !incoming.pinnedTableIds.includes(t.id)) return false;
      if (incoming.wheelchairCount > 0 && (!t.accessible || incoming.wheelchairCount > t.wheelchairSeats.length)) {
        return false;
      }
      const tf = pre.tableFeatures.get(t.id)!;
      if (warmOnly && !tf.isWarm) return false;
      const locked = lockedAtTable.get(t.id) ?? new Set<string>();
      if (locked.size + incoming.guestIds.length > t.capacity) return false;
      let lockedWc = 0;
      for (const lid of locked) {
        if (pre.guestById.get(lid)?.wheelchair) lockedWc++;
      }
      if (incoming.wheelchairCount > 0 && lockedWc + incoming.wheelchairCount > t.wheelchairSeats.length) {
        return false;
      }
      return canEnterWithIncoming(pre, incoming.guestIds, locked);
    })
    .sort((a, b) => b.warmth - a.warmth || a.id.localeCompare(b.id));

  let globalBest: EjectionPlan | null = null;

  for (const target of candidates) {
    const tGuests = new Set(guestsByTable.get(target.id) ?? []);
    const movable = (unitsByTable.get(target.id) ?? []).slice().sort((a, b) => a.penalty - b.penalty);

    // Mandatory ejections (cannotSitWith incoming, or excess capacity/wheelchair)
    const mandatoryIds = new Set<string>();
    for (const u of movable) {
      const clashes = u.guestIds.some((gid) =>
        incoming.guestIds.some((inc) => pre.cannotByGuest.get(inc)?.has(gid) ?? false),
      );
      if (clashes) mandatoryIds.add(u.id);
    }

    const freeAfterRemove = (removedIds: Set<string>): boolean => {
      const remaining = new Set(tGuests);
      for (const u of movable) {
        if (removedIds.has(u.id)) {
          for (const gid of u.guestIds) remaining.delete(gid);
        }
      }
      return canSeatGuestsAt(pre, incoming.guestIds, target, remaining);
    };

    // Depth-1 / Depth-2 relocation search for a chosen ejected set
    const findRelocations = (ejected: MovableUnit[], budgetLeft: number): EjectionPlan | null => {
      const totalEjectedGuests = ejected.reduce((s, u) => s + u.guestIds.length, 0);
      if (totalEjectedGuests > budgetLeft) return null;

      // Clone mutable occupancy excluding ejected from target
      const simGuests = new Map<string, Set<string>>();
      for (const t of pre.tables) simGuests.set(t.id, new Set(guestsByTable.get(t.id) ?? []));
      for (const u of ejected) {
        for (const gid of u.guestIds) simGuests.get(target.id)!.delete(gid);
      }

      const moves: EjectionMove[] = [];
      let totalMoved = totalEjectedGuests;
      let totalCost = 0;

      for (const u of ejected) {
        // Depth 1: direct placement into a non-target table with space
        let bestMove: { toTable: string; cost: number; displaced?: EjectionMove } | null = null;
        for (const dest of pre.tables) {
          if (dest.id === target.id || dest.closed) continue;
          if (canSeatGuestsAt(pre, u.guestIds, dest, simGuests.get(dest.id)!)) {
            const c = unitLoss(pre, u, target.id, dest.id, weights);
            if (!bestMove || c < bestMove.cost) bestMove = { toTable: dest.id, cost: c };
          }
        }

        // Depth 2: displace 1 movable unit from dest to a 3rd table if depth-1 failed and budget allows
        if (!bestMove) {
          for (const mid of pre.tables) {
            if (mid.id === target.id || mid.closed) continue;
            const midUnits = (unitsByTable.get(mid.id) ?? []).filter(
              (v) => totalMoved + v.guestIds.length <= budgetLeft,
            );
            for (const v of midUnits) {
              const midAfter = new Set(simGuests.get(mid.id)!);
              for (const gid of v.guestIds) midAfter.delete(gid);
              if (!canSeatGuestsAt(pre, u.guestIds, mid, midAfter)) continue;

              for (const dest3 of pre.tables) {
                if (dest3.id === target.id || dest3.id === mid.id || dest3.closed) continue;
                if (!canSeatGuestsAt(pre, v.guestIds, dest3, simGuests.get(dest3.id)!)) continue;
                const c =
                  unitLoss(pre, u, target.id, mid.id, weights) +
                  unitLoss(pre, v, mid.id, dest3.id, weights);
                if (!bestMove || c < bestMove.cost) {
                  bestMove = {
                    toTable: mid.id,
                    cost: c,
                    displaced: { unit: v, fromTable: mid.id, toTable: dest3.id },
                  };
                }
              }
            }
          }
        }

        if (!bestMove) return null;

        if (bestMove.displaced) {
          const d = bestMove.displaced;
          for (const gid of d.unit.guestIds) {
            simGuests.get(d.fromTable)!.delete(gid);
            simGuests.get(d.toTable)!.add(gid);
          }
          totalMoved += d.unit.guestIds.length;
          moves.push(d);
        }
        for (const gid of u.guestIds) simGuests.get(bestMove.toTable)!.add(gid);
        moves.push({ unit: u, fromTable: target.id, toTable: bestMove.toTable });
        totalCost += bestMove.cost;
      }

      if (totalMoved > budgetLeft) return null;
      return { targetTable: target.id, moves, movedGuestCount: totalMoved, cost: totalCost };
    };

    // Enumerate small valid subsets of movable units up to maxBudget
    const mandatoryUnits = movable.filter((u) => mandatoryIds.has(u.id));
    const optionalUnits = movable.filter((u) => !mandatoryIds.has(u.id));
    const chosen: MovableUnit[] = [...mandatoryUnits];
    const baseGuests = chosen.reduce((s, u) => s + u.guestIds.length, 0);

    const searchSubset = (idx: number, curGuests: number): void => {
      if (curGuests > maxBudget) return;
      if (globalBest && curGuests > globalBest.movedGuestCount) return;

      const chosenSet = new Set(chosen.map((u) => u.id));
      if (freeAfterRemove(chosenSet)) {
        const plan = findRelocations(chosen, maxBudget);
        if (plan && (!globalBest || plan.cost < globalBest.cost)) {
          globalBest = plan;
        }
        return;
      }
      if (idx >= optionalUnits.length) return;

      // Include optionalUnits[idx]
      chosen.push(optionalUnits[idx]);
      searchSubset(idx + 1, curGuests + optionalUnits[idx].guestIds.length);
      chosen.pop();

      // Exclude optionalUnits[idx]
      searchSubset(idx + 1, curGuests);
    };

    if (tableById.has(target.id) && baseGuests <= maxBudget) {
      searchSubset(0, baseGuests);
    }
  }

  return globalBest;
}
