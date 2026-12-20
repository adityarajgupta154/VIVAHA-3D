import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTables, parseHallConfig, type Plan } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { buildFurnishings } from '../src/engine/hall/buildFurnishings';
import { projectTopView } from '../src/engine/topProjection';
import { LegendCard } from '../src/ui/LegendCard';
import { TopOverlay } from '../src/ui/TopOverlay';
import { computeLegendStats, computeZoneRanges } from '../src/ui/legendData';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

function makePlanFixture(): Plan {
  const wcTables = ['T05', 'T06', 'T15', 'T16', 'T25', 'T26', 'T35', 'T36'];
  const assignments: Plan['assignments'] = [];
  const explanations: Plan['explanations'] = [];

  // Fill 376 seats cleanly, leaving 24 seats on T38..T40 empty (6 empty per table on last 4, or S08..S09)
  let guestIdx = 1;
  for (const tbl of tables) {
    for (let s = 0; s < 10; s++) {
      if (guestIdx > 376) break;
      const gId = `G${String(guestIdx++).padStart(4, '0')}`;
      assignments.push({ guestId: gId, tableId: tbl.id, seatIndex: s });
      const wcPos = wcTables.indexOf(tbl.id);
      if (wcPos >= 0 && s === (wcPos % 2 === 0 ? 2 : 7)) {
        explanations.push({ guestId: gId, tier: 'P0', reasons: [`accessible seat ${s + 1}`] });
      }
    }
  }

  return {
    planId: 'plan-demo',
    eventId: 'evt-demo',
    status: 'SUCCEEDED',
    mode: 'full',
    seed: 1,
    createdAt: '2026-12-17T08:00:00.000Z',
    assignments,
    violations: [],
    score: { total: 12000, breakdown: { warmth: 5000 } },
    scarcity: {
      warmSeats: 120,
      warmDemand: 180,
      byTier: {
        P0: { guests: 14, warm: 14 },
        P1: { guests: 22, warm: 22 },
        P2: { guests: 40, warm: 40 },
        P3: { guests: 104, warm: 44 },
      },
    },
    explanations,
    stats: { guests: 376, tables: 40, seatsPerTable: 10, assigned: 376, emptySeats: 24 },
  };
}

describe('LegendCard data generation & plan rendering (PRD 3.5, 3.7, 9.5, 9.6, DESIGN 8.4, T-17)', () => {
  it('generates zone ranges dynamically from hall.config.yaml (never from reference image)', () => {
    const zones = computeZoneRanges(tables);
    expect(zones.map((z) => ({ zone: z.zone, label: z.label, ranges: z.ranges }))).toEqual([
      { zone: 'family', label: 'Family', ranges: 'T01-T05, T11-T15' },
      { zone: 'friends', label: 'Friends', ranges: 'T06-T10, T16-T20' },
      { zone: 'relatives', label: 'Relatives', ranges: 'T21-T25, T31-T35' },
      { zone: 'vip', label: 'VIP / Guests', ranges: 'T26-T30, T36-T40' },
    ]);

    // Modifying config changes generated ranges without hardcoding
    const modifiedConfig = parseHallConfig(hallYaml.replace('rightBack: vip', 'rightBack: family'));
    const modifiedZones = computeZoneRanges(buildTables(modifiedConfig));
    const fam = modifiedZones.find((z) => z.zone === 'family')!;
    expect(fam.ranges).toContain('T26-T30');
    expect(modifiedZones.find((z) => z.zone === 'vip')!.ranges).toBe('None');
  });

  it('derives Total guests, Total tables, Seats per table strictly from plan stats', () => {
    const plan = makePlanFixture();
    expect(computeLegendStats(tables, hallConfig, plan)).toEqual({
      totalGuests: 376,
      totalTables: 40,
      seatsPerTable: 10,
    });

    const fullPlan: Plan = {
      ...plan,
      stats: { guests: 400, tables: 40, seatsPerTable: 10, assigned: 400, emptySeats: 0 },
    };
    expect(computeLegendStats(tables, hallConfig, fullPlan)).toEqual({
      totalGuests: 400,
      totalTables: 40,
      seatsPerTable: 10,
    });
    expect(computeLegendStats(tables, hallConfig, null, 250)).toEqual({
      totalGuests: 250,
      totalTables: 40,
      seatsPerTable: 10,
    });
  });

  it('applies zone disc colours, filled vs empty seat colours, and 8 wheelchair markers in 3D', () => {
    const furnishings = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    const plan = makePlanFixture();
    furnishings.applyPlan(plan);

    const discs = furnishings.group.getObjectByName('top-zone-discs') as THREE.InstancedMesh;
    expect(discs).toBeInstanceOf(THREE.InstancedMesh);
    expect(discs.count).toBe(40);

    const c = new THREE.Color();
    // T01 (index 0) -> family #2F5BD8
    discs.getColorAt(0, c);
    expect(c.getHexString().toUpperCase()).toBe('2F5BD8');
    // T06 (index 5) -> friends #4C8C2B
    discs.getColorAt(5, c);
    expect(c.getHexString().toUpperCase()).toBe('4C8C2B');
    // T21 (index 20) -> relatives #9B2FB3
    discs.getColorAt(20, c);
    expect(c.getHexString().toUpperCase()).toBe('9B2FB3');
    // T26 (index 25) -> vip #C8660F
    discs.getColorAt(25, c);
    expect(c.getHexString().toUpperCase()).toBe('C8660F');

    // Chairs & wheelchair markers: 392 chairs + 8 wheelchair markers
    const chairBow = furnishings.group.getObjectByName('chair-bow') as THREE.InstancedMesh;
    const wcMarkers = furnishings.group.getObjectByName('wheelchair-markers') as THREE.InstancedMesh;
    expect(chairBow.count).toBe(392);
    expect(wcMarkers.count).toBe(8);

    // Seat 0 (T01-S00) is filled (maroon #7B1426); last chair slot (T40-S09) is empty (ivory line #E6D5BC)
    chairBow.getColorAt(0, c);
    expect(c.getHexString().toUpperCase()).toBe('7B1426');
    chairBow.getColorAt(391, c);
    expect(c.getHexString().toUpperCase()).toBe('E6D5BC');

    furnishings.dispose();
  });

  it('projects 40 tables with 8 accessible flags and reveals 400 seat dots only at zoom >= 1.8', () => {
    const orthoCam = new THREE.OrthographicCamera(-24, 24, 17, -17, 0.1, 100);
    orthoCam.position.set(0, 40, 0);
    orthoCam.up.set(0, 0, -1);
    orthoCam.lookAt(0, 0, 0);
    orthoCam.updateMatrixWorld();

    const lowZoom = projectTopView(orthoCam, 1280, 720, 1.0, tables, hallConfig);
    expect(lowZoom.tables).toHaveLength(40);
    expect(lowZoom.tables.filter((t) => t.accessible)).toHaveLength(8);
    expect(lowZoom.seats).toHaveLength(0);

    const zoomedIn = projectTopView(orthoCam, 1280, 720, 1.8, tables, hallConfig);
    expect(zoomedIn.seats).toHaveLength(400);

    // Render TopOverlay and LegendCard markup cleanly
    const plan = makePlanFixture();
    const topHtml = renderToStaticMarkup(
      createElement(TopOverlay, {
        projection: zoomedIn,
        plan,
        guestsById: {},
        showZones: true,
        selectedTableId: 'T05',
        selectedSeatId: null,
      }),
    );
    expect(topHtml).toContain('Mandap (Stage)');
    expect(topHtml.match(/data-table-disc="/g)).toHaveLength(40);
    expect(topHtml.match(/data-wheelchair-icon="/g)).toHaveLength(8);
    expect(topHtml.match(/data-seat-dot="/g)).toHaveLength(400);

    const legendHtml = renderToStaticMarkup(
      createElement(LegendCard, { tables, config: hallConfig, plan }),
    );
    expect(legendHtml).toContain('T01-T05, T11-T15');
    expect(legendHtml).toContain('T26-T30, T36-T40');
    expect(legendHtml).toContain('Wheelchair access');
    expect(legendHtml).toContain('Total guests');
    expect(legendHtml).toContain('376');
    expect(legendHtml).toContain('Total tables');
    expect(legendHtml).toContain('40');
    expect(legendHtml).toContain('Seats per table');
    expect(legendHtml).toContain('10');
  });
});
