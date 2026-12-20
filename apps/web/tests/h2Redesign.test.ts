import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Delta, type Guest, type Plan } from '@vivaha/shared';
import { solve } from '@vivaha/solver/browser';
import demoEventRaw from '../../../data/demo-event.json';
import late01Raw from '../../../data/deltas/late-01.json';
import manualPlanRaw from '../../../data/manual-plan.json';
import { buildLateRsvpShowcase } from '../src/ui/homeLowerData';
import { HomeAwsSection } from '../src/ui/HomeAwsSection';
import { HomeHero } from '../src/ui/HomeHero';
import { HomeLateRsvp } from '../src/ui/HomeLateRsvp';
import { HomeProblem } from '../src/ui/HomeProblem';
import { HomeShareSection } from '../src/ui/HomeShareSection';
import { HomeSolver } from '../src/ui/HomeSolver';
import { HomeViewsStage } from '../src/ui/HomeViewsStage';

const hallConfig = parseHallConfig(readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'));
const weights = parseWeights(readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'));
const tables = buildTables(hallConfig);
const demoGuests = (demoEventRaw as { guests: Guest[] }).guests;
const solved = solve({ guests: demoGuests, tables, hall: hallConfig, weights, seed: 1 });
const guestsById: Record<string, Guest> = {};
for (const g of demoGuests) guestsById[g.id] = g;
const lateSummary = buildLateRsvpShowcase(solved.plan, demoGuests, late01Raw as Delta, tables, hallConfig, weights);

const REQUIRED_POSTERS = [
  'hero.webp',
  'top-before.webp',
  'top-after.webp',
  'seat-t05-s01.webp',
  'seat-t05-s06.webp',
  'phone-seat.webp',
  'late-before.webp',
  'late-after.webp',
] as const;

describe('H2 home page redesign, Amendment 2 (M6), WebP posters, and layout', () => {
  it('documents Amendment 2 (M6 Stroke draw) and updated section 10 in DESIGN.md', () => {
    const design = readFileSync(new URL('../../../DESIGN.md', import.meta.url), 'utf8');
    expect(design).toContain('## Amendment 2: hero stroke draw');
    expect(design).toContain('M6 Stroke draw');
    expect(design).toContain('S3 and S4 Views and Stand at any seat (one pinned stage)');
    expect(design).toContain('S7 Built on AWS');
  });

  it('ships all 8 required WebP posters under 150 KB each', () => {
    for (const file of REQUIRED_POSTERS) {
      const buf = readFileSync(new URL(`../public/posters/${file}`, import.meta.url));
      expect(buf.byteLength).toBeGreaterThan(1024);
      expect(buf.byteLength).toBeLessThanOrEqual(150 * 1024);
    }
  });

  it('configures font preloads, content-visibility, and M6 stroke draw CSS', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('rel="preload"');
    expect(html).toContain('as="font"');
    expect(html).toContain('youngserif');
    expect(html).toContain('hankengrotesk');

    const css = readFileSync(new URL('../src/styles/tailwind.css', import.meta.url), 'utf8');
    expect(css).toContain('.stroke-draw-path');
    expect(css).toContain('stroke-dashoffset');
    expect(css).toContain('.cv-section');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('clamp(36px, 4.2vw, 56px)');
  });

  it('renders S1 hero with M6 underline on "walk", 3-stat strip, and PiP WebP poster', () => {
    const html = renderToStaticMarkup(
      createElement(HomeHero, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
        introDone: true,
        onOpenDemo: () => {},
        onWatchVideo: () => {},
      }),
    );
    expect(html).toContain('stroke-draw-path');
    expect(html).toContain('rounded-l-[32px]');
    expect(html).toContain('/posters/phone-seat.webp');
    expect(html).toContain(String(Object.keys(guestsById).length));
    expect(html).toContain(String(tables.length));
    expect(html).toContain(String(solved.plan.scarcity.warmSeats));
    expect(html).toContain('guests');
    expect(html).toContain('tables');
    expect(html).toContain('warm seats');
  });

  it('renders S2 problem with 3-row ledger and WebP top-before/top-after posters', () => {
    const html = renderToStaticMarkup(
      createElement(HomeProblem, {
        hallConfig,
        tables,
        manualPlan: manualPlanRaw as Plan,
        solvedPlan: solved.plan,
        guestsById,
      }),
    );
    expect(html).toContain('/posters/top-before.webp');
    expect(html).toContain('/posters/top-after.webp');
    expect(html).toContain('Warm seats near heaters');
    expect(html).toContain('Warm seat requests');
    expect(html).toContain('Tables with aisle or wheelchair room');
    expect(html).toContain('cv-section');
  });

  it('renders S3+S4 pinned stage on blush-mat, S5 solver without card boxes, S6 WebP posters, S7 maroon AWS, S8 blush-mat share', () => {
    const stageHtml = renderToStaticMarkup(
      createElement(HomeViewsStage, { hallConfig, tables, plan: solved.plan, guestsById }),
    );
    expect(stageHtml).toContain('bg-blush-mat');
    expect(stageHtml).toContain('/posters/seat-t05-s01.webp');
    expect(stageHtml).toContain('/posters/seat-t05-s06.webp');
    expect(stageHtml).toContain('Stand at any seat.');

    const solverHtml = renderToStaticMarkup(createElement(HomeSolver, { plan: solved.plan }));
    expect(solverHtml).toContain('<table');
    expect(solverHtml).toContain('bg-ivory');

    const lateHtml = renderToStaticMarkup(
      createElement(HomeLateRsvp, {
        hallConfig,
        tables,
        baselinePlan: solved.plan,
        summary: lateSummary,
        onRunRepairDemo: () => {},
      }),
    );
    expect(lateHtml).toContain('/posters/late-before.webp');
    expect(lateHtml).toContain('/posters/late-after.webp');

    const awsHtml = renderToStaticMarkup(createElement(HomeAwsSection));
    expect(awsHtml).toContain('bg-maroon');

    const shareHtml = renderToStaticMarkup(
      createElement(HomeShareSection, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
        onOpenSampleGuest: () => {},
      }),
    );
    expect(shareHtml).toContain('bg-blush-mat');
    expect(shareHtml).toContain('/posters/phone-seat.webp');
  });
});
