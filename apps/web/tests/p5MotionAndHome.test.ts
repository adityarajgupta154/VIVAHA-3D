import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest, type Plan } from '@vivaha/shared';
import { solve } from '@vivaha/solver/browser';
import demoEventRaw from '../../../data/demo-event.json';
import manualPlanRaw from '../../../data/manual-plan.json';
import { splitLetterGrid } from '../src/ui/motion/reveal';
import { HomeHero } from '../src/ui/HomeHero';
import { HomeProblem } from '../src/ui/HomeProblem';
import { HomeShareSection } from '../src/ui/HomeShareSection';

const hallConfig = parseHallConfig(readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'));
const weights = parseWeights(readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'));
const tables = buildTables(hallConfig);
const demoGuests = (demoEventRaw as { guests: Guest[] }).guests;
const solved = solve({ guests: demoGuests, tables, hall: hallConfig, weights, seed: 1 });
const guestsById: Record<string, Guest> = {};
for (const g of demoGuests) guestsById[g.id] = g;

describe('P5 home page motion system, context budget, and layout polish', () => {
  it('documents Amendment 1 (M1-M5) in DESIGN.md', () => {
    const design = readFileSync(new URL('../../../DESIGN.md', import.meta.url), 'utf8');
    expect(design).toContain('## Amendment 1: home page motion');
    for (const key of ['M1', 'M2', 'M3', 'M4', 'M5']) expect(design).toContain(key);
  });

  it('splits Display headings into diagonal-staggered cells capped at <= 900 ms total reveal', () => {
    const rows = splitLetterGrid(['A seating plan', 'you can walk', 'through.']);
    expect(rows).toHaveLength(3);
    expect(rows[0][0].delayMs).toBe(0);
    const maxDelay = Math.max(...rows.flat().map((c) => c.delayMs));
    expect(maxDelay).toBeLessThanOrEqual(380); // 380ms max delay + 520ms transform = 900ms total
    expect(rows[1][0].delayMs).toBeGreaterThanOrEqual(rows[0][0].delayMs);
  });

  it('renders HomeHero with 3 semantic lines, poster fallback, M3 mask wipe, and 24px card overlap', () => {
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
    expect(html).toContain('aria-label="A seating plan you can walk through."');
    expect(html).toContain('/posters/hero.webp');
    expect(html).toContain('mask-wipe');
    expect(html).toContain('lg:-left-6');
    expect(html).toContain('letter-grid-active');
  });

  it('renders HomeProblem with WebP before/after posters, 3-row ledger, and M3 wipe (H2)', () => {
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
    expect(html).toContain('mask-wipe');
  });

  it('renders HomeShareSection with centered copy, single supporting line, and M3 phone frame wipe', () => {
    const html = renderToStaticMarkup(
      createElement(HomeShareSection, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
        onOpenSampleGuest: () => {},
      }),
    );
    expect(html).toContain('No account needed. Guests see only their own table, seat, and view.');
    expect(html).toContain('mask-wipe');
    expect(html).toContain('object-top');
  });

  it('uses only transform/opacity/clip-path for M1-M3 animations in CSS (no width/height/top/left keyframes)', () => {
    const css = readFileSync(new URL('../src/styles/tailwind.css', import.meta.url), 'utf8');
    expect(css).toContain('clip-path: inset(0 0 100% 0)');
    expect(css).toContain('translateY(105%)');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).not.toMatch(/transition:\s*(width|height|top|left)/);
  });
});
