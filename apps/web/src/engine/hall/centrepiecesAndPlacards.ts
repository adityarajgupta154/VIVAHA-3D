import type { TableDef } from '@vivaha/shared';
import * as THREE from 'three';
import { createLanternFrameGeometry, createUrnGeometry } from './furnishingGeometries';
import { PLACARD_COLS, PLACARD_ROWS, createPlacardMaterial } from './placardAtlas';

const FLOWERS_PER_TABLE = 60;
const BOUQUET_SPLITS = [
  { name: 'bouquet-crimson', countPerTable: 18, color: 0xa31c2e, radius: 0.042 },
  { name: 'bouquet-blush', countPerTable: 14, color: 0xe8a5a5, radius: 0.04 },
  { name: 'bouquet-ivory', countPerTable: 12, color: 0xf5ecdd, radius: 0.038 },
  { name: 'bouquet-foliage', countPerTable: 16, color: 0x3f6b3a, radius: 0.05 },
] as const;

export interface CentrepieceResult {
  group: THREE.Group;
  setFlowerDensity: (density: number) => void;
}

export function buildCentrepiecesAndPlacards(
  tables: TableDef[],
  goldMat: THREE.Material,
  glowMat: THREE.Material,
  textureSize: number,
  loadTextures: boolean,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[],
): CentrepieceResult {
  const tableCount = tables.length;
  const group = new THREE.Group();
  group.name = 'hall-table-decor';
  const dummy = new THREE.Object3D();

  // 1. Gold urns (40)
  const urnGeo = createUrnGeometry();
  const petalGeo = new THREE.DodecahedronGeometry(1, 0);
  geometries.push(urnGeo, petalGeo);

  const urns = new THREE.InstancedMesh(urnGeo, goldMat, tableCount);
  urns.name = 'centrepiece-urns';
  tables.forEach((t, idx) => {
    dummy.position.set(t.x, 0.76, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    urns.setMatrixAt(idx, dummy.matrix);
  });
  urns.instanceMatrix.needsUpdate = true;
  group.add(urns);

  // 2. Bouquet flowers (up to 60 per table)
  const bouquetMeshes: Array<{ mesh: THREE.InstancedMesh; maxCount: number }> = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let offsetBase = 0;

  for (const spec of BOUQUET_SPLITS) {
    const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.7, metalness: 0.02 });
    materials.push(mat);
    const maxCount = tableCount * spec.countPerTable;
    const mesh = new THREE.InstancedMesh(petalGeo, mat, maxCount);
    mesh.name = spec.name;

    let idx = 0;
    for (let tIdx = 0; tIdx < tableCount; tIdx++) {
      const t = tables[tIdx];
      for (let f = 0; f < spec.countPerTable; f++) {
        const globalF = offsetBase + f;
        const frac = (globalF + 0.5) / FLOWERS_PER_TABLE;
        const elev = Math.acos(1 - frac * 0.78);
        const theta = (tIdx * 17 + globalF) * goldenAngle;
        const domeR = 0.24;
        dummy.position.set(
          t.x + domeR * Math.sin(elev) * Math.cos(theta),
          1.13 + domeR * Math.cos(elev) * 0.78,
          t.z + domeR * Math.sin(elev) * Math.sin(theta),
        );
        dummy.rotation.set(theta, elev, 0);
        dummy.scale.setScalar(spec.radius);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    offsetBase += spec.countPerTable;
    mesh.instanceMatrix.needsUpdate = true;
    bouquetMeshes.push({ mesh, maxCount });
    group.add(mesh);
  }

  // 3. Table lanterns (80: 2 per table)
  const lFrameGeo = createLanternFrameGeometry();
  const lGlowGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.055, 10);
  geometries.push(lFrameGeo, lGlowGeo);
  const lanternFrames = new THREE.InstancedMesh(lFrameGeo, goldMat, tableCount * 2);
  lanternFrames.name = 'table-lantern-frames';
  const lanternGlows = new THREE.InstancedMesh(lGlowGeo, glowMat, tableCount * 2);
  lanternGlows.name = 'table-lantern-glows';

  let lIdx = 0;
  for (const t of tables) {
    for (const side of [-1, 1]) {
      const lx = t.x + side * 0.3;
      const lz = t.z - 0.14;
      dummy.position.set(lx, 0.76, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lanternFrames.setMatrixAt(lIdx, dummy.matrix);
      dummy.position.set(lx, 0.76 + 0.055, lz);
      dummy.updateMatrix();
      lanternGlows.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  lanternFrames.instanceMatrix.needsUpdate = true;
  lanternGlows.instanceMatrix.needsUpdate = true;
  group.add(lanternFrames, lanternGlows);

  // 4. Table placards (40, 0.16 x 0.2 m with Young Serif atlas)
  const placardFaceGeo = new THREE.PlaneGeometry(0.16, 0.2);
  const atlasOffsets = new Float32Array(tableCount * 2);
  for (let i = 0; i < tableCount; i++) {
    const col = i % PLACARD_COLS;
    const row = Math.floor(i / PLACARD_COLS);
    atlasOffsets[i * 2] = col / PLACARD_COLS;
    atlasOffsets[i * 2 + 1] = 1 - (row + 1) / PLACARD_ROWS;
  }
  placardFaceGeo.setAttribute('aAtlasOffset', new THREE.InstancedBufferAttribute(atlasOffsets, 2));

  const standGeo = new THREE.BoxGeometry(0.11, 0.02, 0.12);
  geometries.push(placardFaceGeo, standGeo);

  const { material: placardMat, texture: placardTex } = createPlacardMaterial(textureSize, loadTextures);
  materials.push(placardMat);
  if (placardTex) textures.push(placardTex);

  const placards = new THREE.InstancedMesh(placardFaceGeo, placardMat, tableCount);
  placards.name = 'table-placards';
  const stands = new THREE.InstancedMesh(standGeo, goldMat, tableCount);
  stands.name = 'placard-stands';

  tables.forEach((t, idx) => {
    const pz = t.z + 0.38;
    dummy.position.set(t.x, 0.77, pz - 0.02);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stands.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, 0.88, pz);
    dummy.rotation.set(-0.18, 0, 0);
    dummy.updateMatrix();
    placards.setMatrixAt(idx, dummy.matrix);
  });
  stands.instanceMatrix.needsUpdate = true;
  placards.instanceMatrix.needsUpdate = true;
  group.add(stands, placards);

  return {
    group,
    setFlowerDensity: (density: number) => {
      for (const entry of bouquetMeshes) {
        entry.mesh.count = Math.max(tableCount, Math.round(entry.maxCount * density));
        entry.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
