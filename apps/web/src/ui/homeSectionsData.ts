import { viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import type { EngineView } from '../engine/types';

export const PROBLEM_COPY = {
  headline: 'Everyone wants the same warm table.',
  body: 'A winter hall has about 120 warm seats and 180 requests. Grandparents, a new mother, two uncles who must never share a table, and a wheelchair that needs room: someone is always left in the draught unless the plan decides who goes first.',
  leftLabel: 'By hand',
  rightLabel: 'With Vivaha',
} as const;

export interface FiveViewEntrySpec {
  id: EngineView;
  label: string;
  heading: string;
  description: string;
  screenshotPath: string;
}

export const FIVE_VIEW_ENTRIES: readonly FiveViewEntrySpec[] = [
  {
    id: 'mandap',
    label: 'Mandap',
    heading: 'See the stage as guests arrive',
    description: 'Stand on the red carpet and look at the mandap, the canopy and the chandeliers.',
    screenshotPath: '/textures/view-mandap.png',
  },
  {
    id: 'seat',
    label: 'Guest',
    heading: 'Sit where they sit',
    description: 'Pick any seat and see the table, the centrepiece and the mandap from eye height.',
    screenshotPath: '/textures/view-guest.png',
  },
  {
    id: 'side',
    label: 'Side angle',
    heading: 'Read the room',
    description: 'Look across the hall from a corner and check how tables, aisle and stage relate.',
    screenshotPath: '/textures/view-side.png',
  },
  {
    id: 'top',
    label: 'Top',
    heading: 'Plan the floor',
    description: 'Every table in its zone colour, with wheelchair tables and live totals.',
    screenshotPath: '/textures/view-top.png',
  },
  {
    id: 'table',
    label: 'Table',
    heading: 'Check one table',
    description: 'Placard, capacity and the first guests at the table, with the accessible badge.',
    screenshotPath: '/textures/view-table.png',
  },
] as const;

export interface ProblemPin {
  tableId: string;
  xRatio: number;
  zRatio: number;
  text: string;
}

/** Build a plain-words annotation pin strictly from live plan, door, warmth, and view data (DESIGN 10.4). */
export function buildProblemPin(
  guestId: string,
  plan: Plan,
  guestsById: Record<string, Guest>,
  tables: TableDef[],
  config: HallConfig,
  variant: 'before' | 'after',
): ProblemPin | null {
  const assignment = plan.assignments.find((a) => a.guestId === guestId);
  const guest = guestsById[guestId];
  const table = assignment ? tables.find((t) => t.id === assignment.tableId) : undefined;
  if (!assignment || !guest || !table) return null;

  const doorDist = config.doors.length
    ? Math.min(...config.doors.map((d) => Math.hypot(table.x - d.x, table.z - d.z)))
    : 0;
  const vs = viewScore(table, assignment.seatIndex, config, guest.wheelchair);
  const tableNum = table.id.slice(1);
  const facingPhrase =
    vs.band === 'Front'
      ? 'faces the mandap'
      : vs.band === 'Side'
        ? 'clear view of the mandap'
        : vs.band === 'Over-shoulder'
          ? 'angled to the mandap'
          : 'back to the mandap';

  const text =
    variant === 'before'
      ? `Dadi, ${guest.age}: Table ${tableNum}, ${doorDist.toFixed(1)} m from the door, warmth ${table.warmth.toFixed(2)}`
      : `Dadi, ${guest.age}: Table ${tableNum}, warmth ${table.warmth.toFixed(2)}, ${facingPhrase}`;

  return {
    tableId: table.id,
    xRatio: (table.x + config.hall.width * 0.5) / config.hall.width,
    zRatio: (table.z + config.hall.depth * 0.5) / config.hall.depth,
    text,
  };
}

/** Return index of the entry crossing 40% of the viewport height (DESIGN 6, 10.5). */
export function pickActiveViewIndex(entryTops: readonly number[], viewportHeight: number): number {
  if (entryTops.length === 0) return 0;
  const triggerY = viewportHeight * 0.4;
  let active = 0;
  for (let i = 0; i < entryTops.length; i++) {
    if (entryTops[i] <= triggerY) active = i;
  }
  return active;
}

export type ViewportMode = 'mobile' | 'tablet' | 'desktop';

export function resolveViewportMode(widthPx: number): ViewportMode {
  if (widthPx < 768) return 'mobile';
  if (widthPx < 1024) return 'tablet';
  return 'desktop';
}
