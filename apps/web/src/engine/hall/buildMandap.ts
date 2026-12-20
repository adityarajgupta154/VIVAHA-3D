import type { HallConfig } from '@vivaha/shared';
import * as THREE from 'three';
import type { QualitySettings } from '../quality';
import { createLanternFrameGeometry, createUrnGeometry } from './furnishingGeometries';
import {
  createChandelierParts,
  createFlowerStandGeometry,
  createLoveseat,
  createPalmParts,
  createPillarShaftGeometry,
  createWallSconceParts,
} from './mandapGeometries';

export interface BuiltMandapFixtures {
  group: THREE.Group;
  setQuality: (quality: QualitySettings) => void;
  update: (timeSec: number) => void;
  dispose: () => void;
}

const CANOPY_SPLITS = [
  { name: 'canopy-crimson', maxCount: 450, color: 0xa31c2e, scale: 0.095 },
  { name: 'canopy-blush', maxCount: 375, color: 0xe8a5a5, scale: 0.09 },
  { name: 'canopy-ivory', maxCount: 300, color: 0xf5ecdd, scale: 0.088 },
  { name: 'canopy-foliage', maxCount: 375, color: 0x3f6b3a, scale: 0.11 },
] as const;

const CHANDELIER_POSITIONS: ReadonlyArray<[number, number, number]> = [
  [0, 7, -12],
  [0, 7, -3],
  [0, 7, 5],
  [0, 7, 12],
  [-11, 7, -2],
  [11, 7, -2],
  [-11, 7, 6],
  [11, 7, 6],
];

export function buildMandapAndFixtures(
  config: HallConfig,
  initialQuality: QualitySettings,
): BuiltMandapFixtures {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const root = new THREE.Group();
  root.name = 'hall-mandap-fixtures';

  const stageY = config.stage.height;
  const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf5ecdd, roughness: 0.65, metalness: 0.05 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.32, metalness: 0.74 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.72, metalness: 0.02 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffcf88,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.25,
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd6a0,
    emissive: 0xffc878,
    emissiveIntensity: config.appearance?.sconceEmissive ?? 0.95,
    roughness: 0.25,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd194,
    emissive: 0xffb85c,
    emissiveIntensity: config.appearance?.lanternEmissive ?? 1.25,
    roughness: 0.22,
  });
  const baseFairyEmissive = config.appearance?.fairyEmissive ?? 1.35;
  const fairyMat = new THREE.MeshStandardMaterial({
    color: 0xffd6a0,
    emissive: 0xffc878,
    emissiveIntensity: baseFairyEmissive,
    roughness: 0.2,
  });
  const drapeMat = new THREE.MeshStandardMaterial({
    color: 0xf5ecdd,
    roughness: 0.85,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(ivoryMat, goldMat, foliageMat, crystalMat, sconceGlowMat, lanternGlowMat, fairyMat, drapeMat);

  const dummy = new THREE.Object3D();

  // 1. Mandap pillars (4) + base urns (4) + canopy roof beam
  const pillarCoords: ReadonlyArray<[number, number]> = [
    [-3.2, -10.6],
    [3.2, -10.6],
    [-3.2, -13.4],
    [3.2, -13.4],
  ];
  const pillarGeo = createPillarShaftGeometry(4.6);
  const urnGeo = createUrnGeometry();
  const canopyBeamGeo = new THREE.BoxGeometry(6.8, 0.24, 3.6);
  geometries.push(pillarGeo, urnGeo, canopyBeamGeo);

  const pillars = new THREE.InstancedMesh(pillarGeo, ivoryMat, 4);
  pillars.name = 'mandap-pillars';
  const pillarUrns = new THREE.InstancedMesh(urnGeo, goldMat, 4);
  pillarUrns.name = 'mandap-pillar-urns';

  pillarCoords.forEach(([x, z], idx) => {
    dummy.position.set(x, stageY, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pillars.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x + (x < 0 ? -0.42 : 0.42), stageY, z + 0.35);
    dummy.scale.setScalar(1.25);
    dummy.updateMatrix();
    pillarUrns.setMatrixAt(idx, dummy.matrix);
  });
  pillars.instanceMatrix.needsUpdate = true;
  pillarUrns.instanceMatrix.needsUpdate = true;

  const canopyRoof = new THREE.Mesh(canopyBeamGeo, goldMat);
  canopyRoof.position.set(0, 5.55, -12.0);
  root.add(pillars, pillarUrns, canopyRoof);

  // 2. Floral canopy (~1500 flowers on High, scaled by flowerDensity)
  const petalGeo = new THREE.DodecahedronGeometry(1, 0);
  geometries.push(petalGeo);
  const canopyMeshes: Array<{ mesh: THREE.InstancedMesh; maxCount: number }> = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let seedIdx = 0;

  for (const spec of CANOPY_SPLITS) {
    const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.68, metalness: 0.02 });
    materials.push(mat);
    const mesh = new THREE.InstancedMesh(petalGeo, mat, spec.maxCount);
    mesh.name = spec.name;

    for (let i = 0; i < spec.maxCount; i++) {
      const k = seedIdx++;
      const u = ((k * 0.6180339887) % 1) * 2 - 1;
      const v = (((k * 0.3819660113 + 0.17) % 1)) * 2 - 1;
      // Concentrate edge perimeter clusters along the 6.8 x 3.6 canopy fascia
      const onRim = k % 3 !== 0;
      const fx = onRim && k % 2 === 0 ? Math.sign(u) * 3.35 : u * 3.35;
      const fz = onRim && k % 2 === 1 ? -12.0 + Math.sign(v) * 1.75 : -12.0 + v * 1.75;
      const fy = 5.36 + (((k * 0.7548776) % 1) * 0.28);

      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(k * goldenAngle, k * 0.5, 0);
      dummy.scale.setScalar(spec.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    canopyMeshes.push({ mesh, maxCount: spec.maxCount });
    root.add(mesh);
  }

  // 3. 24 Hanging garlands (0.6 to 1.4 m)
  const garlandGeo = new THREE.ConeGeometry(0.08, 1.0, 8);
  garlandGeo.rotateX(Math.PI);
  geometries.push(garlandGeo);
  const garlandMat = new THREE.MeshStandardMaterial({ color: 0xe8a5a5, roughness: 0.72 });
  materials.push(garlandMat);
  const garlands = new THREE.InstancedMesh(garlandGeo, garlandMat, 24);
  garlands.name = 'mandap-garlands';
  for (let i = 0; i < 24; i++) {
    const side = i < 12 ? 0 : i < 18 ? 1 : 2;
    const gx = side === 0 ? -3.1 + (i / 11) * 6.2 : side === 1 ? -3.3 : 3.3;
    const gz = side === 0 ? -10.2 : -13.3 + ((i % 6) / 5) * 3.0;
    const len = 0.6 + ((i * 7) % 9) * 0.1;
    dummy.position.set(gx, 5.4 - len * 0.5, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    garlands.setMatrixAt(i, dummy.matrix);
  }
  garlands.instanceMatrix.needsUpdate = true;
  root.add(garlands);

  // 4. Four sheer drapes (1.2 x 4.5 m) tied at the 4 pillars
  const drapeGeo = new THREE.PlaneGeometry(1.2, 4.5, 4, 10);
  geometries.push(drapeGeo);
  const drapesGroup = new THREE.Group();
  drapesGroup.name = 'mandap-drapes';
  const drapeMeshes: THREE.Mesh[] = [];
  pillarCoords.forEach(([x, z], idx) => {
    const drape = new THREE.Mesh(drapeGeo, drapeMat);
    drape.position.set(x + (x < 0 ? 0.38 : -0.38), stageY + 2.25, z + 0.12);
    drape.rotation.y = x < 0 ? 0.35 : -0.35;
    drape.userData.baseRotZ = x < 0 ? 0.08 : -0.08;
    drape.userData.phase = idx * 1.4;
    drapesGroup.add(drape);
    drapeMeshes.push(drape);
  });
  root.add(drapesGroup);

  // 5. Fairy-light curtain (12 x 4.5 m at z = -14.7, 60 strands x 20 lights = 1200)
  const fairyGeo = new THREE.SphereGeometry(0.024, 6, 4);
  geometries.push(fairyGeo);
  const fairyLights = new THREE.InstancedMesh(fairyGeo, fairyMat, 1200);
  fairyLights.name = 'fairy-lights';
  let fIdx = 0;
  for (let s = 0; s < 60; s++) {
    const sx = -5.9 + (s / 59) * 11.8;
    for (let p = 0; p < 20; p++) {
      const fy = stageY + 0.25 + (p / 19) * 4.2;
      dummy.position.set(sx, fy, -14.7);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      fairyLights.setMatrixAt(fIdx++, dummy.matrix);
    }
  }
  fairyLights.instanceMatrix.needsUpdate = true;
  root.add(fairyLights);

  // 6. Loveseat at (0, 0.9, -12.5)
  const loveseat = createLoveseat(geometries, materials);
  loveseat.position.set(config.mandapFocal.x, stageY, config.mandapFocal.z);
  root.add(loveseat);

  // 7. Four flower stands at (+-6.5, -10.2) and (+-8.5, -10.2), 1.6 m tall
  const standGeo = createFlowerStandGeometry();
  const crownGeo = new THREE.SphereGeometry(0.28, 12, 8);
  geometries.push(standGeo, crownGeo);
  const standCoords: ReadonlyArray<[number, number]> = [
    [-6.5, -10.2],
    [6.5, -10.2],
    [-8.5, -10.2],
    [8.5, -10.2],
  ];
  const flowerStands = new THREE.InstancedMesh(standGeo, goldMat, 4);
  flowerStands.name = 'mandap-flower-stands';
  const standCrowns = new THREE.InstancedMesh(crownGeo, garlandMat, 4);
  standCrowns.name = 'mandap-flower-stand-crowns';
  standCoords.forEach(([x, z], idx) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    flowerStands.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(x, 1.5, z);
    dummy.updateMatrix();
    standCrowns.setMatrixAt(idx, dummy.matrix);
  });
  flowerStands.instanceMatrix.needsUpdate = true;
  standCrowns.instanceMatrix.needsUpdate = true;
  root.add(flowerStands, standCrowns);

  // 8. Palms (14 along side walls & corners, 2.2 m)
  const { potGeo, foliageGeo } = createPalmParts();
  geometries.push(potGeo, foliageGeo);
  const palmPots = new THREE.InstancedMesh(potGeo, goldMat, 14);
  palmPots.name = 'hall-palm-pots';
  const palms = new THREE.InstancedMesh(foliageGeo, foliageMat, 14);
  palms.name = 'hall-palms';
  const wallX = config.hall.width * 0.5 - 0.4;
  const halfD = config.hall.depth * 0.5 - 1.5;
  let palmIdx = 0;
  for (const sx of [-wallX, wallX]) {
    for (let r = 0; r < 7; r++) {
      const pz = -halfD + (r / 6) * (halfD * 2);
      dummy.position.set(sx, 0, pz);
      dummy.rotation.set(0, r * 0.9, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      palmPots.setMatrixAt(palmIdx, dummy.matrix);
      palms.setMatrixAt(palmIdx, dummy.matrix);
      palmIdx++;
    }
  }
  palmPots.instanceMatrix.needsUpdate = true;
  palms.instanceMatrix.needsUpdate = true;
  root.add(palmPots, palms);

  // 9. Carpet lanterns (24 along aisle every 2 m)
  const cFrameGeo = createLanternFrameGeometry();
  const cGlowGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.07, 8);
  geometries.push(cFrameGeo, cGlowGeo);
  const carpetFrames = new THREE.InstancedMesh(cFrameGeo, goldMat, 24);
  carpetFrames.name = 'carpet-lantern-frames';
  const carpetGlows = new THREE.InstancedMesh(cGlowGeo, lanternGlowMat, 24);
  carpetGlows.name = 'carpet-lantern-glows';
  const lanternX = config.carpet.width * 0.5 + 0.3;
  let clIdx = 0;
  for (let i = 0; i < 12; i++) {
    const lz = -8.5 + i * 2.0;
    for (const side of [-1, 1]) {
      dummy.position.set(side * lanternX, 0, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.55);
      dummy.updateMatrix();
      carpetFrames.setMatrixAt(clIdx, dummy.matrix);
      dummy.position.set(side * lanternX, 0.12, lz);
      dummy.scale.setScalar(1.65);
      dummy.updateMatrix();
      carpetGlows.setMatrixAt(clIdx, dummy.matrix);
      clIdx++;
    }
  }
  carpetFrames.instanceMatrix.needsUpdate = true;
  carpetGlows.instanceMatrix.needsUpdate = true;
  root.add(carpetFrames, carpetGlows);

  // 10. Chandeliers (8 at PRD 5.4 positions)
  const { frameGeo: chFrameGeo, crystalGeo, glowGeo: chGlowGeo } = createChandelierParts();
  geometries.push(chFrameGeo, crystalGeo, chGlowGeo);
  const chBodies = new THREE.InstancedMesh(chFrameGeo, goldMat, 8);
  chBodies.name = 'chandelier-bodies';
  const chCrystals = new THREE.InstancedMesh(crystalGeo, crystalMat, 8);
  chCrystals.name = 'chandelier-crystals';
  const chGlows = new THREE.InstancedMesh(chGlowGeo, lanternGlowMat, 8);
  chGlows.name = 'chandelier-glows';
  CHANDELIER_POSITIONS.forEach(([x, y, z], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    chBodies.setMatrixAt(idx, dummy.matrix);
    chCrystals.setMatrixAt(idx, dummy.matrix);
    chGlows.setMatrixAt(idx, dummy.matrix);
  });
  chBodies.instanceMatrix.needsUpdate = true;
  chCrystals.instanceMatrix.needsUpdate = true;
  chGlows.instanceMatrix.needsUpdate = true;
  root.add(chBodies, chCrystals, chGlows);

  // 11. Wall sconces (22: 9 per side wall + 4 stage wall, emissive only, no real lights)
  const { bracketGeo, shadeGeo } = createWallSconceParts();
  geometries.push(bracketGeo, shadeGeo);
  const sconces = new THREE.InstancedMesh(bracketGeo, goldMat, 22);
  sconces.name = 'wall-sconces';
  const sconceGlows = new THREE.InstancedMesh(shadeGeo, sconceGlowMat, 22);
  sconceGlows.name = 'wall-sconce-glows';

  let sIdx = 0;
  const sideX = config.hall.width * 0.5 - 0.02;
  for (let i = 0; i < 9; i++) {
    const sz = -12 + i * 3;
    for (const side of [-1, 1]) {
      dummy.position.set(side * sideX, 3.2, sz);
      dummy.rotation.set(0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      sconces.setMatrixAt(sIdx, dummy.matrix);
      sconceGlows.setMatrixAt(sIdx, dummy.matrix);
      sIdx++;
    }
  }
  const backZ = -config.hall.depth * 0.5 + 0.02;
  for (const sx of [-12, -5.5, 5.5, 12]) {
    dummy.position.set(sx, 3.6, backZ);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sconces.setMatrixAt(sIdx, dummy.matrix);
    sconceGlows.setMatrixAt(sIdx, dummy.matrix);
    sIdx++;
  }
  sconces.instanceMatrix.needsUpdate = true;
  sconceGlows.instanceMatrix.needsUpdate = true;
  root.add(sconces, sconceGlows);

  const applyQuality = (q: QualitySettings): void => {
    for (const c of canopyMeshes) {
      c.mesh.count = Math.max(40, Math.round(c.maxCount * q.flowerDensity));
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    fairyLights.count = Math.min(1200, Math.max(1, q.fairyLights));
    fairyLights.instanceMatrix.needsUpdate = true;
  };
  applyQuality(initialQuality);

  return {
    group: root,
    setQuality: applyQuality,
    update: (timeSec: number) => {
      for (const drape of drapeMeshes) {
        const base = drape.userData.baseRotZ as number;
        const phase = drape.userData.phase as number;
        drape.rotation.z = base + Math.sin(timeSec * 1.1 + phase) * 0.03;
      }
      fairyMat.emissiveIntensity = baseFairyEmissive + Math.sin(timeSec * 3.1) * 0.18;
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
