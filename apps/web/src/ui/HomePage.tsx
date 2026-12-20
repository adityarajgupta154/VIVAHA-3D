import { useCallback, useMemo, useState } from 'react';
import { buildTables, type Delta, type Guest, type HallConfig, type Plan, type Weights } from '@vivaha/shared';
import { solve } from '@vivaha/solver/browser';
import late01Raw from '../../../../data/deltas/late-01.json';
import manualPlanRaw from '../../../../data/manual-plan.json';
import type { PublicSeatResponse } from '../api/types';
import { HomeAwsSection } from './HomeAwsSection';
import { HomeClosingAndFooter } from './HomeClosingAndFooter';
import { HomeFiveViews } from './HomeFiveViews';
import { HomeHero } from './HomeHero';
import { HomeLateRsvp } from './HomeLateRsvp';
import { HomeNav } from './HomeNav';
import { HomeProblem } from './HomeProblem';
import { HomeSeatView } from './HomeSeatView';
import { HomeShareSection } from './HomeShareSection';
import { HomeSolver } from './HomeSolver';
import { Button } from './base/Button';
import { Dialog } from './base/Feedback';
import { buildLateRsvpShowcase } from './homeLowerData';
import { LogoCutoutIntro } from './motion/LogoCutoutIntro';
import { useSmoothScroll } from './motion/useSmoothScroll';

export interface HomePageProps {
  hallConfig: HallConfig;
  weights: Weights;
  demoGuests: Guest[];
  onOpenDemo: (preSolvedPlan: Plan, opts?: { openLateRsvp?: boolean }) => void;
  onOpenSampleGuest?: (sample: PublicSeatResponse) => void;
}

export function HomePage({
  hallConfig,
  weights,
  demoGuests,
  onOpenDemo,
  onOpenSampleGuest,
}: HomePageProps): JSX.Element {
  const [videoOpen, setVideoOpen] = useState(false);
  const [heroReady, setHeroReady] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  useSmoothScroll();
  const handleHeroReady = useCallback(() => setHeroReady(true), []);
  const handleIntroDone = useCallback(() => setIntroDone(true), []);

  const { tables, plan, guestsById, lateRsvpSummary } = useMemo(() => {
    const builtTables = buildTables(hallConfig);
    const solved = solve({ guests: demoGuests, tables: builtTables, hall: hallConfig, weights, seed: 1 });
    const gMap: Record<string, Guest> = {};
    for (const g of demoGuests) gMap[g.id] = g;
    const summary = buildLateRsvpShowcase(
      solved.plan,
      demoGuests,
      late01Raw as Delta,
      builtTables,
      hallConfig,
      weights,
    );
    return { tables: builtTables, plan: solved.plan, guestsById: gMap, lateRsvpSummary: summary };
  }, [hallConfig, weights, demoGuests]);

  return (
    <div className="min-h-screen overflow-x-clip bg-ivory font-ui text-brown">
      <HomeNav onOpenDemo={() => onOpenDemo(plan)} />
      <LogoCutoutIntro ready={heroReady} progress={heroReady ? 1 : 0.62} onDone={handleIntroDone} />
      <main>
        <HomeHero
          hallConfig={hallConfig}
          tables={tables}
          plan={plan}
          guestsById={guestsById}
          introDone={introDone}
          onReady={handleHeroReady}
          onOpenDemo={() => onOpenDemo(plan)}
          onWatchVideo={() => setVideoOpen(true)}
        />
        <HomeProblem
          hallConfig={hallConfig}
          tables={tables}
          manualPlan={manualPlanRaw as Plan}
          solvedPlan={plan}
          guestsById={guestsById}
        />
        <HomeFiveViews
          hallConfig={hallConfig}
          tables={tables}
          plan={plan}
          guestsById={guestsById}
        />
        <HomeSeatView
          hallConfig={hallConfig}
          tables={tables}
          plan={plan}
          guestsById={guestsById}
        />
        <HomeSolver plan={plan} />
        <HomeLateRsvp
          hallConfig={hallConfig}
          tables={tables}
          baselinePlan={plan}
          summary={lateRsvpSummary}
          onRunRepairDemo={() => onOpenDemo(plan, { openLateRsvp: true })}
        />
        <HomeAwsSection />
        <HomeShareSection
          hallConfig={hallConfig}
          tables={tables}
          plan={plan}
          guestsById={guestsById}
          onOpenSampleGuest={(sample) => onOpenSampleGuest?.(sample)}
        />
        <HomeClosingAndFooter
          hallConfig={hallConfig}
          tables={tables}
          onOpenDemo={() => onOpenDemo(plan)}
        />
      </main>

      <Dialog
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        title="Walkthrough video (3 min)"
        actions={
          <Button variant="primary" size="compact" onClick={() => { setVideoOpen(false); onOpenDemo(plan); }}>
            Open demo wedding
          </Button>
        }
      >
        <p>
          Try the live 3D hall right here on this page, or open the organizer workspace to test constraints, seating repair, and guest share links.
        </p>
      </Dialog>
    </div>
  );
}
