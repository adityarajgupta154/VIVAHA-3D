import type { Weights } from '@vivaha/shared';
import type { PreprocessedProblem } from './preprocess';
import type { Rng } from './prng';
import { APART_MIN_METRES, guestTableScore, utilityForGuests } from './utility';
import { runGreedyPolish } from './polish';

export interface AnnealOptions {
  now?: () => number;
}

export interface AnnealResult {
  tableOfGuest: Map<string, string>;
  bestUtility: number;
  iterations: number;
  timeLimited: boolean;
}

export function planHash(tableOfGuest: Map<string, string>): string {
  const entries = [...tableOfGuest.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  let hash = 0x811c9dc5;
  for (const [gId, tId] of entries) {
    const str = `${gId}:${tId};`;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const defaultNow = (): number => performance.now();

export function anneal(
  pre: PreprocessedProblem,
  initialPartyMap: Map<string, string>,
  weights: Weights,
  rng: Rng,
  opts: AnnealOptions = {},
): AnnealResult {
  const now = opts.now ?? defaultNow;
  const startMs = now();
  const { t0, t1, iterations, timeLimitMs } = weights.annealing;

  const T = pre.tables.length;
  const G = pre.guests.length;
  const P = pre.parties.length;

  const tableIndexById = new Map(pre.tables.map((t, i) => [t.id, i]));
  const openTableIndices = pre.tables
    .map((t, i) => (t.closed ? -1 : i))
    .filter((i) => i >= 0);

  const tableCap = pre.tables.map((t) => t.capacity);
  const tableAcc = pre.tables.map((t) => t.accessible);
  const tableWcCap = pre.tables.map((t) => t.wheelchairSeats.length);
  const tableX = pre.tables.map((t) => t.x);
  const tableZ = pre.tables.map((t) => t.z);

  // Pairwise table distances >= APART_MIN_METRES
  const tableDist: number[][] = Array.from({ length: T }, (_, i) =>
    Array.from({ length: T }, (_, j) => Math.hypot(tableX[i] - tableX[j], tableZ[i] - tableZ[j])),
  );

  // Precompute guest scores per table: guestScore[gIdx][tIdx]
  const guestIndexById = new Map(pre.guests.map((g, i) => [g.id, i]));
  const guestScore: number[][] = pre.guests.map((g) =>
    pre.tables.map((t) => guestTableScore(pre, g, t.id, weights)),
  );
  const guestPinned = pre.guests.map((g) => Boolean(g.pinned));
  const guestWc = pre.guests.map((g) => g.wheelchair);
  const guestHasMust = pre.guests.map((g) => g.mustSitWith.length > 0);

  // Group indices for cohesion
  const groupNames = [...new Set(pre.guests.map((g) => g.groupId).filter((x): x is string => Boolean(x)))].sort();
  const groupIndexByName = new Map(groupNames.map((n, i) => [n, i]));
  const guestGroup = pre.guests.map((g) => (g.groupId ? groupIndexByName.get(g.groupId)! : -1));
  const groupTableCounts: Int16Array[] = groupNames.map(() => new Int16Array(T));

  // Cannot pairs indexed by guest
  const cannotEdges = pre.cannotPairs.map(([a, b]) => [
    guestIndexById.get(a)!,
    guestIndexById.get(b)!,
  ] as const);
  const cannotNeighbors: number[][] = Array.from({ length: G }, () => []);
  const cannotEdgeRefs: number[][] = Array.from({ length: G }, () => []);
  cannotEdges.forEach(([ga, gb], eIdx) => {
    cannotNeighbors[ga].push(gb);
    cannotNeighbors[gb].push(ga);
    cannotEdgeRefs[ga].push(eIdx);
    cannotEdgeRefs[gb].push(eIdx);
  });

  // Party state
  const partyMembers: number[][] = pre.parties.map((p) =>
    p.guestIds.map((id) => guestIndexById.get(id)!),
  );
  const partyTable = new Int16Array(P);
  const partyPinned = pre.parties.map((p) => p.pinnedTableIds.length > 0);
  const partyWcCount = new Int16Array(P);

  // Table state
  const guestTable = new Int16Array(G);
  const tableLoad = new Int16Array(T);
  const tableWc = new Int16Array(T);
  const tableGuests: Set<number>[] = Array.from({ length: T }, () => new Set<number>());

  for (let p = 0; p < P; p++) {
    const tId = initialPartyMap.get(pre.parties[p].id);
    if (!tId) throw new Error(`Missing initial table for party ${pre.parties[p].id}`);
    const tIdx = tableIndexById.get(tId)!;
    partyTable[p] = tIdx;
    for (const gIdx of partyMembers[p]) {
      guestTable[gIdx] = tIdx;
      tableLoad[tIdx]++;
      if (guestWc[gIdx]) {
        tableWc[tIdx]++;
        partyWcCount[p]++;
      }
      tableGuests[tIdx].add(gIdx);
      const grp = guestGroup[gIdx];
      if (grp >= 0) groupTableCounts[grp][tIdx]++;
    }
  }

  // Group parties by size for 5% swapGuestsInSameSizeParties
  const partiesBySize = new Map<number, number[]>();
  for (let p = 0; p < P; p++) {
    const len = partyMembers[p].length;
    const list = partiesBySize.get(len) ?? [];
    list.push(p);
    partiesBySize.set(len, list);
  }
  const sameSizePools = [...partiesBySize.values()].filter((list) => list.length >= 2);

  const cohesionForGroup = (grp: number): number => {
    if (grp < 0) return 0;
    const counts = groupTableCounts[grp];
    const used: number[] = [];
    for (let t = 0; t < T; t++) {
      if (counts[t] > 0) used.push(t);
    }
    if (used.length <= 1) return 0;
    let maxDist = 0;
    for (let i = 0; i < used.length; i++) {
      for (let j = i + 1; j < used.length; j++) {
        const d = tableDist[used[i]][used[j]];
        if (d > maxDist) maxDist = d;
      }
    }
    return -(weights.cohesion.split * (used.length - 1) + weights.cohesion.far * (maxDist / 10));
  };

  const apartForEdge = (eIdx: number): number => {
    const [a, b] = cannotEdges[eIdx];
    const tA = guestTable[a];
    const tB = guestTable[b];
    if (tA === tB) return 0;
    return tableDist[tA][tB] >= APART_MIN_METRES ? weights.apart : 0;
  };

  const canEnterTable = (gList: number[], tIdx: number, ignoring: Set<number> | null): boolean => {
    for (const gIdx of gList) {
      for (const bad of cannotNeighbors[gIdx]) {
        if (ignoring && ignoring.has(bad)) continue;
        if (tableGuests[tIdx].has(bad)) return false;
      }
    }
    return true;
  };

  // Compute initial total utility once
  const initialMap = new Map<string, string>();
  for (let g = 0; g < G; g++) initialMap.set(pre.guests[g].id, pre.tables[guestTable[g]].id);
  let currentUtil = utilityForGuests(pre, initialMap, weights).total;
  let bestUtil = currentUtil;
  const bestGuestTable = Int16Array.from(guestTable);

  const stepMoves = (moves: Array<{ gIdx: number; fromT: number; toT: number }>, forward: boolean): void => {
    for (const m of moves) {
      const a = forward ? m.fromT : m.toT;
      const b = forward ? m.toT : m.fromT;
      guestTable[m.gIdx] = b;
      tableLoad[a]--;
      tableLoad[b]++;
      if (guestWc[m.gIdx]) {
        tableWc[a]--;
        tableWc[b]++;
      }
      tableGuests[a].delete(m.gIdx);
      tableGuests[b].add(m.gIdx);
      const grp = guestGroup[m.gIdx];
      if (grp >= 0) {
        groupTableCounts[grp][a]--;
        groupTableCounts[grp][b]++;
      }
    }
  };

  const computeDeltaAndApply = (
    moves: Array<{ gIdx: number; fromT: number; toT: number }>,
    partyUpdates: Array<() => void>,
    temp: number,
    greedyOnly = false,
  ): boolean => {
    let delta = 0;
    const affectedGroups = new Set<number>();
    const affectedEdges = new Set<number>();

    for (const m of moves) {
      delta += guestScore[m.gIdx][m.toT] - guestScore[m.gIdx][m.fromT];
      const grp = guestGroup[m.gIdx];
      if (grp >= 0) affectedGroups.add(grp);
      for (const eIdx of cannotEdgeRefs[m.gIdx]) affectedEdges.add(eIdx);
    }

    let oldExtra = 0;
    for (const grp of affectedGroups) oldExtra += cohesionForGroup(grp);
    for (const eIdx of affectedEdges) oldExtra += apartForEdge(eIdx);

    stepMoves(moves, true);

    let newExtra = 0;
    for (const grp of affectedGroups) newExtra += cohesionForGroup(grp);
    for (const eIdx of affectedEdges) newExtra += apartForEdge(eIdx);
    delta += newExtra - oldExtra;

    const accepted = greedyOnly
      ? delta > 1e-6
      : delta >= 0 || rng() < Math.exp(delta / temp);

    if (accepted) {
      for (const fn of partyUpdates) fn();
      currentUtil += delta;
      if (currentUtil > bestUtil) {
        bestUtil = currentUtil;
        bestGuestTable.set(guestTable);
      }
      return true;
    }

    stepMoves(moves, false);
    return false;
  };

  let timeLimited = false;
  let executed = 0;

  if (P > 0 && openTableIndices.length > 1) {
    for (let k = 0; k < iterations; k++) {
      if ((k & 255) === 0 && now() - startMs >= timeLimitMs) {
        timeLimited = true;
        break;
      }
      executed = k + 1;
      const temp = t0 * (t1 / t0) ** (k / iterations);
      const roll = rng();

      if (roll < 0.55) {
        // relocate (55%)
        const p = Math.floor(rng() * P);
        if (partyPinned[p]) continue;
        const tOld = partyTable[p];
        const tNew = openTableIndices[Math.floor(rng() * openTableIndices.length)];
        if (tNew === tOld) continue;

        const members = partyMembers[p];
        if (tableLoad[tNew] + members.length > tableCap[tNew]) continue;
        if (partyWcCount[p] > 0 && (!tableAcc[tNew] || tableWc[tNew] + partyWcCount[p] > tableWcCap[tNew])) {
          continue;
        }
        if (!canEnterTable(members, tNew, null)) continue;

        const moves = members.map((gIdx) => ({ gIdx, fromT: tOld, toT: tNew }));
        computeDeltaAndApply(moves, [() => { partyTable[p] = tNew; }], temp);
      } else if (roll < 0.95) {
        // swapParties (40%)
        if (P < 2) continue;
        const pA = Math.floor(rng() * P);
        const pB = Math.floor(rng() * P);
        if (pA === pB || partyPinned[pA] || partyPinned[pB]) continue;
        const tA = partyTable[pA];
        const tB = partyTable[pB];
        if (tA === tB) continue;

        const mA = partyMembers[pA];
        const mB = partyMembers[pB];
        if (tableLoad[tA] - mA.length + mB.length > tableCap[tA]) continue;
        if (tableLoad[tB] - mB.length + mA.length > tableCap[tB]) continue;

        const newWcA = tableWc[tA] - partyWcCount[pA] + partyWcCount[pB];
        const newWcB = tableWc[tB] - partyWcCount[pB] + partyWcCount[pA];
        if (newWcA > 0 && (!tableAcc[tA] || newWcA > tableWcCap[tA])) continue;
        if (newWcB > 0 && (!tableAcc[tB] || newWcB > tableWcCap[tB])) continue;

        const setA = new Set(mA);
        const setB = new Set(mB);
        if (!canEnterTable(mB, tA, setA) || !canEnterTable(mA, tB, setB)) continue;

        const moves = [
          ...mA.map((gIdx) => ({ gIdx, fromT: tA, toT: tB })),
          ...mB.map((gIdx) => ({ gIdx, fromT: tB, toT: tA })),
        ];
        computeDeltaAndApply(
          moves,
          [
            () => {
              partyTable[pA] = tB;
              partyTable[pB] = tA;
            },
          ],
          temp,
        );
      } else if (sameSizePools.length > 0) {
        // swapGuestsInSameSizeParties (5%)
        const pool = sameSizePools[Math.floor(rng() * sameSizePools.length)];
        const pA = pool[Math.floor(rng() * pool.length)];
        const pB = pool[Math.floor(rng() * pool.length)];
        if (pA === pB) continue;
        const tA = partyTable[pA];
        const tB = partyTable[pB];
        if (tA === tB) continue;

        const mA = partyMembers[pA];
        const mB = partyMembers[pB];
        const idxA = Math.floor(rng() * mA.length);
        const idxB = Math.floor(rng() * mB.length);
        const gA = mA[idxA];
        const gB = mB[idxB];
        if (guestPinned[gA] || guestPinned[gB] || guestHasMust[gA] || guestHasMust[gB]) continue;

        const wcDeltaA = (guestWc[gB] ? 1 : 0) - (guestWc[gA] ? 1 : 0);
        const wcDeltaB = -wcDeltaA;
        if (tableWc[tA] + wcDeltaA > 0 && (!tableAcc[tA] || tableWc[tA] + wcDeltaA > tableWcCap[tA])) continue;
        if (tableWc[tB] + wcDeltaB > 0 && (!tableAcc[tB] || tableWc[tB] + wcDeltaB > tableWcCap[tB])) continue;

        if (!canEnterTable([gB], tA, new Set([gA])) || !canEnterTable([gA], tB, new Set([gB]))) {
          continue;
        }

        computeDeltaAndApply(
          [
            { gIdx: gA, fromT: tA, toT: tB },
            { gIdx: gB, fromT: tB, toT: tA },
          ],
          [
            () => {
              mA[idxA] = gB;
              mB[idxB] = gA;
              partyWcCount[pA] += wcDeltaA;
              partyWcCount[pB] += wcDeltaB;
            },
          ],
          temp,
        );
      }
    }
  }

  // Deterministic 2-sweep polish starting cleanly from bestGuestTable
  if (!timeLimited && P > 0 && openTableIndices.length > 1) {
    currentUtil = bestUtil;
    runGreedyPolish({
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
      tryGreedyMove: (moves, updates) => computeDeltaAndApply(moves, updates, 0, true),
    });
  }

  const out = new Map<string, string>();
  for (let g = 0; g < G; g++) {
    out.set(pre.guests[g].id, pre.tables[bestGuestTable[g]].id);
  }
  return {
    tableOfGuest: out,
    bestUtility: bestUtil,
    iterations: executed,
    timeLimited,
  };
}
