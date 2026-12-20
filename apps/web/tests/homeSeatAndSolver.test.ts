import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import { solve } from '@vivaha/solver';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import demoEvent from '../../../data/demo-event.json';
import { HomeSeatView } from '../src/ui/HomeSeatView';
import { HomeSolver } from '../src/ui/HomeSolver';
import {
  buildPriorityWarmthBars,
  computeSeatComparisonThumb,
  scaleMarkerPercent,
  SEAT_VIEW_COPY,
  SOLVER_COPY,
  SOLVER_RULE_ROWS,
  VIEW_SCALE_BANDS,
} from '../src/ui/homeSeatSolverData';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);
const tables = buildTables(hallConfig);
const guests = (demoEvent as { guests: Guest[] }).guests;
const guestsById = Object.fromEntries(guests.map((g) => [g.id, g]));
const solved = solve({ guests, tables, hall: hallConfig, weights, seed: 1, eventId: 'demo' });
const table05 = tables.find((t) => t.id === 'T05')!;

describe('Task 32: Stand at any seat and The solver sections (DESIGN 10.6, 10.7, PRD 6.10)', () => {
  it('computes real view scores for Table 05 seat 1 and seat 6 matching PRD 6.10 vectors and scale bar marker', () => {
    const s0 = computeSeatComparisonThumb('T05-S00', table05, 0, solved.plan, guestsById, hallConfig);
    const s5 = computeSeatComparisonThumb('T05-S05', table05, 5, solved.plan, guestsById, hallConfig);

    expect(s0.score).toBe(90);
    expect(s0.bandLabel).toBe('Front');
    expect(s0.absTurnDeg).toBeCloseTo(21.8, 0);
    expect(scaleMarkerPercent(s0.absTurnDeg)).toBeLessThan(25); // falls inside 0..45 Front segment

    expect(s5.score).toBe(47);
    expect(s5.bandLabel).toBe('Back turned');
    expect(s5.absTurnDeg).toBeCloseTo(153.2, 0);
    expect(scaleMarkerPercent(s5.absTurnDeg)).toBeGreaterThan(77.7); // falls inside 140..180 Back turned segment

    const html = renderToStaticMarkup(
      createElement(HomeSeatView, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
      }),
    );

    expect(html).toContain(SEAT_VIEW_COPY.headline);
    expect(html).toContain(SEAT_VIEW_COPY.body);
    for (const b of VIEW_SCALE_BANDS) {
      expect(html).toContain(b.label);
    }
    expect(html).toContain('Table 05, seat 1');
    expect(html).toContain('Table 05, seat 6');
    expect(html).toContain('Front, 90');
    expect(html).toContain('Back turned, 47');
  });

  it('renders a two-column DataTable (Never broken vs Balanced), scarcity warmth bars, and determinism note', () => {
    const bars = buildPriorityWarmthBars(solved.plan);
    expect(bars.map((b) => b.tier)).toEqual(['P0', 'P1', 'P2', 'P3']);
    expect(bars[0]).toEqual({
      tier: 'P0',
      label: 'Needs warmth',
      guests: solved.plan.scarcity.byTier.P0.guests,
      warm: solved.plan.scarcity.byTier.P0.warm,
      other: solved.plan.scarcity.byTier.P0.guests - solved.plan.scarcity.byTier.P0.warm,
      warmPct: 100,
    });

    const html = renderToStaticMarkup(
      createElement(HomeSolver, { plan: solved.plan }),
    );
    expect(html).toContain(SOLVER_COPY.headline);
    expect(html).toContain('<table');
    expect(html).toContain('Never broken');
    expect(html).toContain('Balanced');
    for (const row of SOLVER_RULE_ROWS) {
      expect(html).toContain(row.neverBroken);
      expect(html).toContain(row.balanced);
    }
    for (const b of bars) {
      expect(html).toContain(b.label);
      expect(html).toContain(`${b.warm} / ${b.guests}`);
    }
    expect(html).toContain(SOLVER_COPY.note);
  });
});
