import type { Assignment, Violation } from '@vivaha/shared';
import type { PreprocessedProblem } from './preprocess';

export function expandPartyMap(
  pre: PreprocessedProblem,
  tableOfParty: Map<string, string>,
): Map<string, string> {
  const tableOfGuest = new Map<string, string>();
  for (const party of pre.parties) {
    const tId = tableOfParty.get(party.id);
    if (!tId) continue;
    for (const gid of party.guestIds) tableOfGuest.set(gid, tId);
  }
  return tableOfGuest;
}

function checkTableAndPairRules(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
  guestsAtTable: Map<string, string[]>,
  wcAtTable: Map<string, string[]>,
): Violation[] {
  const violations: Violation[] = [];
  const tableById = new Map(pre.tables.map((t) => [t.id, t]));

  for (const [tId, gIds] of guestsAtTable) {
    const tbl = tableById.get(tId);
    if (!tbl) continue;
    if (tbl.closed) {
      violations.push({
        code: 'H7',
        guestIds: gIds,
        tableId: tId,
        message: `Closed table ${tId} has ${gIds.length} assigned guest(s).`,
      });
    }
    if (gIds.length > tbl.capacity) {
      violations.push({
        code: 'H1',
        guestIds: gIds,
        tableId: tId,
        message: `Table ${tId} has ${gIds.length} guests (max ${tbl.capacity}).`,
      });
    }
    const wcIds = wcAtTable.get(tId) ?? [];
    if (wcIds.length > 0) {
      if (!tbl.accessible) {
        violations.push({
          code: 'H2',
          guestIds: wcIds,
          tableId: tId,
          message: `Wheelchair user(s) assigned to non-accessible table ${tId}.`,
        });
      } else if (wcIds.length > tbl.wheelchairSeats.length) {
        violations.push({
          code: 'H2',
          guestIds: wcIds,
          tableId: tId,
          message: `Table ${tId} has ${wcIds.length} wheelchair users (max ${tbl.wheelchairSeats.length}).`,
        });
      }
    }
  }

  for (const [a, b] of pre.cannotPairs) {
    const tA = tableOfGuest.get(a);
    const tB = tableOfGuest.get(b);
    if (tA && tB && tA === tB) {
      violations.push({
        code: 'H3',
        guestIds: [a, b],
        tableId: tA,
        message: `Guests ${a} and ${b} cannot share table ${tA}.`,
      });
    }
  }

  for (const comp of pre.mustComponents) {
    if (comp.length <= 1) continue;
    const t0 = tableOfGuest.get(comp[0]);
    if (!t0) continue;
    for (let i = 1; i < comp.length; i++) {
      if (tableOfGuest.get(comp[i]) !== t0) {
        violations.push({
          code: 'H4',
          guestIds: comp,
          message: `Must-sit-with group (${comp.join(', ')}) is split across tables.`,
        });
        break;
      }
    }
  }

  return violations;
}

export function hardViolationsForGuests(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
): Violation[] {
  const violations: Violation[] = [];
  const tableById = new Map(pre.tables.map((t) => [t.id, t]));
  const guestsAtTable = new Map<string, string[]>();
  const wcAtTable = new Map<string, string[]>();

  for (const g of pre.guests) {
    const tId = tableOfGuest.get(g.id);
    if (!tId || !tableById.has(tId)) {
      violations.push({
        code: 'H5',
        guestIds: [g.id],
        message: `Guest ${g.id} is not assigned to a valid table.`,
      });
      continue;
    }
    const list = guestsAtTable.get(tId) ?? [];
    list.push(g.id);
    guestsAtTable.set(tId, list);
    if (g.wheelchair) {
      const wcList = wcAtTable.get(tId) ?? [];
      wcList.push(g.id);
      wcAtTable.set(tId, wcList);
    }
  }

  violations.push(...checkTableAndPairRules(pre, tableOfGuest, guestsAtTable, wcAtTable));

  for (const g of pre.guests) {
    if (!g.pinned) continue;
    const assignedTable = tableOfGuest.get(g.id);
    if (assignedTable !== g.pinned.tableId) {
      violations.push({
        code: 'H6',
        guestIds: [g.id],
        tableId: assignedTable,
        message: `Pinned guest ${g.id} must be at table ${g.pinned.tableId}.`,
      });
    }
  }

  return violations;
}

export function validateAssignment(
  pre: PreprocessedProblem,
  assignments: readonly Assignment[],
): Violation[] {
  const violations: Violation[] = [];
  const tableById = new Map(pre.tables.map((t) => [t.id, t]));
  const tableOfGuest = new Map<string, string>();
  const seatOfGuest = new Map<string, Assignment>();
  const guestsAtTable = new Map<string, string[]>();
  const wcAtTable = new Map<string, string[]>();
  const seatOccupants = new Map<string, string[]>();

  for (const a of assignments) {
    if (seatOfGuest.has(a.guestId)) {
      violations.push({
        code: 'H5',
        guestIds: [a.guestId],
        tableId: a.tableId,
        message: `Guest ${a.guestId} has duplicate seat assignments.`,
      });
      continue;
    }
    const tbl = tableById.get(a.tableId);
    if (!tbl || a.seatIndex < 0 || a.seatIndex >= tbl.capacity || !Number.isInteger(a.seatIndex)) {
      violations.push({
        code: 'H5',
        guestIds: [a.guestId],
        tableId: a.tableId,
        message: `Guest ${a.guestId} has invalid seat ${a.tableId}-S${a.seatIndex}.`,
      });
      continue;
    }

    seatOfGuest.set(a.guestId, a);
    tableOfGuest.set(a.guestId, a.tableId);

    const tList = guestsAtTable.get(a.tableId) ?? [];
    tList.push(a.guestId);
    guestsAtTable.set(a.tableId, tList);

    const seatKey = `${a.tableId}-S${a.seatIndex}`;
    const occ = seatOccupants.get(seatKey) ?? [];
    occ.push(a.guestId);
    seatOccupants.set(seatKey, occ);

    const g = pre.guestById.get(a.guestId);
    if (g?.wheelchair) {
      const wcList = wcAtTable.get(a.tableId) ?? [];
      wcList.push(a.guestId);
      wcAtTable.set(a.tableId, wcList);
      if (tbl.accessible && !tbl.wheelchairSeats.includes(a.seatIndex)) {
        violations.push({
          code: 'H2',
          guestIds: [a.guestId],
          tableId: a.tableId,
          message: `Wheelchair user ${a.guestId} at ${a.tableId} seat ${a.seatIndex + 1} (must use ${tbl.wheelchairSeats.map((s) => s + 1).join(' or ')}).`,
        });
      }
    }
  }

  for (const g of pre.guests) {
    if (!seatOfGuest.has(g.id)) {
      violations.push({
        code: 'H5',
        guestIds: [g.id],
        message: `Confirmed guest ${g.id} has no seat assignment.`,
      });
    }
  }

  for (const [seatKey, occ] of seatOccupants) {
    if (occ.length > 1) {
      violations.push({
        code: 'H5',
        guestIds: occ,
        tableId: seatKey.split('-')[0],
        message: `Seat ${seatKey} holds ${occ.length} guests (${occ.join(', ')}).`,
      });
    }
  }

  violations.push(...checkTableAndPairRules(pre, tableOfGuest, guestsAtTable, wcAtTable));

  for (const g of pre.guests) {
    if (!g.pinned) continue;
    const assigned = seatOfGuest.get(g.id);
    const wrongTable = !assigned || assigned.tableId !== g.pinned.tableId;
    const wrongSeat =
      g.pinned.seatIndex !== undefined && (!assigned || assigned.seatIndex !== g.pinned.seatIndex);
    if (wrongTable || wrongSeat) {
      violations.push({
        code: 'H6',
        guestIds: [g.id],
        tableId: assigned?.tableId,
        message: `Pinned guest ${g.id} must stay at ${g.pinned.tableId}${g.pinned.seatIndex !== undefined ? ` seat ${g.pinned.seatIndex + 1}` : ''}.`,
      });
    }
  }

  return violations;
}

export function hardViolations(
  pre: PreprocessedProblem,
  tableOfParty: Map<string, string>,
): Violation[] {
  return hardViolationsForGuests(pre, expandPartyMap(pre, tableOfParty));
}
