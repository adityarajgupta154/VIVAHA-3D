import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest, type Plan } from '@vivaha/shared';
import { solve } from '@vivaha/solver';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import demoEvent from '../../../data/demo-event.json';
import manualPlanRaw from '../../../data/manual-plan.json';
import { HomeFiveViews } from '../src/ui/HomeFiveViews';
import { HomeProblem } from '../src/ui/HomeProblem';
import {
  buildProblemPin,
  FIVE_VIEW_ENTRIES,
  pickActiveViewIndex,
  PROBLEM_COPY,
  resolveViewportMode,
} from '../src/ui/homeSectionsData';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);
const tables = buildTables(hallConfig);
const guests = (demoEvent as { guests: Guest[] }).guests;
const guestsById = Object.fromEntries(guests.map((g) => [g.id, g]));
const solved = solve({ guests, tables, hall: hallConfig, weights, seed: 1, eventId: 'demo' });
const manualPlan = manualPlanRaw as Plan;

describe('Task 31: Problem and Five Views home sections (DESIGN 10.4, 10.5, 11)', () => {
  it('derives problem pins and scarcity bars dynamically from manual-plan and solved demo plan', () => {
    const beforePin = buildProblemPin('G0201', manualPlan, guestsById, tables, hallConfig, 'before');
    const afterPin = buildProblemPin('G0201', solved.plan, guestsById, tables, hallConfig, 'after');

    expect(beforePin?.tableId).toBe('T31');
    expect(beforePin?.text).toContain('Dadi, 78: Table 31, 3.1 m from the door, warmth 0.00');
    expect(afterPin?.tableId).toBe('T05');
    expect(afterPin?.text).toContain('Dadi, 78: Table 05, warmth 0.71');

    const html = renderToStaticMarkup(
      createElement(HomeProblem, {
        hallConfig,
        tables,
        manualPlan,
        solvedPlan: solved.plan,
        guestsById,
      }),
    );

    expect(html).toContain(PROBLEM_COPY.headline);
    expect(html).toContain(PROBLEM_COPY.leftLabel);
    expect(html).toContain(PROBLEM_COPY.rightLabel);
    expect(html).toContain('role="slider"');
    expect(html).toContain(String(solved.plan.scarcity.warmSeats));
    expect(html).toContain(String(solved.plan.scarcity.warmDemand));
  });

  it('picks the active view entry at 40% viewport and omits numbers from Five Views entries', () => {
    expect(FIVE_VIEW_ENTRIES).toHaveLength(5);
    expect(pickActiveViewIndex([100, 260, 480, 720, 960], 900)).toBe(1); // 900 * 0.4 = 360 -> index 1 (260 <= 360)
    expect(pickActiveViewIndex([420, 620, 820, 1020, 1220], 900)).toBe(0);
    expect(resolveViewportMode(1440)).toBe('desktop');
    expect(resolveViewportMode(768)).toBe('tablet');
    expect(resolveViewportMode(390)).toBe('mobile');

    const html = renderToStaticMarkup(
      createElement(HomeFiveViews, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
      }),
    );
    for (const entry of FIVE_VIEW_ENTRIES) {
      expect(html).toContain(entry.heading);
      expect(html).toContain(entry.description);
    }
    expect(html).not.toContain('1. See the stage');
    expect(readFileSync('data/manual-plan.json', 'utf8').length).toBeGreaterThan(1000);
  });
});
