import { deg, viewScore, type Guest, type HallConfig, type Plan, type TableDef, type ViewBand } from '@vivaha/shared';
import { BAND_BADGE_INFO } from './seatTelemetry';

export const SEAT_VIEW_COPY = {
  headline: 'Stand at any seat.',
  body: 'Drag to look around. Use the arrow keys to turn, R to face the mandap again, and the comma and full stop keys to move to the next chair.',
} as const;

export const SOLVER_COPY = {
  headline: 'Some rules never bend. Others are balanced.',
  note: 'The same input and seed always produce the same plan, and the plan says why each guest sits where they do.',
} as const;

export interface ViewScaleBand {
  band: ViewBand;
  label: string;
  rangeLabel: string;
  minDeg: number;
  maxDeg: number;
  widthPct: number;
  bgClass: string;
  textClass: string;
}

export const VIEW_SCALE_BANDS: readonly ViewScaleBand[] = [
  {
    band: 'Front',
    label: 'Front',
    rangeLabel: '0°–45°',
    minDeg: 0,
    maxDeg: 45,
    widthPct: (45 / 180) * 100,
    bgClass: 'bg-success-bg',
    textClass: 'text-success',
  },
  {
    band: 'Side',
    label: 'Side',
    rangeLabel: '46°–100°',
    minDeg: 45,
    maxDeg: 100,
    widthPct: (55 / 180) * 100,
    bgClass: 'bg-blush-wash',
    textClass: 'text-maroon',
  },
  {
    band: 'Over-shoulder',
    label: 'Over the shoulder',
    rangeLabel: '101°–140°',
    minDeg: 100,
    maxDeg: 140,
    widthPct: (40 / 180) * 100,
    bgClass: 'bg-warning-bg',
    textClass: 'text-warning',
  },
  {
    band: 'Back-turned',
    label: 'Back turned',
    rangeLabel: '140°–180°',
    minDeg: 140,
    maxDeg: 180,
    widthPct: (40 / 180) * 100,
    bgClass: 'bg-danger-bg',
    textClass: 'text-danger',
  },
] as const;

export interface SolverRuleRow {
  id: string;
  neverBroken: string;
  balanced: string;
}

export const SOLVER_RULE_ROWS: readonly SolverRuleRow[] = [
  {
    id: 'r1',
    neverBroken: 'Table capacity',
    balanced: 'Dadi and other grandparents warm and away from the draught',
  },
  {
    id: 'r2',
    neverBroken: 'Wheelchair users at accessible tables',
    balanced: 'Families together',
  },
  {
    id: 'r3',
    neverBroken: 'Two uncles at different tables',
    balanced: 'A good view of the mandap',
  },
  {
    id: 'r4',
    neverBroken: 'Caregivers with their guests',
    balanced: 'Zones that match the guest list',
  },
  {
    id: 'r5',
    neverBroken: 'Pinned seats stay',
    balanced: 'Few moves after a late RSVP',
  },
] as const;

export interface PriorityWarmthBar {
  tier: 'P0' | 'P1' | 'P2' | 'P3';
  label: string;
  guests: number;
  warm: number;
  other: number;
  warmPct: number;
}

const PRIORITY_LABELS: Record<'P0' | 'P1' | 'P2' | 'P3', string> = {
  P0: 'Needs warmth',
  P1: 'Prefers warmth',
  P2: 'Hosts and VIP',
  P3: 'Asked for warmth',
};

export interface SeatComparisonThumb {
  seatId: string;
  tableId: string;
  seatIndex: number;
  title: string;
  wheelchair: boolean;
  score: number;
  absTurnDeg: number;
  bandLabel: string;
  bandClass: string;
}

export function computeSeatComparisonThumb(
  seatId: string,
  table: TableDef,
  seatIndex: number,
  plan: Plan,
  guestsById: Record<string, Guest>,
  config: HallConfig,
): SeatComparisonThumb {
  const assign = plan.assignments.find((a) => a.tableId === table.id && a.seatIndex === seatIndex);
  const wheelchair = assign ? Boolean(guestsById[assign.guestId]?.wheelchair) : false;
  const vs = viewScore(table, seatIndex, config, wheelchair);
  const badge = BAND_BADGE_INFO[vs.band];
  return {
    seatId,
    tableId: table.id,
    seatIndex,
    title: `Table ${table.id.slice(1)}, seat ${seatIndex + 1}`,
    wheelchair,
    score: Math.round(vs.score),
    absTurnDeg: Math.min(180, Math.max(0, Math.abs(deg(vs.turnAngle)))),
    bandLabel: badge.label,
    bandClass: badge.className,
  };
}

export function scaleMarkerPercent(absTurnDeg: number): number {
  const clamped = Math.min(180, Math.max(0, absTurnDeg));
  return (clamped / 180) * 100;
}

export function buildPriorityWarmthBars(plan: Plan): PriorityWarmthBar[] {
  const tiers: readonly ('P0' | 'P1' | 'P2' | 'P3')[] = ['P0', 'P1', 'P2', 'P3'];
  return tiers.map((tier) => {
    const row = plan.scarcity.byTier[tier];
    const warm = Math.min(row.guests, Math.max(0, row.warm));
    const other = Math.max(0, row.guests - warm);
    return {
      tier,
      label: PRIORITY_LABELS[tier],
      guests: row.guests,
      warm,
      other,
      warmPct: row.guests > 0 ? Math.round((warm / row.guests) * 100) : 0,
    };
  });
}
