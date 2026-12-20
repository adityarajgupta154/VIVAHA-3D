import type { PreprocessedProblem } from './preprocess';

export type InfeasibleReason = 'seats' | 'wheelchair' | 'mustSitWith' | 'conflict' | 'pinned';

export interface InfeasibleIssue {
  reason: InfeasibleReason;
  ids: string[];
  message: string;
  fix: string;
}

export interface InfeasibleResult {
  status: 'INFEASIBLE';
  reasons: string[];
  issues: InfeasibleIssue[];
}

export function necessaryChecks(pre: PreprocessedProblem): InfeasibleIssue[] {
  const issues: InfeasibleIssue[] = [];
  const openTables = pre.tables.filter((t) => !t.closed);
  const tableById = new Map(pre.tables.map((t) => [t.id, t]));
  const totalSeats = openTables.reduce((sum, t) => sum + t.capacity, 0);

  // 1. Confirmed guests exceed open seats (PRD 7.8)
  if (pre.guests.length > totalSeats) {
    const excess = pre.guests.length - totalSeats;
    issues.push({
      reason: 'seats',
      ids: openTables.map((t) => t.id),
      message: `Seats: ${pre.guests.length} confirmed guests for ${totalSeats} open seats.`,
      fix: `Open another table or remove ${excess} guest${excess === 1 ? '' : 's'}.`,
    });
  }

  // 2. Wheelchair users exceed accessible capacity (PRD 7.8)
  const wcGuests = pre.guests.filter((g) => g.wheelchair);
  const wcCapacity = openTables
    .filter((t) => t.accessible)
    .reduce((sum, t) => sum + t.wheelchairSeats.length, 0);
  if (wcGuests.length > wcCapacity) {
    issues.push({
      reason: 'wheelchair',
      ids: wcGuests.map((g) => g.id),
      message: `Wheelchair seats: ${wcGuests.length} wheelchair users for ${wcCapacity} accessible spots.`,
      fix: `Mark ${Math.ceil((wcGuests.length - wcCapacity) / 2)} more table(s) accessible or reduce wheelchair requirements.`,
    });
  }

  // 3. A mustSitWith group of more than table capacity (10) that cannot be split (PRD 7.8)
  const maxTableCap = pre.hall.tables.seatsPerTable;
  for (const comp of pre.mustComponents) {
    if (comp.length > maxTableCap) {
      issues.push({
        reason: 'mustSitWith',
        ids: comp,
        message: `Must-sit-with group (${comp.length} guests) exceeds max table capacity of ${maxTableCap}.`,
        fix: `Remove must-sit-with links so the group is at most ${maxTableCap} guests.`,
      });
    }
  }

  // 4. Pair that is both mustSitWith (same component) and cannotSitWith (PRD 7.8)
  const compOfGuest = new Map<string, number>();
  pre.mustComponents.forEach((comp, idx) => {
    for (const id of comp) compOfGuest.set(id, idx);
  });
  for (const [a, b] of pre.cannotPairs) {
    if (compOfGuest.get(a) === compOfGuest.get(b)) {
      issues.push({
        reason: 'conflict',
        ids: [a, b],
        message: `Guests ${a} and ${b} are required to sit together and forbidden from sharing a table.`,
        fix: `Remove either the must-sit-with or cannot-sit-with rule between ${a} and ${b}.`,
      });
    }
  }

  // 5. Pinned guest conflicts (PRD 7.8)
  const occupiedSeats = new Map<string, string>();
  const pinnedPerTable = new Map<string, number>();

  for (const g of pre.guests) {
    if (!g.pinned) continue;
    const tbl = tableById.get(g.pinned.tableId);
    if (!tbl || tbl.closed) {
      issues.push({
        reason: 'pinned',
        ids: [g.id, g.pinned.tableId],
        message: `Guest ${g.id} is pinned to ${!tbl ? 'unknown' : 'closed'} table ${g.pinned.tableId}.`,
        fix: `Re-pin ${g.id} to an open table or unpin them.`,
      });
      continue;
    }

    pinnedPerTable.set(tbl.id, (pinnedPerTable.get(tbl.id) ?? 0) + 1);
    if (pinnedPerTable.get(tbl.id)! > tbl.capacity) {
      issues.push({
        reason: 'pinned',
        ids: [g.id, tbl.id],
        message: `More than ${tbl.capacity} guests are pinned to table ${tbl.id}.`,
        fix: `Unpin extra guests from table ${tbl.id}.`,
      });
    }

    if (g.pinned.seatIndex !== undefined) {
      const seatKey = `${tbl.id}-S${g.pinned.seatIndex}`;
      const existing = occupiedSeats.get(seatKey);
      if (existing) {
        issues.push({
          reason: 'pinned',
          ids: [existing, g.id, tbl.id],
          message: `Two pinned guests (${existing} and ${g.id}) share ${tbl.id} seat ${g.pinned.seatIndex + 1}.`,
          fix: `Move one pinned guest to another seat or unpin them.`,
        });
      } else {
        occupiedSeats.set(seatKey, g.id);
      }
    }

    if (g.wheelchair) {
      const badTable = !tbl.accessible;
      const badSeat =
        g.pinned.seatIndex !== undefined && !tbl.wheelchairSeats.includes(g.pinned.seatIndex);
      if (badTable || badSeat) {
        issues.push({
          reason: 'pinned',
          ids: [g.id, tbl.id],
          message: `Wheelchair user ${g.id} is pinned to ${tbl.id}${g.pinned.seatIndex !== undefined ? ` seat ${g.pinned.seatIndex + 1}` : ''}, which is not wheelchair-accessible.`,
          fix: `Pin ${g.id} to an accessible table (${pre.hall.tables.accessible.join(', ')}) at a wheelchair seat.`,
        });
      }
    }
  }

  return issues;
}

export function checkInfeasibility(pre: PreprocessedProblem): InfeasibleResult | null {
  const issues = necessaryChecks(pre);
  if (issues.length === 0) return null;
  return {
    status: 'INFEASIBLE',
    reasons: issues.map((i) => `${i.reason}: ${i.message} ${i.fix}`),
    issues,
  };
}
