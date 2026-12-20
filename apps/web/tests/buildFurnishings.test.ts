import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTables, parseHallConfig, seatPos, type Plan } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { buildHallShell } from '../src/engine/hall/buildHall';
import { buildFurnishings } from '../src/engine/hall/buildFurnishings';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const expectedTables = buildTables(hallConfig);

function countRenderableDrawCalls(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count > 0 && obj.visible) count += 1;
    } else if (obj instanceof THREE.Mesh && obj.visible) {
      count += 1;
    }
  });
  return count;
}

describe('tables, chairs, centrepieces, lanterns, settings, placards (PRD 5.2-5.4, G3, T-12)', () => {
  it('renders 40 tables at config layout and 400 chairs initially until a plan marks wheelchair seats', () => {
    const furnishings = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    const root = furnishings.group;

    const tablesMesh = root.getObjectByName('hall-tables') as THREE.InstancedMesh;
    expect(tablesMesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(tablesMesh.count).toBe(40);

    // Check table bounding box height (0.08..0.76) and first/last positions (T01, T40)
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    tablesMesh.getMatrixAt(0, mat4);
    pos.setFromMatrixPosition(mat4);
    expect(pos.x).toBeCloseTo(expectedTables[0].x, 3);
    expect(pos.z).toBeCloseTo(expectedTables[0].z, 3);

    tablesMesh.getMatrixAt(39, mat4);
    pos.setFromMatrixPosition(mat4);
    expect(pos.x).toBeCloseTo(expectedTables[39].x, 3);
    expect(pos.z).toBeCloseTo(expectedTables[39].z, 3);

    const chairsBody = root.getObjectByName('chair-body') as THREE.InstancedMesh;
    const chairsBow = root.getObjectByName('chair-bow') as THREE.InstancedMesh;
    const wcMarkers = root.getObjectByName('wheelchair-markers') as THREE.InstancedMesh;
    expect(chairsBody.count).toBe(400);
    expect(chairsBow.count).toBe(400);
    expect(wcMarkers.count).toBe(0);

    // Verify Seat 0 faces stage (-Z) and Seat 5 faces entrance (+Z) on T01
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const fwd = new THREE.Vector3();

    chairsBody.getMatrixAt(0, mat4);
    mat4.decompose(pos, q, s);
    const s0Expected = seatPos(expectedTables[0], 0, hallConfig);
    expect(pos.x).toBeCloseTo(s0Expected.x, 3);
    expect(pos.z).toBeCloseTo(s0Expected.z, 3);
    fwd.set(0, 0, -1).applyQuaternion(q);
    expect(fwd.z).toBeLessThan(-0.99);

    chairsBody.getMatrixAt(5, mat4);
    mat4.decompose(pos, q, s);
    const s5Expected = seatPos(expectedTables[0], 5, hallConfig);
    expect(pos.x).toBeCloseTo(s5Expected.x, 3);
    expect(pos.z).toBeCloseTo(s5Expected.z, 3);
    fwd.set(0, 0, -1).applyQuaternion(q);
    expect(fwd.z).toBeGreaterThan(0.99);

    furnishings.dispose();
  });

  it('hides only occupied wheelchair seats (392 chairs + 8 markers) once a plan loads (Gap G3)', () => {
    const furnishings = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    const root = furnishings.group;

    // 8 accessible tables with one wheelchair guest seated on a wheelchair index each
    const wcTables = ['T05', 'T06', 'T15', 'T16', 'T25', 'T26', 'T35', 'T36'];
    const plan: Plan = {
      planId: 'p1',
      eventId: 'e1',
      status: 'SUCCEEDED',
      mode: 'full',
      seed: 1,
      createdAt: '2026-12-17T00:00:00.000Z',
      assignments: wcTables.map((tid, idx) => ({
        guestId: `GW${idx}`,
        tableId: tid,
        seatIndex: idx % 2 === 0 ? 2 : 7,
      })),
      violations: [],
      score: { total: 100, breakdown: {} },
      scarcity: {
        warmSeats: 100,
        warmDemand: 180,
        byTier: {
          P0: { guests: 14, warm: 14 },
          P1: { guests: 22, warm: 22 },
          P2: { guests: 40, warm: 40 },
          P3: { guests: 104, warm: 24 },
        },
      },
      explanations: wcTables.map((_, idx) => ({
        guestId: `GW${idx}`,
        tier: 'P0',
        reasons: [`accessible seat ${(idx % 2 === 0 ? 2 : 7) + 1}`],
      })),
      stats: { guests: 376, tables: 40, seatsPerTable: 10, assigned: 376, emptySeats: 24 },
    };

    furnishings.applyPlan(plan);
    expect((root.getObjectByName('chair-body') as THREE.InstancedMesh).count).toBe(392);
    expect((root.getObjectByName('chair-bow') as THREE.InstancedMesh).count).toBe(392);
    expect((root.getObjectByName('wheelchair-markers') as THREE.InstancedMesh).count).toBe(8);

    // Clearing the plan restores all 400 chairs and hides wheelchair markers
    furnishings.applyPlan(null);
    expect((root.getObjectByName('chair-body') as THREE.InstancedMesh).count).toBe(400);
    expect((root.getObjectByName('wheelchair-markers') as THREE.InstancedMesh).count).toBe(0);

    furnishings.dispose();
  });

  it('builds 40 urns, 80 lanterns, 400 place settings, 40 placards, contact blobs only, under 250 draw calls', () => {
    const shell = buildHallShell(hallConfig, { loadTextures: false });
    const furnishings = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });

    const root = furnishings.group;
    expect((root.getObjectByName('centrepiece-urns') as THREE.InstancedMesh).count).toBe(40);
    expect((root.getObjectByName('table-lantern-frames') as THREE.InstancedMesh).count).toBe(80);
    expect((root.getObjectByName('table-lantern-glows') as THREE.InstancedMesh).count).toBe(80);
    expect((root.getObjectByName('place-chargers') as THREE.InstancedMesh).count).toBe(400);
    expect((root.getObjectByName('place-plates') as THREE.InstancedMesh).count).toBe(400);
    expect((root.getObjectByName('place-napkins') as THREE.InstancedMesh).count).toBe(400);
    expect((root.getObjectByName('place-glasses') as THREE.InstancedMesh).count).toBe(400);
    expect((root.getObjectByName('table-placards') as THREE.InstancedMesh).count).toBe(40);
    expect((root.getObjectByName('table-shadows') as THREE.InstancedMesh).count).toBe(40);
    expect((root.getObjectByName('chair-shadows') as THREE.InstancedMesh).count).toBe(400);

    // No real-time shadows anywhere
    let shadowUsers = 0;
    const inspect = (obj: THREE.Object3D): void => {
      if (obj.castShadow || obj.receiveShadow) shadowUsers++;
    };
    shell.group.traverse(inspect);
    root.traverse(inspect);
    expect(shadowUsers).toBe(0);

    // Total draw calls across hall shell + all furnishings strictly under 250 (PRD 5.6)
    const totalDrawCalls = countRenderableDrawCalls(shell.group) + countRenderableDrawCalls(root);
    expect(totalDrawCalls).toBeLessThan(250);
    expect(totalDrawCalls).toBeLessThan(150);

    shell.dispose();
    furnishings.dispose();
  });

  it('scales flower counts cleanly across High / Medium / Low quality presets', () => {
    const furnishings = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    const countFlowers = (): number => {
      let total = 0;
      for (const name of ['bouquet-crimson', 'bouquet-blush', 'bouquet-ivory', 'bouquet-foliage']) {
        total += (furnishings.group.getObjectByName(name) as THREE.InstancedMesh).count;
      }
      return total;
    };

    const highCount = countFlowers();
    expect(highCount).toBe(40 * 60);

    furnishings.setQuality(QUALITY_PRESETS.medium);
    expect(countFlowers()).toBeLessThan(highCount);

    furnishings.setQuality(QUALITY_PRESETS.low);
    expect(countFlowers()).toBeLessThanOrEqual(40 * 20);

    furnishings.dispose();
  });
});
