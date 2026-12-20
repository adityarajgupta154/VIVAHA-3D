import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildTables, eyePos, parseHallConfig, seatPos, yawTo, type Plan, type Violation } from '@vivaha/shared';
import { buildConflictRings } from '../src/engine/overlays/conflictRings';
import { buildMovedGlow, MOVED_GLOW_DURATION_SEC } from '../src/engine/overlays/movedGlow';
import { buildViewCone } from '../src/engine/overlays/viewCone';
import { useVivahaStore } from '../src/state/store';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

function makePlanWithViolationAndMove(): Plan {
  return {
    planId: 'p-test',
    eventId: 'e-test',
    status: 'FAILED',
    mode: 'incremental',
    seed: 1,
    createdAt: '2026-12-17T08:00:00.000Z',
    assignments: [
      { guestId: 'G0147', tableId: 'T05', seatIndex: 0 },
      { guestId: 'G0148', tableId: 'T05', seatIndex: 1 },
      { guestId: 'G0010', tableId: 'T12', seatIndex: 3 },
      { guestId: 'G0011', tableId: 'T18', seatIndex: 6 },
    ],
    violations: [
      {
        code: 'H3',
        guestIds: ['G0147', 'G0148'],
        tableId: 'T05',
        message: 'Ramesh Verma and Suresh Verma cannot sit at the same table',
      },
      {
        code: 'H4',
        guestIds: ['G0010'],
        message: 'Companion separated from table',
      },
    ],
    score: { total: 100, breakdown: {} },
    scarcity: {
      warmSeats: 100,
      warmDemand: 10,
      byTier: {
        P0: { guests: 0, warm: 0 },
        P1: { guests: 0, warm: 0 },
        P2: { guests: 0, warm: 0 },
        P3: { guests: 0, warm: 0 },
      },
    },
    explanations: [],
    movedGuests: [
      {
        guestId: 'G0010',
        from: { tableId: 'T04', index: 2 },
        to: { tableId: 'T12', index: 3 },
        tier: 'P4',
        reason: 'Freed warm seat',
      },
      {
        guestId: 'G0011',
        from: { tableId: 'T04', index: 5 },
        to: { tableId: 'T18', index: 6 },
        tier: 'P4',
        reason: 'Freed warm seat',
      },
    ],
    stats: { guests: 4, tables: 40, seatsPerTable: 10, assigned: 4, emptySeats: 396 },
  };
}

describe('conflictRings overlay (PRD 9.7, FR-12, DESIGN 3.5)', () => {
  it('highlights tables with planted violations in pulsing #D32F2F red and stops pulse under reduced motion', () => {
    const rings = buildConflictRings(hallConfig);
    const mesh = rings.group.getObjectByName('conflict-rings') as THREE.InstancedMesh;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    expect(mat.color.getHexString().toUpperCase()).toBe('D32F2F');
    expect(mesh.count).toBe(0);

    const plan = makePlanWithViolationAndMove();
    rings.setFromPlan(plan);
    expect(mesh.count).toBe(2); // T05 and T12
    expect(rings.group.visible).toBe(true);

    // Check first ring sits on T05
    const m0 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    mesh.getMatrixAt(0, m0);
    pos.setFromMatrixPosition(m0);
    const t05 = tables.find((t) => t.id === 'T05')!;
    expect(pos.x).toBeCloseTo(t05.x, 3);
    expect(pos.z).toBeCloseTo(t05.z, 3);

    // Normal mode pulses opacity over time
    rings.update(0.1);
    const opA = mat.opacity;
    rings.update(0.4);
    const opB = mat.opacity;
    expect(opA).not.toBeCloseTo(opB, 3);

    // Reduced motion stops pulsing
    rings.setReducedMotion(true);
    rings.update(0.1);
    const opFixedA = mat.opacity;
    mesh.getMatrixAt(0, m0);
    const m1 = new THREE.Matrix4();
    rings.update(0.5);
    mesh.getMatrixAt(0, m1);
    expect(mat.opacity).toBe(opFixedA);
    expect(m0.equals(m1)).toBe(true);

    rings.setEnabled(false);
    expect(rings.group.visible).toBe(false);
    rings.dispose();
  });
});

describe('movedGlow overlay (PRD 9.3, 9.6, 9.7, DESIGN 3.5)', () => {
  it('shows gold #E7B84A rings on moved seats for 8 s after repair, then expires', () => {
    expect(MOVED_GLOW_DURATION_SEC).toBe(8);
    const onExpire = vi.fn();
    const glow = buildMovedGlow(hallConfig, onExpire);
    const mesh = glow.group.getObjectByName('moved-seat-glows') as THREE.InstancedMesh;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    expect(mat.color.getHexString().toUpperCase()).toBe('E7B84A');

    const plan = makePlanWithViolationAndMove();
    glow.triggerFromPlan(plan);
    expect(mesh.count).toBe(2);
    expect(glow.group.visible).toBe(true);

    // Verify positions match T12-S03 and T18-S06
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    mesh.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    const t12s3 = seatPos(tables.find((t) => t.id === 'T12')!, 3, hallConfig);
    expect(p.x).toBeCloseTo(t12s3.x, 3);
    expect(p.z).toBeCloseTo(t12s3.z, 3);

    // Still glowing before 8 s
    glow.update(7.5);
    expect(mesh.count).toBe(2);
    expect(glow.group.visible).toBe(true);
    expect(onExpire).not.toHaveBeenCalled();

    // Clears after 8 s total
    glow.update(0.6);
    expect(mesh.count).toBe(0);
    expect(glow.group.visible).toBe(false);
    expect(onExpire).toHaveBeenCalledTimes(1);

    glow.dispose();
  });
});

describe('viewCone overlay in Top view & warning table focus (PRD 6.6, 9.7, FR-15)', () => {
  it('draws translucent #7B1426 cone from selected seat toward mandap only in Top view', () => {
    const cone = buildViewCone(hallConfig);
    const fill = cone.group.getObjectByName('top-view-cone') as THREE.Mesh;
    const fillMat = fill.material as THREE.MeshBasicMaterial;
    expect(fillMat.color.getHexString().toUpperCase()).toBe('7B1426');
    expect(fillMat.opacity).toBeCloseTo(0.2, 2);

    cone.setSeat('T05-S00', false);
    cone.setTopView(false);
    expect(cone.group.visible).toBe(false);

    cone.setTopView(true);
    expect(cone.group.visible).toBe(true);
    const t05 = tables.find((t) => t.id === 'T05')!;
    const eye = eyePos(t05, 0, hallConfig);
    expect(fill.position.x).toBeCloseTo(eye.x, 3);
    expect(fill.position.z).toBeCloseTo(eye.z, 3);
    // Rotation points toward mandap focal point
    const expectedYaw = yawTo(eye, hallConfig.mandapFocal);
    expect(fill.rotation.y).toBeCloseTo(-expectedYaw, 3);

    cone.setSeat(null, false);
    expect(cone.group.visible).toBe(false);
    cone.dispose();
  });

  it('focusTable() focuses warning target table in store cleanly', () => {
    useVivahaStore.getState().reset();
    const warning: Violation = {
      code: 'H3',
      guestIds: ['G0147'],
      tableId: 'T05',
      message: 'Uncles sharing table',
    };
    useVivahaStore.getState().focusTable(warning.tableId!);
    const st = useVivahaStore.getState();
    expect(st.view).toBe('table');
    expect(st.selectedTableId).toBe('T05');
    expect(st.selectedSeatId).toBeNull();
  });
});
