import type {
  Assignment,
  Explanation,
  Plan,
  ScarcityReport,
  Tier,
  Weights,
} from '@vivaha/shared';
import type { PreprocessedProblem } from './preprocess';
import { APART_MIN_METRES, viewWeightFor } from './utility';
import { validateAssignment } from './validate';

export interface WeakDecision {
  guestId: string;
  tier: Tier;
  tableId: string;
  seatIndex: number;
  utility: number;
  reasons: string[];
}

export interface FinalizeMeta {
  planId: string;
  eventId: string;
  mode: 'full' | 'incremental';
  seed: number;
  createdAt: string;
  timeLimited?: boolean;
}

export interface FinalizeResult {
  plan: Plan;
  weakest: WeakDecision[];
}

export function finalize(
  pre: PreprocessedProblem,
  assignments: Assignment[],
  weights: Weights,
  meta: FinalizeMeta,
): FinalizeResult {
  const violations = validateAssignment(pre, assignments);
  const assignByGuest = new Map(assignments.map((a) => [a.guestId, a]));

  let warmthTerm = 0;
  let draughtTerm = 0;
  let viewTerm = 0;
  let zoneTerm = 0;

  const tablesByGroup = new Map<string, Set<string>>();
  for (const a of assignments) {
    const g = pre.guestById.get(a.guestId);
    if (g?.groupId) {
      const set = tablesByGroup.get(g.groupId) ?? new Set<string>();
      set.add(a.tableId);
      tablesByGroup.set(g.groupId, set);
    }
  }

  const byTier: ScarcityReport['byTier'] = {
    P0: { ...pre.scarcity.byTier.P0, warm: 0 },
    P1: { ...pre.scarcity.byTier.P1, warm: 0 },
    P2: { ...pre.scarcity.byTier.P2, warm: 0 },
    P3: { ...pre.scarcity.byTier.P3, warm: 0 },
  };

  const explanations: Explanation[] = [];
  const decisions: WeakDecision[] = [];

  for (const g of pre.guests) {
    const a = assignByGuest.get(g.id);
    if (!a) continue;
    const tf = pre.tableFeatures.get(a.tableId)!;
    const tbl = tf.table;
    const seatView = pre.seatViews.get(a.tableId)![a.seatIndex];
    const tier = pre.guestTier.get(g.id)!;
    const need = pre.guestNeed.get(g.id)!;

    if (tier !== 'P4' && tf.isWarm) {
      byTier[tier].warm++;
    }

    const gWarmth = tier !== 'P4' ? weights.warmth[tier] * need * tbl.warmth : 0;
    const gDraught = need >= 0.8 && (tier === 'P0' || tier === 'P1') ? -weights.draught[tier] * tbl.draught : 0;
    const gView = (viewWeightFor(tier, g.vip, weights) * seatView.score) / 100;
    const gZone = tbl.zone === g.category ? weights.zone : 0;

    warmthTerm += gWarmth;
    draughtTerm += gDraught;
    viewTerm += gView;
    zoneTerm += gZone;

    const reasons: string[] = [];
    const warmLabel = tf.isWarm
      ? 'warm'
      : tbl.warmth < pre.hall.warmth.coldThreshold
        ? 'cold'
        : 'mild';
    reasons.push(`${tier}, ${warmLabel} table ${tbl.id} (${tbl.warmth.toFixed(2)})`);
    reasons.push(
      `seat S${String(a.seatIndex).padStart(2, '0')} view ${Math.round(seatView.score)} ${seatView.band}`,
    );
    if (g.groupId) {
      const used = tablesByGroup.get(g.groupId)?.size ?? 1;
      reasons.push(used === 1 ? `with family ${g.groupId}` : `group ${g.groupId} split across ${used} tables`);
    }
    if (g.wheelchair) {
      reasons.push(`accessible seat ${a.seatIndex + 1}`);
    }

    explanations.push({ guestId: g.id, tier, reasons });
    decisions.push({
      guestId: g.id,
      tier,
      tableId: a.tableId,
      seatIndex: a.seatIndex,
      utility: gWarmth + gDraught + gView + gZone,
      reasons,
    });
  }

  let cohesionTerm = 0;
  for (const tIds of tablesByGroup.values()) {
    if (tIds.size <= 1) continue;
    const list = [...tIds].map((id) => pre.tableFeatures.get(id)!.table);
    let maxDist = 0;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const d = Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z);
        if (d > maxDist) maxDist = d;
      }
    }
    cohesionTerm -= weights.cohesion.split * (list.length - 1) + weights.cohesion.far * (maxDist / 10);
  }

  let apartTerm = 0;
  for (const [aId, bId] of pre.cannotPairs) {
    const a = assignByGuest.get(aId);
    const b = assignByGuest.get(bId);
    if (!a || !b || a.tableId === b.tableId) continue;
    const tA = pre.tableFeatures.get(a.tableId)!.table;
    const tB = pre.tableFeatures.get(b.tableId)!.table;
    if (Math.hypot(tA.x - tB.x, tA.z - tB.z) >= APART_MIN_METRES) {
      apartTerm += weights.apart;
    }
  }

  const total = warmthTerm + draughtTerm + viewTerm + zoneTerm + cohesionTerm + apartTerm;
  const openTables = pre.tables.filter((t) => !t.closed);
  const totalSeats = openTables.reduce((sum, t) => sum + t.capacity, 0);

  decisions.sort((a, b) => a.utility - b.utility || a.guestId.localeCompare(b.guestId));
  const weakest = decisions.slice(0, 10);

  const plan: Plan = {
    planId: meta.planId,
    eventId: meta.eventId,
    status: violations.length === 0 ? 'SUCCEEDED' : 'FAILED',
    mode: meta.mode,
    seed: meta.seed,
    createdAt: meta.createdAt,
    assignments,
    violations,
    score: {
      total,
      breakdown: {
        warmth: warmthTerm,
        draught: draughtTerm,
        view: viewTerm,
        zone: zoneTerm,
        cohesion: cohesionTerm,
        apart: apartTerm,
      },
    },
    scarcity: {
      warmSeats: pre.scarcity.warmSeats,
      warmDemand: pre.scarcity.warmDemand,
      byTier,
    },
    explanations,
    stats: {
      guests: pre.guests.length,
      tables: openTables.length,
      seatsPerTable: pre.hall.tables.seatsPerTable,
      assigned: assignments.length,
      emptySeats: Math.max(0, totalSeats - assignments.length),
    },
    ...(meta.timeLimited ? { timeLimited: true } : {}),
  };

  return { plan, weakest };
}
