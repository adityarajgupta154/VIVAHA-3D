import { buildTables, seatPos, type HallConfig, type Plan, type SeatRef, type TableDef } from '@vivaha/shared';
import * as THREE from 'three';

export const MOVED_GLOW_DURATION_SEC = 8;
const MOVED_GLOW_HEX = 0xe7b84a;

export interface MovedGlowController {
  group: THREE.Group;
  triggerFromPlan: (plan: Plan | null) => void;
  triggerSeats: (seats: SeatRef[]) => void;
  setEnabled: (enabled: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  update: (dtSec: number) => void;
  dispose: () => void;
}

export function buildMovedGlow(config: HallConfig, onExpire?: () => void): MovedGlowController {
  const tables = buildTables(config);
  const tableMap = new Map<string, TableDef>(tables.map((t) => [t.id, t]));
  const maxSeats = tables.length * config.tables.seatsPerTable;

  const group = new THREE.Group();
  group.name = 'moved-overlay';
  group.visible = false;

  const geo = new THREE.RingGeometry(0.32, 0.44, 28);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({
    color: MOVED_GLOW_HEX,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rings = new THREE.InstancedMesh(geo, mat, maxSeats);
  rings.name = 'moved-seat-glows';
  rings.count = 0;
  group.add(rings);

  let activeCount = 0;
  let remaining = 0;
  let enabled = true;
  let reducedMotion = false;

  const applySeats = (seats: SeatRef[]): void => {
    const dummy = new THREE.Object3D();
    let count = 0;
    for (const ref of seats) {
      const tbl = tableMap.get(ref.tableId);
      if (!tbl || count >= maxSeats) continue;
      const p = seatPos(tbl, ref.index, config);
      dummy.position.set(p.x, 0.022, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rings.setMatrixAt(count++, dummy.matrix);
    }
    activeCount = count;
    rings.count = count;
    rings.instanceMatrix.needsUpdate = true;
    remaining = count > 0 ? MOVED_GLOW_DURATION_SEC : 0;
    mat.opacity = 0.92;
    group.visible = enabled && count > 0;
  };

  return {
    group,
    triggerFromPlan: (plan) => {
      const moved = plan?.movedGuests ?? [];
      if (moved.length === 0) {
        applySeats([]);
        return;
      }
      applySeats(moved.map((m) => m.to));
    },
    triggerSeats: applySeats,
    setEnabled: (next) => {
      enabled = next;
      group.visible = enabled && activeCount > 0 && remaining > 0;
    },
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
    },
    update: (dtSec) => {
      if (activeCount === 0 || remaining <= 0) return;
      remaining -= Math.max(0, dtSec);
      if (remaining <= 0) {
        activeCount = 0;
        remaining = 0;
        rings.count = 0;
        group.visible = false;
        onExpire?.();
        return;
      }
      mat.opacity = !reducedMotion && remaining < 0.8 ? 0.92 * (remaining / 0.8) : 0.92;
      group.visible = enabled;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
