import { buildTables, eyePos, yawTo, type HallConfig, type TableDef } from '@vivaha/shared';
import * as THREE from 'three';
import { horizontalFovRad, parseSeatId } from '../../camera/math';
import { VIEW_LIMITS } from '../../camera/presets';

const CONE_HEX = 0x7b1426;

export interface ViewConeController {
  group: THREE.Group;
  setSeat: (seatId: string | null, wheelchair?: boolean, aspect?: number) => void;
  setTopView: (isTop: boolean) => void;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

function buildConeGeometry(radius: number, hFovRad: number): { fill: THREE.CircleGeometry; edge: THREE.BufferGeometry } {
  const half = hFovRad * 0.5;
  const fill = new THREE.CircleGeometry(radius, 24, Math.PI * 0.5 - half, hFovRad);
  fill.rotateX(-Math.PI / 2);

  const edgePts: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const a = -half + (hFovRad * i) / steps;
    edgePts.push(new THREE.Vector3(Math.sin(a) * radius, 0, -Math.cos(a) * radius));
  }
  edgePts.push(new THREE.Vector3(0, 0, 0));
  const edge = new THREE.BufferGeometry().setFromPoints(edgePts);
  return { fill, edge };
}

export function buildViewCone(config: HallConfig): ViewConeController {
  const tables = buildTables(config);
  const tableMap = new Map<string, TableDef>(tables.map((t) => [t.id, t]));

  const group = new THREE.Group();
  group.name = 'view-cone-overlay';
  group.visible = false;

  const initialFov = horizontalFovRad(VIEW_LIMITS.seat.fov, 16 / 9);
  const coneRadius = 12;
  let { fill: fillGeo, edge: edgeGeo } = buildConeGeometry(coneRadius, initialFov);

  const fillMat = new THREE.MeshBasicMaterial({
    color: CONE_HEX,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: CONE_HEX });

  const fillMesh = new THREE.Mesh(fillGeo, fillMat);
  fillMesh.name = 'top-view-cone';
  const edgeLine = new THREE.Line(edgeGeo, edgeMat);
  edgeLine.name = 'top-view-cone-edge';
  group.add(fillMesh, edgeLine);

  let hasSeat = false;
  let isTopView = false;
  let enabled = true;
  let lastHFov = initialFov;

  const syncVisible = (): void => {
    group.visible = isTopView && enabled && hasSeat;
  };

  return {
    group,
    setSeat: (seatId, wheelchair = false, aspect = 16 / 9) => {
      const parsed = seatId ? parseSeatId(seatId) : null;
      const tbl = parsed ? tableMap.get(parsed.tableId) : undefined;
      if (!parsed || !tbl) {
        hasSeat = false;
        syncVisible();
        return;
      }

      const hFov = horizontalFovRad(VIEW_LIMITS.seat.fov, aspect);
      if (Math.abs(hFov - lastHFov) > 0.02) {
        lastHFov = hFov;
        fillGeo.dispose();
        edgeGeo.dispose();
        const rebuilt = buildConeGeometry(coneRadius, hFov);
        fillGeo = rebuilt.fill;
        edgeGeo = rebuilt.edge;
        fillMesh.geometry = fillGeo;
        edgeLine.geometry = edgeGeo;
      }

      const eye = eyePos(tbl, parsed.seatIndex, config, wheelchair);
      const yaw = yawTo(eye, config.mandapFocal);
      fillMesh.position.set(eye.x, 0.025, eye.z);
      fillMesh.rotation.set(0, -yaw, 0);
      edgeLine.position.set(eye.x, 0.026, eye.z);
      edgeLine.rotation.set(0, -yaw, 0);
      hasSeat = true;
      syncVisible();
    },
    setTopView: (nextTop) => {
      isTopView = nextTop;
      syncVisible();
    },
    setEnabled: (nextEnabled) => {
      enabled = nextEnabled;
      syncVisible();
    },
    dispose: () => {
      fillGeo.dispose();
      edgeGeo.dispose();
      fillMat.dispose();
      edgeMat.dispose();
    },
  };
}
