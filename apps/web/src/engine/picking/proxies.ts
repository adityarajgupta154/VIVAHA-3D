import { buildTables, seatPos, type HallConfig } from '@vivaha/shared';
import * as THREE from 'three';

export interface SeatProxyInfo {
  seatId: string;
  tableId: string;
  seatIndex: number;
}

export interface PickingProxies {
  group: THREE.Group;
  tableMeshes: THREE.Mesh[];
  chairMesh: THREE.InstancedMesh;
  pickTargets: THREE.Object3D[];
  seatByInstance: Map<number, SeatProxyInfo>;
  selectedTableRing: THREE.Mesh;
  hoveredTableRing: THREE.Mesh;
  setSelectedTable: (tableId: string | null) => void;
  setHoveredTable: (tableId: string | null) => void;
  dispose: () => void;
}

export function createPickingProxies(config: HallConfig): PickingProxies {
  const tables = buildTables(config);
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const seatsPerTable = config.tables.seatsPerTable;
  const totalSeats = tables.length * seatsPerTable;

  const group = new THREE.Group();
  group.name = 'picking-proxies';

  // Invisible material with visible=true so Three.js Raycaster evaluates hits with zero color output
  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  const tableRadius = config.tables.diameter * 0.52;
  const tableProxyGeo = new THREE.CylinderGeometry(tableRadius, tableRadius, 0.85, 16);
  const tableMeshes: THREE.Mesh[] = [];

  for (const t of tables) {
    const mesh = new THREE.Mesh(tableProxyGeo, proxyMat);
    mesh.name = `proxy-table-${t.id}`;
    mesh.position.set(t.x, 0.425, t.z);
    mesh.userData = { pickKind: 'table', tableId: t.id };
    tableMeshes.push(mesh);
    group.add(mesh);
  }

  const chairProxyGeo = new THREE.CylinderGeometry(0.3, 0.3, 1.0, 10);
  const chairMesh = new THREE.InstancedMesh(chairProxyGeo, proxyMat, totalSeats);
  chairMesh.name = 'proxy-chairs';
  const seatByInstance = new Map<number, SeatProxyInfo>();

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const t of tables) {
    for (let s = 0; s < seatsPerTable; s++) {
      const p = seatPos(t, s, config);
      dummy.position.set(p.x, 0.5, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      chairMesh.setMatrixAt(idx, dummy.matrix);
      seatByInstance.set(idx, {
        seatId: `${t.id}-S${String(s).padStart(2, '0')}`,
        tableId: t.id,
        seatIndex: s,
      });
      idx++;
    }
  }
  chairMesh.instanceMatrix.needsUpdate = true;
  chairMesh.computeBoundingBox();
  chairMesh.computeBoundingSphere();
  group.add(chairMesh);

  // Selected & hovered table thin gold floor rings (PRD 9.7)
  const ringInner = config.tables.diameter * 0.5 + 0.14;
  const ringOuter = ringInner + 0.08;
  const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 48);
  ringGeo.rotateX(-Math.PI / 2);

  const selectedRingMat = new THREE.MeshBasicMaterial({
    color: 0xc9a24b,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hoveredRingMat = new THREE.MeshBasicMaterial({
    color: 0xc9a24b,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const selectedTableRing = new THREE.Mesh(ringGeo, selectedRingMat);
  selectedTableRing.name = 'selected-table-ring';
  selectedTableRing.position.y = 0.016;
  selectedTableRing.visible = false;

  const hoveredTableRing = new THREE.Mesh(ringGeo, hoveredRingMat);
  hoveredTableRing.name = 'hovered-table-ring';
  hoveredTableRing.position.y = 0.013;
  hoveredTableRing.visible = false;
  group.add(selectedTableRing, hoveredTableRing);

  const positionRing = (ring: THREE.Mesh, tableId: string | null): void => {
    const t = tableId ? tableMap.get(tableId) : undefined;
    if (!t) {
      ring.visible = false;
      return;
    }
    ring.position.set(t.x, ring.position.y, t.z);
    ring.visible = true;
  };

  return {
    group,
    tableMeshes,
    chairMesh,
    pickTargets: [...tableMeshes, chairMesh],
    seatByInstance,
    selectedTableRing,
    hoveredTableRing,
    setSelectedTable: (id) => positionRing(selectedTableRing, id),
    setHoveredTable: (id) => positionRing(hoveredTableRing, id),
    dispose: () => {
      tableProxyGeo.dispose();
      chairProxyGeo.dispose();
      ringGeo.dispose();
      proxyMat.dispose();
      selectedRingMat.dispose();
      hoveredRingMat.dispose();
    },
  };
}
