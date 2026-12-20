import type { Guest, Tier, Weights } from '@vivaha/shared';
import type { Party, PreprocessedProblem } from './preprocess';
import { expandPartyMap } from './validate';

export interface UtilityResult {
  total: number;
  breakdown: Record<string, number>;
}

export const APART_MIN_METRES = 10.8; // 3 table pitches (PRD 7.4)

export function viewWeightFor(tier: Tier, vip: boolean, weights: Weights): number {
  if (tier === 'P0') return weights.view.P0;
  if (tier === 'P1') return weights.view.P1;
  if (vip) return weights.view.vip;
  return weights.view.other;
}

export function guestTableScore(
  pre: PreprocessedProblem,
  guest: Guest,
  tableId: string,
  weights: Weights,
): number {
  const tf = pre.tableFeatures.get(tableId)!;
  const tbl = tf.table;
  const tier = pre.guestTier.get(guest.id)!;
  const need = pre.guestNeed.get(guest.id)!;
  let score = 0;

  if (tier !== 'P4') score += weights.warmth[tier] * need * tbl.warmth;
  if (need >= 0.8 && (tier === 'P0' || tier === 'P1')) {
    score -= weights.draught[tier] * tbl.draught;
  }
  score += (viewWeightFor(tier, guest.vip, weights) * tf.viewBase) / 100;
  if (tbl.zone === guest.category) score += weights.zone;
  return score;
}

export function partyTableScore(
  pre: PreprocessedProblem,
  party: Party,
  tableId: string,
  weights: Weights,
): number {
  let score = 0;
  for (const gid of party.guestIds) {
    score += guestTableScore(pre, pre.guestById.get(gid)!, tableId, weights);
  }
  return score;
}

export function utilityForGuests(
  pre: PreprocessedProblem,
  tableOfGuest: Map<string, string>,
  weights: Weights,
): UtilityResult {
  let warmthTerm = 0;
  let draughtTerm = 0;
  let viewTerm = 0;
  let zoneTerm = 0;

  const tablesByGroup = new Map<string, Set<string>>();

  for (const g of pre.guests) {
    const tId = tableOfGuest.get(g.id);
    if (!tId) continue;
    const tf = pre.tableFeatures.get(tId)!;
    const tbl = tf.table;
    const tier = pre.guestTier.get(g.id)!;
    const need = pre.guestNeed.get(g.id)!;

    if (g.groupId) {
      const set = tablesByGroup.get(g.groupId) ?? new Set<string>();
      set.add(tId);
      tablesByGroup.set(g.groupId, set);
    }

    if (tier !== 'P4') warmthTerm += weights.warmth[tier] * need * tbl.warmth;
    if (need >= 0.8 && (tier === 'P0' || tier === 'P1')) {
      draughtTerm -= weights.draught[tier] * tbl.draught;
    }
    viewTerm += (viewWeightFor(tier, g.vip, weights) * tf.viewBase) / 100;
    if (tbl.zone === g.category) zoneTerm += weights.zone;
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
  for (const [a, b] of pre.cannotPairs) {
    const tA = tableOfGuest.get(a);
    const tB = tableOfGuest.get(b);
    if (!tA || !tB || tA === tB) continue;
    const tblA = pre.tableFeatures.get(tA)!.table;
    const tblB = pre.tableFeatures.get(tB)!.table;
    if (Math.hypot(tblA.x - tblB.x, tblA.z - tblB.z) >= APART_MIN_METRES) {
      apartTerm += weights.apart;
    }
  }

  const total = warmthTerm + draughtTerm + viewTerm + zoneTerm + cohesionTerm + apartTerm;
  return {
    total,
    breakdown: {
      warmth: warmthTerm,
      draught: draughtTerm,
      view: viewTerm,
      zone: zoneTerm,
      cohesion: cohesionTerm,
      apart: apartTerm,
    },
  };
}

export function utility(
  pre: PreprocessedProblem,
  tableOfParty: Map<string, string>,
  weights: Weights,
): UtilityResult {
  return utilityForGuests(pre, expandPartyMap(pre, tableOfParty), weights);
}
