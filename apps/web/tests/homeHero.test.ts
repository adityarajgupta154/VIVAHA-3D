import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import { solve } from '@vivaha/solver/browser';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import demoEvent from '../../../data/demo-event.json';
import { createHeroMotionState, stepHeroMotion, stopHeroDrift } from '../src/engine/heroSequence';
import { HomeHero } from '../src/ui/HomeHero';
import { HomeNav } from '../src/ui/HomeNav';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);
const guests = (demoEvent as { guests: Guest[] }).guests;
const tables = buildTables(hallConfig);
const demoSolved = solve({ guests, tables, hall: hallConfig, weights, seed: 1 });
const guestsById = Object.fromEntries(guests.map((g) => [g.id, g]));

describe('Task 30 Home page navigation and hero (DESIGN 6, 10.2, 10.3, 15)', () => {
  it('renders Navigation per DESIGN 10.2 with links, GitHub Ghost button, and Primary Open demo wedding CTA', () => {
    const html = renderToStaticMarkup(
      createElement(HomeNav, { onOpenDemo: () => {} }),
    );
    expect(html).toContain('Vivaha');
    expect(html).toContain('How it works');
    expect(html).toContain('Views');
    expect(html).toContain('Solver');
    expect(html).toContain('AWS');
    expect(html).toContain('GitHub');
    expect(html).toContain('Open demo wedding');
    expect(html).not.toContain('→');
  });

  it('renders HomeHero with exact DESIGN 10.3 copy, live Dadi & Table 05 data, and mobile/fallback controls', () => {
    const html = renderToStaticMarkup(
      createElement(HomeHero, {
        hallConfig,
        tables,
        plan: demoSolved.plan,
        guestsById,
        onOpenDemo: () => {},
        onWatchVideo: () => {},
        webglFallbackOverride: true,
      }),
    );

    expect(html).toContain('A seating plan you can walk through.');
    expect(html).toContain('Solve who sits where for 400 guests, keep Dadi warm and away from the door');
    expect(html).toContain('Open demo wedding');
    expect(html).toContain('Watch the video (3 min)');
    expect(html).toContain('Runs on AWS Amplify, Step Functions and Lambda. Built for Winter Hacks 2026.');

    // Dynamic plan values for Dadi (Kamla Devi, G0201) and Table 05
    expect(html).toContain('Kamla Devi');
    expect(html).toContain('Table 05');
    // Fallback when WebGL unavailable (DESIGN 10.3, H1 Rule 7)
    expect(html).toContain('Load the live hall');
    expect(html).toContain('/posters/hero.webp');
  });

  it('runs 3.2s Mandap-to-Side glide with lights rise, 3-deg 24s drift stopped on pointer, and static reduced-motion', () => {
    const state = createHeroMotionState(false);
    expect(state.phase).toBe('glide');
    expect(state.lightFactor).toBeLessThan(0.1);
    expect(state.cardsVisible).toBe(false);

    // Advance 1.6 s -> halfway glide, lights rising
    stepHeroMotion(state, 1.6);
    expect(state.phase).toBe('glide');
    expect(state.lightFactor).toBeGreaterThan(0.2);
    expect(state.lightFactor).toBeLessThan(1);

    // Advance past 3.2 s + card stagger -> enters drift, cards visible
    stepHeroMotion(state, 2.4);
    expect(state.phase).toBe('drift');
    expect(state.lightFactor).toBe(1);
    expect(state.cardsVisible).toBe(true);

    // Drift progresses smoothly up to 3 deg over 24 s and stops immediately on pointer input
    stepHeroMotion(state, 6.0);
    expect(state.driftAngleRad).toBeGreaterThan(0);
    expect(state.driftAngleRad).toBeLessThanOrEqual((3 * Math.PI) / 180 + 1e-6);

    const frozenYaw = state.driftAngleRad;
    stopHeroDrift(state);
    expect(state.phase).toBe('stopped');
    stepHeroMotion(state, 10.0);
    expect(state.driftAngleRad).toBe(frozenYaw);

    // Reduced motion: immediate static frame with full lights and cards visible (DESIGN 6)
    const reduced = createHeroMotionState(true);
    expect(reduced.phase).toBe('stopped');
    expect(reduced.lightFactor).toBe(1);
    expect(reduced.cardsVisible).toBe(true);
  });
});
