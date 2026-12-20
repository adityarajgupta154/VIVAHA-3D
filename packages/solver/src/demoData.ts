import { readFileSync } from 'node:fs';
import {
  buildTables,
  parseHallConfig,
  type Assignment,
  type Category,
  type Delta,
  type Guest,
  type Rsvp,
  type TableDef,
} from '@vivaha/shared';
import { buildDemoDeltas } from './demoDeltas';
import { makeIndianName, SURNAMES } from './names';
import { mulberry32, pick, randInt, shuffle, type Rng } from './prng';

const CSV_HEADER =
  'id,name,age,category,groupId,rsvp,wheelchair,medical,pregnant,wantsWarm,vip,hostFamily,cannotSitWith,mustSitWith';

interface PlantedSlot {
  table: TableDef;
  seatIndex: number;
  groupId: string;
  surname: string;
  category: Category;
  fixedId?: string;
  fixedName?: string;
  fixedAge?: number;
  pinned?: { tableId: string; seatIndex?: number };
  wheelchair: boolean;
  rsvp: Rsvp;
  tier: 'P0' | 'P1' | 'P2' | 'P3' | 'P4';
  p0Medical?: boolean;
  p1Kind?: 'senior' | 'infant' | 'pregnant';
  p2Kind?: 'host' | 'vip';
}

export interface GeneratedDemoDataset {
  csv: string;
  guests: Guest[];
  plantedAssignments: Assignment[];
  deltas: Record<'late-01' | 'late-02' | 'late-03' | 'late-04' | 'infeasible-01', Delta>;
}

function loadDefaultTables(): { tables: TableDef[]; warmThreshold: number } {
  const yaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
  const hall = parseHallConfig(yaml);
  return { tables: buildTables(hall), warmThreshold: hall.warmth.warmThreshold };
}

function partitionSeats(rng: Rng, total: number, reservedSizes: number[]): number[] {
  const sizes = [...reservedSizes];
  let rem = total - sizes.reduce((a, b) => a + b, 0);
  while (rem > 0) {
    if (rem <= 4) {
      sizes.push(rem);
      rem = 0;
    } else if (rem === 5) {
      sizes.push(3, 2);
      rem = 0;
    } else {
      const s = pick(rng, [2, 2, 3, 4]);
      sizes.push(s);
      rem -= s;
    }
  }
  return sizes;
}

const formatGuestId = (num: number): string => `G${String(num).padStart(4, '0')}`;
const formatGroupId = (num: number): string => `F${String(num).padStart(3, '0')}`;

function toCsvRow(g: Guest): string {
  return [
    g.id,
    g.name,
    String(g.age),
    g.category,
    g.groupId ?? '',
    g.rsvp,
    String(g.wheelchair),
    String(g.medical),
    String(g.pregnant),
    String(g.wantsWarm),
    String(g.vip),
    String(g.hostFamily),
    g.cannotSitWith.join(';'),
    g.mustSitWith.join(';'),
  ].join(',');
}

function assignTableSeats(table: TableDef, tableSlots: PlantedSlot[]): void {
  if (table.id === 'T15') {
    const rest = [0, 1, 4, 5, 6, 7, 8, 9];
    tableSlots[0].seatIndex = table.wheelchairSeats[0];
    tableSlots[1].seatIndex = table.wheelchairSeats[1];
    for (let k = 2; k < tableSlots.length; k++) tableSlots[k].seatIndex = rest[k - 2];
  } else if (table.id === 'T05') {
    const f001Seats = [0, 1, 4, 5];
    const rest = [2, 3, 6, 7, 8, 9];
    for (let k = 0; k < 4; k++) tableSlots[k].seatIndex = f001Seats[k];
    for (let k = 4; k < tableSlots.length; k++) tableSlots[k].seatIndex = rest[k - 4];
  } else {
    tableSlots.forEach((sl, idx) => {
      sl.seatIndex = idx;
    });
  }

  if (table.accessible) {
    const wcSeat = table.wheelchairSeats[0];
    const target = tableSlots.find((sl) => sl.seatIndex === wcSeat);
    if (target) target.wheelchair = true;
  }
}

export function generateDemoDataset(seed = 2026): GeneratedDemoDataset {
  const rng = mulberry32(seed);
  const { tables, warmThreshold } = loadDefaultTables();
  const tableById = new Map(tables.map((t) => [t.id, t]));

  const reservedByTable = new Map<string, number[]>([
    ['T01', [1]],
    ['T02', [1]],
    ['T03', [1]],
    ['T04', [1]],
    ['T05', [4]],
    ['T15', [2]],
    ['T21', [3]],
    ['T31', [3]],
  ]);
  const fixedGroups = new Map<string, string>([
    ['T05', 'F001'],
    ['T15', 'F009'],
    ['T21', 'F031'],
    ['T31', 'F032'],
  ]);
  const reservedGroupNums = new Set([1, 9, 31, 32]);
  let nextGroupNum = 10;
  const allocGroupId = (): string => {
    while (reservedGroupNums.has(nextGroupNum)) nextGroupNum++;
    return formatGroupId(nextGroupNum++);
  };

  const slots: PlantedSlot[] = [];
  for (const table of tables) {
    const reserved = reservedByTable.get(table.id) ?? [];
    const sizes = partitionSeats(rng, table.capacity, reserved);
    const startIdx = slots.length;

    sizes.forEach((size, pIdx) => {
      const isReserved = reserved.length > 0 && pIdx === 0;
      const groupId = isReserved && fixedGroups.has(table.id) ? fixedGroups.get(table.id)! : allocGroupId();
      const surname =
        table.id === 'T05' && isReserved
          ? 'Sharma'
          : (table.id === 'T21' || table.id === 'T31') && isReserved
            ? 'Verma'
            : SURNAMES[(slots.length + pIdx + Math.floor(rng() * SURNAMES.length)) % SURNAMES.length];

      for (let m = 0; m < size; m++) {
        slots.push({
          table,
          seatIndex: 0,
          groupId,
          surname,
          category: table.zone,
          wheelchair: false,
          rsvp: 'confirmed',
          tier: 'P4',
        });
      }
    });

    assignTableSeats(table, slots.slice(startIdx));
  }

  const slotsByTable = new Map<string, PlantedSlot[]>();
  for (const sl of slots) {
    const arr = slotsByTable.get(sl.table.id) ?? [];
    arr.push(sl);
    slotsByTable.set(sl.table.id, arr);
  }

  const t05 = slotsByTable.get('T05')!;
  Object.assign(t05[0], { fixedId: 'G0001', fixedName: 'Rajesh Sharma', fixedAge: 68, tier: 'P1' as const, p1Kind: 'senior' as const, p2Kind: 'host' as const });
  Object.assign(t05[1], { fixedId: 'G0002', fixedName: 'Sunita Sharma', fixedAge: 64, tier: 'P2' as const, p2Kind: 'host' as const });
  Object.assign(t05[2], { fixedId: 'G0003', fixedName: 'Arjun Sharma', fixedAge: 24, tier: 'P2' as const, p2Kind: 'host' as const });
  Object.assign(t05[3], { fixedId: 'G0004', fixedName: 'Meera Sharma', fixedAge: 27, tier: 'P2' as const, p2Kind: 'host' as const });

  for (const ps of [
    { tableId: 'T01', fixedId: 'G0005', age: 61 },
    { tableId: 'T02', fixedId: 'G0006', age: 58 },
    { tableId: 'T03', fixedId: 'G0007', age: 62 },
    { tableId: 'T04', fixedId: 'G0008', age: 59 },
  ]) {
    const sl = slotsByTable.get(ps.tableId)![0];
    sl.fixedId = ps.fixedId;
    sl.fixedAge = ps.age;
    sl.pinned = { tableId: ps.tableId, seatIndex: sl.seatIndex };
    sl.tier = 'P2';
    sl.p2Kind = 'host';
  }

  const t15 = slotsByTable.get('T15')!;
  Object.assign(t15[0], { fixedId: 'G0201', fixedName: 'Kamla Devi', fixedAge: 78, wheelchair: true, tier: 'P0' as const });
  Object.assign(t15[1], { fixedId: 'G0202', fixedName: 'Anita Joshi', fixedAge: 41, tier: 'P4' as const });

  Object.assign(slotsByTable.get('T21')![0], { fixedId: 'G0147', fixedName: 'Ramesh Verma', fixedAge: 59, tier: 'P4' as const });
  Object.assign(slotsByTable.get('T31')![0], { fixedId: 'G0148', fixedName: 'Suresh Verma', fixedAge: 61, tier: 'P4' as const });

  const nonWarmFree = slots.filter(
    (sl) => sl.table.warmth < warmThreshold && !sl.fixedId && !sl.pinned && !sl.wheelchair,
  );
  for (let i = 0; i < 24; i++) nonWarmFree[i].rsvp = 'pending';

  const warmFree = shuffle(
    rng,
    slots.filter((sl) => sl.table.warmth >= warmThreshold && sl.rsvp === 'confirmed' && !sl.fixedId && !sl.pinned),
  );
  const nonWarmConfirmedFree = shuffle(
    rng,
    slots.filter((sl) => sl.table.warmth < warmThreshold && sl.rsvp === 'confirmed' && !sl.fixedId && !sl.pinned),
  );
  const tierPool = [...warmFree, ...nonWarmConfirmedFree];

  let cursor = 0;
  for (let i = 0; i < 13; i++, cursor++) {
    tierPool[cursor].tier = 'P0';
    if (i >= 9) tierPool[cursor].p0Medical = true;
  }
  for (let i = 0; i < 6; i++, cursor++) {
    tierPool[cursor].tier = 'P1';
    tierPool[cursor].p1Kind = 'infant';
  }
  for (let i = 0; i < 4; i++, cursor++) {
    tierPool[cursor].tier = 'P1';
    tierPool[cursor].p1Kind = 'pregnant';
  }
  for (let i = 0; i < 11; i++, cursor++) {
    tierPool[cursor].tier = 'P1';
    tierPool[cursor].p1Kind = 'senior';
  }
  for (let i = 0; i < 33; i++, cursor++) {
    const sl = tierPool[cursor];
    sl.tier = 'P2';
    sl.p2Kind = sl.category === 'vip' ? 'vip' : 'host';
  }
  for (let i = 0; i < 104; i++, cursor++) tierPool[cursor].tier = 'P3';

  const reservedIds = new Set(slots.map((s) => s.fixedId).filter((x): x is string => Boolean(x)));
  let nextIdNum = 1;
  const allocGuestId = (): string => {
    while (reservedIds.has(formatGuestId(nextIdNum))) nextIdNum++;
    const id = formatGuestId(nextIdNum++);
    reservedIds.add(id);
    return id;
  };

  const usedNames = new Set<string>([
    'Kamla Devi', 'Anita Joshi', 'Ramesh Verma', 'Suresh Verma',
    'Rajesh Sharma', 'Sunita Sharma', 'Arjun Sharma', 'Meera Sharma',
  ]);
  const guests: Guest[] = [];
  const plantedAssignments: Assignment[] = [];

  for (const sl of slots) {
    const id = sl.fixedId ?? allocGuestId();
    const name = sl.fixedName ?? makeIndianName(rng, sl.surname, usedNames);
    const age =
      sl.fixedAge ??
      (sl.tier === 'P0'
        ? sl.p0Medical
          ? randInt(rng, 42, 70)
          : randInt(rng, 75, 89)
        : sl.tier === 'P1'
          ? sl.p1Kind === 'infant'
            ? randInt(rng, 1, 2)
            : sl.p1Kind === 'pregnant'
              ? randInt(rng, 25, 34)
              : randInt(rng, 65, 74)
          : randInt(rng, 20, 62));

    const medical = sl.tier === 'P0' && Boolean(sl.p0Medical);
    const pregnant = sl.tier === 'P1' && sl.p1Kind === 'pregnant';
    const hostFamily = sl.fixedId === 'G0001' || (sl.tier === 'P2' && sl.p2Kind === 'host');
    const vip = sl.tier === 'P2' && sl.p2Kind === 'vip';
    const wantsWarm =
      sl.fixedId === 'G0201' || sl.fixedId === 'G0001' || sl.fixedId === 'G0002' ||
      sl.tier === 'P3' || (sl.tier === 'P0' && !medical);

    guests.push({
      id,
      name,
      age,
      category: sl.category,
      groupId: sl.groupId,
      rsvp: sl.rsvp,
      wheelchair: sl.wheelchair,
      medical,
      pregnant,
      wantsWarm,
      vip,
      hostFamily,
      cannotSitWith: [],
      mustSitWith: [],
      ...(sl.pinned ? { pinned: sl.pinned } : {}),
    });
    plantedAssignments.push({ guestId: id, tableId: sl.table.id, seatIndex: sl.seatIndex });
  }

  guests.sort((a, b) => a.id.localeCompare(b.id));
  const guestById = new Map(guests.map((g) => [g.id, g]));
  const tableOfGuest = new Map(plantedAssignments.map((a) => [a.guestId, a.tableId]));

  const linkPair = (field: 'cannotSitWith' | 'mustSitWith', aId: string, bId: string): void => {
    guestById.get(aId)![field].push(bId);
    guestById.get(bId)![field].push(aId);
  };

  linkPair('cannotSitWith', 'G0147', 'G0148');
  const eligible = guests.filter(
    (g) => g.rsvp === 'confirmed' && g.id !== 'G0147' && g.id !== 'G0148' && !g.pinned,
  );
  const usedInPairs = new Set<string>(['G0147', 'G0148', 'G0201', 'G0202']);
  const usedCannotGroups = new Set<string>(['F031', 'F032']);
  const partyKey = (g: Guest): string => g.groupId ?? g.id;
  const apartInPlantedPlan = (tIdA: string, tIdB: string): boolean => {
    const a = tableById.get(tIdA)!;
    const b = tableById.get(tIdB)!;
    return Math.hypot(a.x - b.x, a.z - b.z) >= 10.8;
  };

  // Pick 5 additional cannotSitWith pairs from distinct parties seated >= 10.8m apart in the planted plan
  let cannotAdded = 1;
  for (let i = 0; i < eligible.length && cannotAdded < 6; i++) {
    const a = eligible[i];
    if (usedInPairs.has(a.id) || usedCannotGroups.has(partyKey(a))) continue;
    const b = eligible.find(
      (c) =>
        !usedInPairs.has(c.id) &&
        !usedCannotGroups.has(partyKey(c)) &&
        partyKey(c) !== partyKey(a) &&
        apartInPlantedPlan(tableOfGuest.get(a.id)!, tableOfGuest.get(c.id)!),
    );
    if (b) {
      linkPair('cannotSitWith', a.id, b.id);
      usedInPairs.add(a.id);
      usedInPairs.add(b.id);
      usedCannotGroups.add(partyKey(a));
      usedCannotGroups.add(partyKey(b));
      cannotAdded++;
    }
  }

  linkPair('mustSitWith', 'G0201', 'G0202');
  let mustAdded = 1;
  for (let i = 0; i < eligible.length && mustAdded < 3; i++) {
    const a = eligible[i];
    if (usedInPairs.has(a.id)) continue;
    const b = eligible.find(
      (c) => !usedInPairs.has(c.id) && c.groupId === a.groupId && tableOfGuest.get(c.id) === tableOfGuest.get(a.id),
    );
    if (b) {
      linkPair('mustSitWith', a.id, b.id);
      usedInPairs.add(a.id);
      usedInPairs.add(b.id);
      mustAdded++;
    }
  }

  return {
    csv: `${CSV_HEADER}\n${guests.map(toCsvRow).join('\n')}\n`,
    guests,
    plantedAssignments,
    deltas: buildDemoDeltas(guests, tableOfGuest, tableById, warmThreshold, rng, usedNames),
  };
}
