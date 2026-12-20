import type { Delta, Guest, HallConfig, Plan, TableDef, Weights } from '@vivaha/shared';
import { repair } from '@vivaha/solver/browser';

export const LATE_RSVP_COPY = {
  headline: 'A family RSVPs at 11 pm.',
  cta: 'Run this repair in the demo',
  steps: [
    {
      num: '1',
      title: 'Add the family',
      detail: 'Mehta family, six guests, Nani is 82.',
    },
    {
      num: '2',
      title: 'The repair runs',
      detail: 'Step Functions keeps every vulnerable guest in place first.',
    },
    {
      num: '3',
      title: 'See who moved',
      detail: 'Moved seats highlight in gold while priority-zero guests stay warm.',
    },
  ],
} as const;

export const AWS_COPY = {
  headline: 'Built on AWS, and you can see it work.',
  body: 'Amplify hosts the 3D app. API Gateway and Lambda run the API and the solver. Step Functions runs the steps in order, retries them and records every run. DynamoDB keeps guests and plans.',
  badge: 'Built for Winter Hacks 2026 with AWS Builder Center',
  nodes: [
    { id: 'browser', title: 'Browser', sub: '3D app' },
    { id: 'amplify', title: 'Amplify Hosting', sub: 'serves the app, builds from GitHub' },
    { id: 'apigw', title: 'API Gateway', sub: 'REST API, throttled' },
    { id: 'lambda', title: 'Lambda', sub: 'API and solver' },
  ],
  workflowStages: ['Validate', 'Score seats', 'Solve', 'Check', 'Save'] as const,
  dynamoNode: { id: 'dynamo', title: 'DynamoDB', sub: 'plans, guests' },
} as const;

export const SHARE_SECTION_COPY = {
  headline: 'Send each guest their own view.',
  body: 'One link or QR code per guest. They see their table, their seat and the view of the mandap, and nothing about anyone else.',
  cta: 'Open a sample guest link',
} as const;

export const CLOSING_COPY = {
  headline: 'See your wedding before it happens.',
  primaryCta: 'Open demo wedding',
  secondaryCta: 'Read the architecture',
} as const;

export const FOOTER_COPY = {
  githubUrl: 'https://github.com/adityarajgupta154/VIVAHA-3D',
  productLinks: [
    { label: 'How it works', href: '#problem' },
    { label: 'Views', href: '#views' },
    { label: 'Solver', href: '#solver' },
    { label: 'AWS', href: '#aws' },
  ],
  buildLinks: [
    { label: 'GitHub', href: 'https://github.com/adityarajgupta154/VIVAHA-3D', external: true },
    { label: 'README', href: 'https://github.com/adityarajgupta154/VIVAHA-3D#readme', external: true },
    { label: 'Architecture', href: '#aws', external: false },
    { label: 'Asset credits', href: 'https://github.com/adityarajgupta154/VIVAHA-3D/blob/main/docs/ASSETS.md', external: true },
  ],
  eventLine: 'Built for Winter Hacks 2026, WeMakeDevs and AWS Builder Center',
  tagline: 'Every guest matters. Every seat has a purpose.',
  creditLine: 'Hall models and textures are credited in the asset list.',
} as const;

export interface LateRsvpSummary {
  repairedPlan: Plan;
  addedCount: number;
  movedCount: number;
  movedP0: number;
  movedSeatKeys: Set<string>;
  addedSeatKeys: Set<string>;
  resultSentence: string;
}

/** Run real incremental repair for late-01 and bind the exact sentence from movedGuests (DESIGN 10.8). */
export function buildLateRsvpShowcase(
  baselinePlan: Plan,
  guests: Guest[],
  delta: Delta,
  tables: TableDef[],
  hall: HallConfig,
  weights: Weights,
): LateRsvpSummary {
  const repaired = repair({
    baselinePlan,
    guests,
    delta,
    tables,
    hall,
    weights,
    seed: 1,
    maxMoves: 10,
  });

  const addedCount = delta.addParties.reduce((sum, p) => sum + p.guests.length, 0);
  const movedGuests = repaired.plan.movedGuests ?? [];
  const movedCount = movedGuests.length;
  const movedP0 = repaired.movedByTier.P0 ?? 0;

  const movedSeatKeys = new Set<string>(
    movedGuests.map((m) => `${m.to.tableId}:${m.to.index}`),
  );
  const baseIds = new Set(baselinePlan.assignments.map((a) => a.guestId));
  const addedSeatKeys = new Set<string>(
    repaired.plan.assignments
      .filter((a) => !baseIds.has(a.guestId))
      .map((a) => `${a.tableId}:${a.seatIndex}`),
  );

  const vulnNote =
    movedP0 === 0
      ? 'None of the vulnerable guests moved.'
      : `${movedP0} priority-zero guest moved.`;
  const resultSentence = `${addedCount} seated. ${movedCount} moved. ${vulnNote}`;

  return {
    repairedPlan: repaired.plan,
    addedCount,
    movedCount,
    movedP0,
    movedSeatKeys,
    addedSeatKeys,
    resultSentence,
  };
}
