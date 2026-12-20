import type { Assignment, Explanation, MovedGuest, Plan, ScarcityReport, Tier, Violation } from '@vivaha/shared';

export const MAX_ASSIGN_BYTES = 300_000;

export interface CompactAssignDoc {
  a: string[];
  v: Array<[Violation['code'], string, string[], string]>;
  e: Array<[string, Tier, string[]]>;
  s: ScarcityReport;
  m?: Array<[string, string, number, string, number, Tier, string]>;
}

export const MEASURE_BYTES = (val: unknown): number =>
  Buffer.byteLength(JSON.stringify(val), 'utf8');

/** Pack Plan assignment payload into compact arrays strictly under 300 KB (PRD 8.5). */
export function compactPlanAssign(plan: Plan): CompactAssignDoc {
  const doc: CompactAssignDoc = {
    a: plan.assignments.map(
      (x) => `${x.guestId}|${x.tableId}|${x.seatIndex}|${x.manual ? '1' : '0'}`,
    ),
    v: plan.violations.map((v) => [v.code, v.tableId ?? '', v.guestIds, v.message]),
    e: plan.explanations.map((x) => [x.guestId, x.tier, x.reasons]),
    s: plan.scarcity,
  };
  if (plan.movedGuests && plan.movedGuests.length > 0) {
    doc.m = plan.movedGuests.map((m) => [
      m.guestId,
      m.from.tableId,
      m.from.index,
      m.to.tableId,
      m.to.index,
      m.tier,
      m.reason,
    ]);
  }
  const bytes = MEASURE_BYTES(doc);
  if (bytes >= MAX_ASSIGN_BYTES) {
    throw new Error(`ASSIGN item size ${bytes} exceeds 300 KB limit`);
  }
  return doc;
}

/** Expand compact DynamoDB ASSIGN document back to frozen Plan contract arrays. */
export function expandPlanAssign(doc: CompactAssignDoc): Pick<
  Plan,
  'assignments' | 'violations' | 'explanations' | 'scarcity' | 'movedGuests'
> {
  const assignments: Assignment[] = doc.a.map((row) => {
    const [guestId, tableId, idxStr, manStr] = row.split('|');
    return {
      guestId,
      tableId,
      seatIndex: Number(idxStr),
      ...(manStr === '1' ? { manual: true } : {}),
    };
  });

  const violations: Violation[] = doc.v.map(([code, tableId, guestIds, message]) => ({
    code,
    ...(tableId ? { tableId } : {}),
    guestIds,
    message,
  }));

  const explanations: Explanation[] = doc.e.map(([guestId, tier, reasons]) => ({
    guestId,
    tier,
    reasons,
  }));

  const movedGuests: MovedGuest[] | undefined = doc.m?.map(
    ([guestId, fromTable, fromIdx, toTable, toIdx, tier, reason]) => ({
      guestId,
      from: { tableId: fromTable, index: fromIdx },
      to: { tableId: toTable, index: toIdx },
      tier,
      reason,
    }),
  );

  return {
    assignments,
    violations,
    explanations,
    scarcity: doc.s,
    ...(movedGuests ? { movedGuests } : {}),
  };
}
