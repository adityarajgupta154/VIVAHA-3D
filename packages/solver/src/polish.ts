import type { PreprocessedProblem } from './preprocess';

export interface PolishMove {
  gIdx: number;
  fromT: number;
  toT: number;
}

export interface PolishContext {
  pre: PreprocessedProblem;
  openTableIndices: number[];
  guestTable: Int16Array;
  bestGuestTable: Int16Array;
  tableLoad: Int16Array;
  tableWc: Int16Array;
  tableCap: number[];
  tableAcc: boolean[];
  tableWcCap: number[];
  tableGuests: Set<number>[];
  groupTableCounts: Int16Array[];
  guestIndexById: Map<string, number>;
  guestGroup: number[];
  guestWc: boolean[];
  guestPinned: boolean[];
  guestHasMust: boolean[];
  canEnterTable: (gList: number[], tIdx: number, ignoring: Set<number> | null) => boolean;
  tryGreedyMove: (moves: PolishMove[], updates: Array<() => void>) => boolean;
}

/** Deterministic 2-sweep greedy polish from bestGuestTable for strict utility improvements. */
export function runGreedyPolish(ctx: PolishContext): void {
  const {
    pre,
    openTableIndices,
    guestTable,
    bestGuestTable,
    tableLoad,
    tableWc,
    tableCap,
    tableAcc,
    tableWcCap,
    tableGuests,
    groupTableCounts,
    guestIndexById,
    guestGroup,
    guestWc,
    guestPinned,
    guestHasMust,
    canEnterTable,
    tryGreedyMove,
  } = ctx;

  const G = pre.guests.length;
  const P = pre.parties.length;

  guestTable.set(bestGuestTable);
  tableLoad.fill(0);
  tableWc.fill(0);
  tableGuests.forEach((s) => s.clear());
  groupTableCounts.forEach((a) => a.fill(0));

  const origPartyByGuest = new Int32Array(G);
  for (let p = 0; p < P; p++) {
    for (const id of pre.parties[p].guestIds) {
      origPartyByGuest[guestIndexById.get(id)!] = p;
    }
  }

  const chunkMap = new Map<string, number[]>();
  for (let g = 0; g < G; g++) {
    const tIdx = guestTable[g];
    tableLoad[tIdx]++;
    if (guestWc[g]) tableWc[tIdx]++;
    tableGuests[tIdx].add(g);
    if (guestGroup[g] >= 0) groupTableCounts[guestGroup[g]][tIdx]++;
    const key = `${origPartyByGuest[g]}:${tIdx}`;
    const list = chunkMap.get(key) ?? [];
    list.push(g);
    chunkMap.set(key, list);
  }

  const chunks = [...chunkMap.values()];
  const chunkTable = chunks.map((m) => guestTable[m[0]]);
  const chunkLocked = chunks.map((m) => m.some((g) => guestPinned[g] || guestHasMust[g]));
  const chunkWc = chunks.map((m) => m.reduce((s, g) => s + (guestWc[g] ? 1 : 0), 0));

  for (let sweep = 0; sweep < 2; sweep++) {
    let improved = false;
    for (let c = 0; c < chunks.length; c++) {
      if (chunkLocked[c]) continue;
      const m = chunks[c];
      for (const tNew of openTableIndices) {
        const tOld = chunkTable[c];
        if (tNew === tOld) continue;
        if (tableLoad[tNew] + m.length > tableCap[tNew]) continue;
        if (chunkWc[c] > 0 && (!tableAcc[tNew] || tableWc[tNew] + chunkWc[c] > tableWcCap[tNew])) continue;
        if (!canEnterTable(m, tNew, null)) continue;
        if (tryGreedyMove(m.map((gIdx) => ({ gIdx, fromT: tOld, toT: tNew })), [() => { chunkTable[c] = tNew; }])) {
          improved = true;
        }
      }
    }

    for (let cA = 0; cA < chunks.length; cA++) {
      if (chunkLocked[cA]) continue;
      const mA = chunks[cA];
      for (let cB = cA + 1; cB < chunks.length; cB++) {
        if (chunkLocked[cB]) continue;
        const tA = chunkTable[cA];
        const tB = chunkTable[cB];
        if (tA === tB) continue;
        const mB = chunks[cB];
        if (tableLoad[tA] - mA.length + mB.length > tableCap[tA]) continue;
        if (tableLoad[tB] - mB.length + mA.length > tableCap[tB]) continue;
        const newWcA = tableWc[tA] - chunkWc[cA] + chunkWc[cB];
        const newWcB = tableWc[tB] - chunkWc[cB] + chunkWc[cA];
        if (newWcA > 0 && (!tableAcc[tA] || newWcA > tableWcCap[tA])) continue;
        if (newWcB > 0 && (!tableAcc[tB] || newWcB > tableWcCap[tB])) continue;
        if (!canEnterTable(mB, tA, new Set(mA)) || !canEnterTable(mA, tB, new Set(mB))) continue;
        const moves = [
          ...mA.map((gIdx) => ({ gIdx, fromT: tA, toT: tB })),
          ...mB.map((gIdx) => ({ gIdx, fromT: tB, toT: tA })),
        ];
        if (tryGreedyMove(moves, [() => { chunkTable[cA] = tB; chunkTable[cB] = tA; }])) {
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
}
