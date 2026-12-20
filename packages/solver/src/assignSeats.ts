import type { Assignment, Guest, TableDef, Weights } from '@vivaha/shared';
import { hungarian } from './hungarian';
import type { PreprocessedProblem } from './preprocess';
import { viewWeightFor } from './utility';

const DEFAULT_SEAT_WEIGHTS = {
  backTurnedPenalty: 100,
  aisleBonus: 4,
  adjacentBonus: 10,
};

function aisleSeatsFor(table: TableDef, pre: PreprocessedProblem): number[] {
  return table.x < 0
    ? pre.hall.tables.wheelchairSeats.left
    : pre.hall.tables.wheelchairSeats.right;
}

function buildAdjacencyPairs(guests: Guest[]): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  const paired = new Set<number>();

  // Parent-child pairs in the same group
  for (let i = 0; i < guests.length; i++) {
    if (guests[i].age >= 18) continue;
    const parentIdx = guests.findIndex(
      (p, idx) => idx !== i && p.age >= 18 && p.groupId && p.groupId === guests[i].groupId,
    );
    if (parentIdx >= 0) {
      pairs.push([parentIdx, i]);
      paired.add(i);
    }
  }

  // Couples (same groupId, close adult ages)
  for (let i = 0; i < guests.length; i++) {
    if (paired.has(i) || guests[i].age < 18) continue;
    for (let j = i + 1; j < guests.length; j++) {
      if (paired.has(j) || guests[j].age < 18) continue;
      if (
        guests[i].groupId &&
        guests[i].groupId === guests[j].groupId &&
        Math.abs(guests[i].age - guests[j].age) <= 15
      ) {
        pairs.push([i, j]);
        paired.add(i);
        paired.add(j);
        break;
      }
    }
  }
  return pairs;
}

function isAdjacentSeat(a: number, b: number, cap: number): boolean {
  const diff = Math.abs(a - b);
  return diff === 1 || diff === cap - 1;
}

export function assignSeats(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
  weights: Weights,
): Assignment[] {
  const seatW = weights.seat ?? DEFAULT_SEAT_WEIGHTS;
  const cap = pre.hall.tables.seatsPerTable;

  const guestsByTable = new Map<string, Guest[]>();
  for (const g of pre.guests) {
    const tId = tableOfGuest.get(g.id);
    if (!tId) continue;
    const list = guestsByTable.get(tId) ?? [];
    list.push(g);
    guestsByTable.set(tId, list);
  }

  const assignments: Assignment[] = [];

  for (const table of pre.tables) {
    const tGuests = (guestsByTable.get(table.id) ?? []).slice().sort((a, b) => a.id.localeCompare(b.id));
    if (tGuests.length === 0) continue;

    const views = pre.seatViews.get(table.id)!;
    const aisleSeats = aisleSeatsFor(table, pre);

    // Build 10 x 10 cost matrix (pad dummy empty rows with cost 0)
    const matrix: number[][] = Array.from({ length: cap }, (_, rowIdx) => {
      if (rowIdx >= tGuests.length) {
        return new Array<number>(cap).fill(0);
      }
      const g = tGuests[rowIdx];
      const tier = pre.guestTier.get(g.id)!;
      const wv = viewWeightFor(tier, g.vip, weights);

      return Array.from({ length: cap }, (__, sIdx) => {
        if (g.pinned?.seatIndex !== undefined && g.pinned.seatIndex !== sIdx) return Infinity;
        if (g.wheelchair && !table.wheelchairSeats.includes(sIdx)) return Infinity;

        const view = views[sIdx];
        let cost = -(wv * view.score) / 100;
        if (tier === 'P0' && view.band === 'Back-turned') {
          cost += seatW.backTurnedPenalty;
        }
        if (tier === 'P0' && aisleSeats.includes(sIdx)) {
          cost -= seatW.aisleBonus;
        }
        return cost;
      });
    });

    const cols = hungarian(matrix);
    const seatOfRow = cols.slice(0, tGuests.length);
    const occupantOfSeat = new Array<number>(cap).fill(-1);
    seatOfRow.forEach((sIdx, rIdx) => {
      occupantOfSeat[sIdx] = rIdx;
    });

    // Post-Hungarian adjacency pass for couples & parent-child pairs
    const pairs = buildAdjacencyPairs(tGuests);
    const canSit = (rIdx: number, sIdx: number): boolean =>
      rIdx < 0 || Number.isFinite(matrix[rIdx][sIdx]);

    const totalCost = (): number => {
      let c = 0;
      for (let r = 0; r < tGuests.length; r++) c += matrix[r][seatOfRow[r]];
      for (const [a, b] of pairs) {
        if (isAdjacentSeat(seatOfRow[a], seatOfRow[b], cap)) c -= seatW.adjacentBonus;
      }
      return c;
    };

    let currentCost = totalCost();
    for (const [a, b] of pairs) {
      if (isAdjacentSeat(seatOfRow[a], seatOfRow[b], cap)) continue;
      const sa = seatOfRow[a];
      const sb = seatOfRow[b];
      const candidates = [(sa + 1) % cap, (sa - 1 + cap) % cap];

      let bestSwap: { partnerSeat: number; targetSeat: number; cost: number } | null = null;
      for (const cand of candidates) {
        if (cand === sb) continue;
        const otherRow = occupantOfSeat[cand];
        if (!canSit(a, sa) || !canSit(b, cand) || !canSit(otherRow, sb)) continue;

        // Swap row b (at sb) with otherRow (at cand)
        seatOfRow[b] = cand;
        occupantOfSeat[cand] = b;
        occupantOfSeat[sb] = otherRow;
        if (otherRow >= 0) seatOfRow[otherRow] = sb;

        const nextCost = totalCost();
        if (nextCost < currentCost && (!bestSwap || nextCost < bestSwap.cost)) {
          bestSwap = { partnerSeat: sb, targetSeat: cand, cost: nextCost };
        }

        // Revert
        seatOfRow[b] = sb;
        occupantOfSeat[sb] = b;
        occupantOfSeat[cand] = otherRow;
        if (otherRow >= 0) seatOfRow[otherRow] = cand;
      }

      if (bestSwap) {
        const otherRow = occupantOfSeat[bestSwap.targetSeat];
        seatOfRow[b] = bestSwap.targetSeat;
        occupantOfSeat[bestSwap.targetSeat] = b;
        occupantOfSeat[bestSwap.partnerSeat] = otherRow;
        if (otherRow >= 0) seatOfRow[otherRow] = bestSwap.partnerSeat;
        currentCost = bestSwap.cost;
      }
    }

    for (let r = 0; r < tGuests.length; r++) {
      assignments.push({
        guestId: tGuests[r].id,
        tableId: table.id,
        seatIndex: seatOfRow[r],
      });
    }
  }

  assignments.sort((a, b) => a.guestId.localeCompare(b.guestId));
  return assignments;
}
