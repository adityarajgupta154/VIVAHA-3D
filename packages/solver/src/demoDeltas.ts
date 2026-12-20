import type { Delta, Guest, NewParty, TableDef } from '@vivaha/shared';
import { makeIndianName, SURNAMES } from './names';
import type { Rng } from './prng';

function guestInput(g: Guest): Omit<Guest, 'id' | 'rsvp'> {
  return {
    name: g.name,
    age: g.age,
    category: g.category,
    groupId: g.groupId,
    wheelchair: g.wheelchair,
    medical: g.medical,
    pregnant: g.pregnant,
    wantsWarm: g.wantsWarm,
    vip: g.vip,
    hostFamily: g.hostFamily,
    cannotSitWith: [],
    mustSitWith: [],
  };
}

function makePlainGuest(
  name: string,
  age: number,
  category: Guest['category'],
  groupId: string,
  wantsWarm = false,
): Omit<Guest, 'id' | 'rsvp'> {
  return {
    name,
    age,
    category,
    groupId,
    wheelchair: false,
    medical: false,
    pregnant: false,
    wantsWarm,
    vip: false,
    hostFamily: false,
    cannotSitWith: [],
    mustSitWith: [],
  };
}

export function buildDemoDeltas(
  guests: Guest[],
  tableOfGuest: Map<string, string>,
  tableById: Map<string, TableDef>,
  warmThreshold: number,
  rng: Rng,
  usedNames: Set<string>,
): Record<'late-01' | 'late-02' | 'late-03' | 'late-04' | 'infeasible-01', Delta> {
  // late-01: Mehta family of 6 including Nani (age 82, P0) and a 4-year-old
  const late01: Delta = {
    addParties: [
      {
        groupId: 'F_MEHTA',
        guests: [
          makePlainGuest('Nani Mehta', 82, 'family', 'F_MEHTA', true),
          makePlainGuest('Vikram Mehta', 48, 'family', 'F_MEHTA'),
          makePlainGuest('Priya Mehta', 45, 'family', 'F_MEHTA'),
          makePlainGuest('Kabir Mehta', 14, 'family', 'F_MEHTA'),
          makePlainGuest('Ananya Mehta', 10, 'family', 'F_MEHTA'),
          makePlainGuest('Aarav Mehta', 4, 'family', 'F_MEHTA'),
        ],
      },
    ],
    removeGuestIds: [],
    resize: [],
  };

  // late-02: two confirmed non-vulnerable guests cancel at a warm table
  const warmRemovable = guests.filter((g) => {
    const tbl = tableById.get(tableOfGuest.get(g.id)!)!;
    return (
      g.rsvp === 'confirmed' &&
      tbl.warmth >= warmThreshold &&
      !g.pinned &&
      !g.wheelchair &&
      g.cannotSitWith.length === 0 &&
      g.mustSitWith.length === 0 &&
      g.age < 65 &&
      !g.medical &&
      !g.pregnant
    );
  });
  const late02: Delta = {
    addParties: [],
    removeGuestIds: warmRemovable.slice(0, 2).map((g) => g.id),
    resize: [],
  };

  // late-03: party of 4 with no special needs
  const late03: Delta = {
    addParties: [
      {
        groupId: 'F_LATE3',
        guests: [
          makePlainGuest('Rohan Kapoor', 31, 'friends', 'F_LATE3'),
          makePlainGuest('Neha Kapoor', 29, 'friends', 'F_LATE3'),
          makePlainGuest('Siddharth Kapoor', 34, 'friends', 'F_LATE3'),
          makePlainGuest('Pooja Kapoor', 32, 'friends', 'F_LATE3'),
        ],
      },
    ],
    removeGuestIds: [],
    resize: [],
  };

  // late-04: all 24 pending guests confirm (stress: 400 / 400 seats)
  const pendingGroups = new Map<string, Omit<Guest, 'id' | 'rsvp'>[]>();
  for (const g of guests) {
    if (g.rsvp !== 'pending') continue;
    const gid = g.groupId ?? g.id;
    const list = pendingGroups.get(gid) ?? [];
    list.push(guestInput(g));
    pendingGroups.set(gid, list);
  }
  const late04: Delta = {
    addParties: [...pendingGroups.entries()].map(([groupId, list]) => ({ groupId, guests: list })),
    removeGuestIds: [],
    resize: [],
  };

  // infeasible-01: 30 extra confirmed guests (6 parties of 5)
  const extraParties: NewParty[] = [];
  for (let p = 1; p <= 6; p++) {
    const groupId = `F_EXTRA_${p}`;
    const partyGuests: Omit<Guest, 'id' | 'rsvp'>[] = [];
    for (let m = 1; m <= 5; m++) {
      partyGuests.push(
        makePlainGuest(
          makeIndianName(rng, SURNAMES[(p * 7 + m) % SURNAMES.length], usedNames),
          22 + m * 4,
          'friends',
          groupId,
        ),
      );
    }
    extraParties.push({ groupId, guests: partyGuests });
  }
  const infeasible01: Delta = { addParties: extraParties, removeGuestIds: [], resize: [] };

  return {
    'late-01': late01,
    'late-02': late02,
    'late-03': late03,
    'late-04': late04,
    'infeasible-01': infeasible01,
  };
}
