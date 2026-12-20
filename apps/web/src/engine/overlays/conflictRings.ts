import { buildTables, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import * as THREE from 'three';

const CONFLICT_HEX = 0xd32f2f;

export interface ConflictRingsController {
  group: THREE.Group;
  setFromPlan: (plan: Plan | null) => void;
  setEnabled: (enabled: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  update: (dtSec: number) => void;
  dispose: () => void;
}

function collectConflictTables(plan: Plan): Set<string> {
  const tableIds = new Set<string>();
  const guestToTable = new Map<string, string>();
  for (const a of plan.assignments) {
    guestToTable.set(a.guestId, a.tableId);
  }
  for (const v of plan.violations) {
    if (v.tableId) tableIds.add(v.tableId);
    for (const gid of v.guestIds) {
      const tid = guestToTable.get(gid);
      if (tid) tableIds.add(tid);
    }
  }
  return tableIds;
}

export function buildConflictRings(config: HallConfig): ConflictRingsController {
  const tables = buildTables(config);
  const tableMap = new Map<string, TableDef>(tables.map((t) => [t.id, t]));

  const group = new THREE.Group();
  group.name = 'conflict-overlay';
  group.visible = false;

  const innerR = config.tables.diameter * 0.5 + 0.16;
  const outerR = innerR + 0.14;
  const geo = new THREE.RingGeometry(innerR, outerR, 48);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({
    color: CONFLICT_HEX,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rings = new THREE.InstancedMesh(geo, mat, tables.length);
  rings.name = 'conflict-rings';
  rings.count = 0;
  group.add(rings);

  let conflictTables: TableDef[] = [];
  let enabled = true;
  let reducedMotion = false;
  let elapsed = 0;

  const syncMatrices = (scale: number): void => {
    const dummy = new THREE.Object3D();
    conflictTables.forEach((tbl, idx) => {
      dummy.position.set(tbl.x, 0.018, tbl.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(scale, 1, scale);
      dummy.updateMatrix();
      rings.setMatrixAt(idx, dummy.matrix);
    });
    rings.count = conflictTables.length;
    rings.instanceMatrix.needsUpdate = true;
    group.visible = enabled && conflictTables.length > 0;
  };

  return {
    group,
    setFromPlan: (plan) => {
      if (!plan || plan.violations.length === 0) {
        conflictTables = [];
        syncMatrices(1);
        return;
      }
      const ids = collectConflictTables(plan);
      conflictTables = [...ids].map((id) => tableMap.get(id)).filter((t): t is TableDef => Boolean(t));
      elapsed = 0;
      mat.opacity = 0.9;
      syncMatrices(1);
    },
    setEnabled: (next) => {
      enabled = next;
      group.visible = enabled && conflictTables.length > 0;
    },
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
      if (reduced && conflictTables.length > 0) {
        mat.opacity = 0.9;
        syncMatrices(1);
      }
    },
    update: (dtSec) => {
      if (!enabled || conflictTables.length === 0 || reducedMotion) return;
      elapsed += Math.max(0, dtSec);
      const wave = Math.sin(elapsed * 4.5);
      mat.opacity = 0.62 + 0.32 * wave;
      syncMatrices(1 + 0.03 * wave);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
