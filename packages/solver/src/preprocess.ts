import {
  viewScore,
  type Guest,
  type HallConfig,
  type ScarcityReport,
  type TableDef,
  type Tier,
  type ViewScoreResult,
} from '@vivaha/shared';

export interface Party {
  id: string;
  groupId: string | null;
  guestIds: string[];
  tier: Tier;
  need: number;
  wheelchairCount: number;
  pinnedTableIds: string[];
  siblingPartyIds: string[];
}

export interface TableFeatures {
  table: TableDef;
  viewBase: number;
  isWarm: boolean;
}

export interface PreprocessedProblem {
  guests: Guest[];
  guestById: Map<string, Guest>;
  guestTier: Map<string, Tier>;
  guestNeed: Map<string, number>;
  parties: Party[];
  partyById: Map<string, Party>;
  partyOfGuest: Map<string, string>;
  tables: TableDef[];
  tableFeatures: Map<string, TableFeatures>;
  seatViews: Map<string, ViewScoreResult[]>;
  cannotPairs: Array<[string, string]>;
  cannotByGuest: Map<string, Set<string>>;
  mustComponents: string[][];
  scarcity: ScarcityReport;
  hall: HallConfig;
}

const TIER_RANK: Record<Tier, number> = { P0: 0, P1: 1, P2: 2, P3: 3, P4: 4 };
const TIER_NEED: Record<Tier, number> = { P0: 1.0, P1: 0.8, P2: 0.4, P3: 0.3, P4: 0 };

export function tierOfGuest(g: Guest): Tier {
  if (g.age >= 75 || g.medical) return 'P0';
  if ((g.age >= 65 && g.age <= 74) || g.age < 3 || g.pregnant) return 'P1';
  if (g.hostFamily || g.vip) return 'P2';
  if (g.wantsWarm) return 'P3';
  return 'P4';
}

export function needOfTier(tier: Tier): number {
  return TIER_NEED[tier];
}

function buildMustComponents(guests: Guest[]): string[][] {
  const byId = new Set(guests.map((g) => g.id));
  const adj = new Map<string, string[]>();
  for (const g of guests) adj.set(g.id, []);
  for (const g of guests) {
    for (const other of g.mustSitWith) {
      if (!byId.has(other)) continue;
      adj.get(g.id)!.push(other);
      adj.get(other)!.push(g.id);
    }
  }
  const visited = new Set<string>();
  const comps: string[][] = [];
  for (const g of guests) {
    if (visited.has(g.id)) continue;
    const queue = [g.id];
    visited.add(g.id);
    const comp: string[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      comp.push(cur);
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    comp.sort();
    comps.push(comp);
  }
  return comps;
}

function splitLargeGroup(
  members: Guest[],
  mustCompOf: Map<string, string[]>,
  maxCap: number,
): string[][] {
  if (members.length <= maxCap) return [members.map((m) => m.id)];

  // Build atomic units: mustSitWith components first, then parent-child, then couples
  const guestById = new Map(members.map((m) => [m.id, m]));
  const used = new Set<string>();
  const atoms: Guest[][] = [];

  for (const m of members) {
    if (used.has(m.id)) continue;
    const comp = mustCompOf.get(m.id) ?? [m.id];
    const unit = comp.map((id) => guestById.get(id)).filter((x): x is Guest => Boolean(x));
    if (unit.length > 1) {
      for (const u of unit) used.add(u.id);
      atoms.push(unit);
    }
  }

  const remaining = members.filter((m) => !used.has(m.id));
  const adults = remaining.filter((m) => m.age >= 18);
  const children = remaining.filter((m) => m.age < 18);

  // Pair children with the first adult (keeping parent-child together)
  if (children.length > 0 && adults.length > 0) {
    const parent = adults[0];
    const pcUnit = [parent, ...children];
    for (const u of pcUnit) used.add(u.id);
    atoms.push(pcUnit);
  } else {
    for (const c of children) {
      used.add(c.id);
      atoms.push([c]);
    }
  }

  // Pair remaining adults with close ages (couples)
  const freeAdults = adults.filter((a) => !used.has(a.id));
  for (let i = 0; i < freeAdults.length; i++) {
    const a = freeAdults[i];
    if (used.has(a.id)) continue;
    const partner = freeAdults.slice(i + 1).find((b) => !used.has(b.id) && Math.abs(a.age - b.age) <= 15);
    if (partner) {
      used.add(a.id);
      used.add(partner.id);
      atoms.push([a, partner]);
    } else {
      used.add(a.id);
      atoms.push([a]);
    }
  }

  // Pack atoms into chunks of <= maxCap (largest atom first for balanced fit)
  atoms.sort((a, b) => b.length - a.length || a[0].id.localeCompare(b[0].id));
  const chunks: string[][] = [];
  for (const atom of atoms) {
    const target = chunks.find((c) => c.length + atom.length <= maxCap);
    if (target) {
      for (const m of atom) target.push(m.id);
    } else {
      chunks.push(atom.map((m) => m.id));
    }
  }
  return chunks;
}

export function preprocess(
  allGuests: Guest[],
  tables: TableDef[],
  hall: HallConfig,
): PreprocessedProblem {
  const guests = allGuests
    .filter((g) => g.rsvp === 'confirmed')
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));

  const guestById = new Map(guests.map((g) => [g.id, g]));
  const guestTier = new Map<string, Tier>();
  const guestNeed = new Map<string, number>();

  const byTierCounts: ScarcityReport['byTier'] = {
    P0: { guests: 0, warm: 0 },
    P1: { guests: 0, warm: 0 },
    P2: { guests: 0, warm: 0 },
    P3: { guests: 0, warm: 0 },
  };

  let warmDemand = 0;
  for (const g of guests) {
    const tier = tierOfGuest(g);
    const need = needOfTier(tier);
    guestTier.set(g.id, tier);
    guestNeed.set(g.id, need);
    if (need > 0) warmDemand++;
    if (tier !== 'P4') byTierCounts[tier].guests++;
  }

  const mustComponents = buildMustComponents(guests);
  const mustCompOf = new Map<string, string[]>();
  for (const comp of mustComponents) {
    for (const id of comp) mustCompOf.set(id, comp);
  }

  // Group confirmed guests by groupId (or singleton id when null/empty), merging any cross-group mustSitWith components
  const rawGroupKey = (g: Guest): string =>
    g.groupId && g.groupId.length > 0 ? g.groupId : `__singleton_${g.id}`;
  const mergedKeyByGuest = new Map<string, string>();
  for (const g of guests) mergedKeyByGuest.set(g.id, rawGroupKey(g));
  let changed = true;
  while (changed) {
    changed = false;
    for (const comp of mustComponents) {
      let minKey = mergedKeyByGuest.get(comp[0])!;
      for (const id of comp) {
        const k = mergedKeyByGuest.get(id)!;
        if (k < minKey) minKey = k;
      }
      for (const id of comp) {
        if (mergedKeyByGuest.get(id) !== minKey) {
          mergedKeyByGuest.set(id, minKey);
          changed = true;
        }
      }
    }
    if (!changed) break;
    // Propagate merged group key to all other members sharing an original groupId
    const keyByOrig = new Map<string, string>();
    for (const g of guests) {
      const orig = rawGroupKey(g);
      const cur = mergedKeyByGuest.get(g.id)!;
      const prev = keyByOrig.get(orig);
      if (!prev || cur < prev) keyByOrig.set(orig, cur);
    }
    for (const g of guests) {
      const target = keyByOrig.get(rawGroupKey(g))!;
      if (mergedKeyByGuest.get(g.id) !== target) {
        mergedKeyByGuest.set(g.id, target);
        changed = true;
      }
    }
  }

  const grouped = new Map<string, Guest[]>();
  for (const g of guests) {
    const key = mergedKeyByGuest.get(g.id)!;
    const list = grouped.get(key) ?? [];
    list.push(g);
    grouped.set(key, list);
  }

  const maxCap = hall.tables.seatsPerTable;
  const parties: Party[] = [];
  const partyById = new Map<string, Party>();
  const partyOfGuest = new Map<string, string>();

  const sortedGroupKeys = [...grouped.keys()].sort();
  for (const key of sortedGroupKeys) {
    const members = grouped.get(key)!;
    const chunks = splitLargeGroup(members, mustCompOf, maxCap);
    const chunkIds = chunks.map((_, idx) =>
      chunks.length === 1 ? key : `${key}#${idx + 1}`,
    );

    chunks.forEach((guestIds, idx) => {
      const id = chunkIds[idx];
      let bestTier: Tier = 'P4';
      let wheelchairCount = 0;
      const pinnedSet = new Set<string>();

      for (const gid of guestIds) {
        const g = guestById.get(gid)!;
        const t = guestTier.get(gid)!;
        if (TIER_RANK[t] < TIER_RANK[bestTier]) bestTier = t;
        if (g.wheelchair) wheelchairCount++;
        if (g.pinned) pinnedSet.add(g.pinned.tableId);
        partyOfGuest.set(gid, id);
      }

      const party: Party = {
        id,
        groupId: members[0].groupId,
        guestIds,
        tier: bestTier,
        need: needOfTier(bestTier),
        wheelchairCount,
        pinnedTableIds: [...pinnedSet].sort(),
        siblingPartyIds: chunkIds.length > 1 ? chunkIds.filter((cid) => cid !== id) : [],
      };
      parties.push(party);
      partyById.set(id, party);
    });
  }

  // Table and seat features
  const sortedTables = tables.slice().sort((a, b) => a.id.localeCompare(b.id));
  const tableFeatures = new Map<string, TableFeatures>();
  const seatViews = new Map<string, ViewScoreResult[]>();
  let warmSeats = 0;

  for (const table of sortedTables) {
    const views: ViewScoreResult[] = [];
    for (let i = 0; i < table.capacity; i++) {
      views.push(viewScore(table, i, hall));
    }
    seatViews.set(table.id, views);

    const top5 = views
      .map((v) => v.score)
      .sort((a, b) => b - a)
      .slice(0, 5);
    const viewBase = top5.reduce((sum, s) => sum + s, 0) / Math.max(1, top5.length);
    const isWarm = table.warmth >= hall.warmth.warmThreshold;
    if (!table.closed && isWarm) warmSeats += table.capacity;
    tableFeatures.set(table.id, { table, viewBase, isWarm });
  }

  // Unique cannotSitWith pairs (sorted)
  const cannotSeen = new Set<string>();
  const cannotPairs: Array<[string, string]> = [];
  for (const g of guests) {
    for (const other of g.cannotSitWith) {
      if (!guestById.has(other)) continue;
      const pair: [string, string] = g.id < other ? [g.id, other] : [other, g.id];
      const key = `${pair[0]}|${pair[1]}`;
      if (!cannotSeen.has(key)) {
        cannotSeen.add(key);
        cannotPairs.push(pair);
      }
    }
  }
  cannotPairs.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const cannotByGuest = new Map<string, Set<string>>();
  for (const [a, b] of cannotPairs) {
    if (!cannotByGuest.has(a)) cannotByGuest.set(a, new Set());
    if (!cannotByGuest.has(b)) cannotByGuest.set(b, new Set());
    cannotByGuest.get(a)!.add(b);
    cannotByGuest.get(b)!.add(a);
  }

  return {
    guests,
    guestById,
    guestTier,
    guestNeed,
    parties,
    partyById,
    partyOfGuest,
    tables: sortedTables,
    tableFeatures,
    seatViews,
    cannotPairs,
    cannotByGuest,
    mustComponents,
    scarcity: { warmSeats, warmDemand, byTier: byTierCounts },
    hall,
  };
}

export { applyDeltaToGuests } from './applyDelta';
