import type { Weights } from '@vivaha/shared';
import type { Party, PreprocessedProblem } from './preprocess';
import type { Rng } from './prng';
import { partyTableScore } from './utility';

function canPlacePartyAtTable(
  pre: PreprocessedProblem,
  party: Party,
  tableId: string,
  loadByTable: Map<string, number>,
  wcByTable: Map<string, number>,
  guestsByTable: Map<string, Set<string>>,
): boolean {
  const tf = pre.tableFeatures.get(tableId)!;
  const tbl = tf.table;
  if (tbl.closed) return false;
  if ((loadByTable.get(tableId) ?? 0) + party.guestIds.length > tbl.capacity) return false;

  if (party.wheelchairCount > 0) {
    if (!tbl.accessible) return false;
    if ((wcByTable.get(tableId) ?? 0) + party.wheelchairCount > tbl.wheelchairSeats.length) {
      return false;
    }
  }

  if (party.pinnedTableIds.length > 0 && !party.pinnedTableIds.includes(tableId)) {
    return false;
  }

  const seated = guestsByTable.get(tableId);
  if (seated && seated.size > 0) {
    for (const gid of party.guestIds) {
      const badSet = pre.cannotByGuest.get(gid);
      if (!badSet) continue;
      for (const bad of badSet) {
        if (seated.has(bad)) return false;
      }
    }
  }

  return true;
}

function partyMaxAge(pre: PreprocessedProblem, party: Party): number {
  let max = -1;
  for (const gid of party.guestIds) {
    const age = pre.guestById.get(gid)!.age;
    if (age > max) max = age;
  }
  return max;
}

export function construct(
  pre: PreprocessedProblem,
  weights: Weights,
  rng: Rng,
): Map<string, string> {
  const tableOfParty = new Map<string, string>();
  const loadByTable = new Map<string, number>();
  const wcByTable = new Map<string, number>();
  const guestsByTable = new Map<string, Set<string>>();

  const place = (party: Party, tableId: string): void => {
    tableOfParty.set(party.id, tableId);
    loadByTable.set(tableId, (loadByTable.get(tableId) ?? 0) + party.guestIds.length);
    wcByTable.set(tableId, (wcByTable.get(tableId) ?? 0) + party.wheelchairCount);
    const set = guestsByTable.get(tableId) ?? new Set<string>();
    for (const gid of party.guestIds) set.add(gid);
    guestsByTable.set(tableId, set);
  };

  // Phase B: Pinned and wheelchair parties are placed first (PRD 7.5, Task 6)
  const priorityParties = pre.parties
    .filter((p) => p.pinnedTableIds.length > 0 || p.wheelchairCount > 0)
    .sort(
      (a, b) =>
        Number(b.pinnedTableIds.length > 0) - Number(a.pinnedTableIds.length > 0) ||
        partyMaxAge(pre, b) - partyMaxAge(pre, a) ||
        b.guestIds.length - a.guestIds.length ||
        a.id.localeCompare(b.id),
    );

  const unplaced = new Set(pre.parties.map((p) => p.id));

  for (const party of priorityParties) {
    let bestTable: string | null = null;
    let bestScore = -Infinity;
    for (const tbl of pre.tables) {
      if (!canPlacePartyAtTable(pre, party, tbl.id, loadByTable, wcByTable, guestsByTable)) continue;
      const s = partyTableScore(pre, party, tbl.id, weights) + rng() * 1e-6;
      if (s > bestScore) {
        bestScore = s;
        bestTable = tbl.id;
      }
    }
    if (!bestTable) throw new Error(`No feasible table for priority party ${party.id}`);
    place(party, bestTable);
    unplaced.delete(party.id);
  }

  // Regret insertion for remaining parties, prioritized by tier (P0..P4) so vulnerable parties get warm tables before fragmentation (PRD 7.4, 7.5)
  const tierRank = { P0: 0, P1: 1, P2: 2, P3: 3, P4: 4 } as const;
  while (unplaced.size > 0) {
    let minTier = 4;
    for (const pid of unplaced) {
      const tr = tierRank[pre.partyById.get(pid)!.tier];
      if (tr < minTier) minTier = tr;
    }

    let chosenParty: Party | null = null;
    let chosenTable: string | null = null;
    let maxRegret = -Infinity;
    let chosenAge = -1;
    let chosenSize = -1;

    for (const pid of unplaced) {
      const party = pre.partyById.get(pid)!;
      if (tierRank[party.tier] !== minTier) continue;
      let best1 = -Infinity;
      let best2 = -Infinity;
      let bestT1: string | null = null;

      for (const tbl of pre.tables) {
        if (!canPlacePartyAtTable(pre, party, tbl.id, loadByTable, wcByTable, guestsByTable)) continue;
        const s = partyTableScore(pre, party, tbl.id, weights) + rng() * 1e-6;
        if (s > best1) {
          best2 = best1;
          best1 = s;
          bestT1 = tbl.id;
        } else if (s > best2) {
          best2 = s;
        }
      }

      if (!bestT1) throw new Error(`No feasible table for party ${party.id}`);
      const regret = best2 === -Infinity ? Infinity : best1 - best2;
      const maxAge = partyMaxAge(pre, party);
      const size = party.guestIds.length;

      const better =
        regret > maxRegret ||
        (regret === maxRegret &&
          (maxAge > chosenAge ||
            (maxAge === chosenAge &&
              (size > chosenSize || (size === chosenSize && (!chosenParty || party.id < chosenParty.id))))));

      if (better) {
        maxRegret = regret;
        chosenParty = party;
        chosenTable = bestT1;
        chosenAge = maxAge;
        chosenSize = size;
      }
    }

    place(chosenParty!, chosenTable!);
    unplaced.delete(chosenParty!.id);
  }

  return tableOfParty;
}
