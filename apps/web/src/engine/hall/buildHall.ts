import type { DoorDef, HallConfig } from '@vivaha/shared';
import * as THREE from 'three';
import type { QualitySettings } from '../quality';
import { HALL_SHELL_PALETTE, createHallMaterials } from './materials';

export { HALL_SHELL_PALETTE };

export interface BuildHallOptions {
  loadTextures?: boolean;
  initialQuality?: QualitySettings;
}

export interface BuiltHallShell {
  group: THREE.Group;
  setQuality: (quality: QualitySettings) => void;
  dispose: () => void;
}

interface BoxInstance {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry?: number;
}

function createInstancedBoxes(
  name: string,
  items: BoxInstance[],
  unitBox: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(unitBox, material, Math.max(1, items.length));
  mesh.name = name;
  const dummy = new THREE.Object3D();
  items.forEach((item, idx) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(0, item.ry ?? 0, 0);
    dummy.scale.set(item.sx, item.sy, item.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function buildWallsAndMoulding(
  config: HallConfig,
  wallMat: THREE.Material,
  goldMat: THREE.Material,
  unitBox: THREE.BufferGeometry,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const { width: W, depth: D, height: H } = config.hall;
  const group = new THREE.Group();
  group.name = 'hall-walls';

  const nsWallGeo = new THREE.PlaneGeometry(W, H);
  const ewWallGeo = new THREE.PlaneGeometry(D, H);
  geometries.push(nsWallGeo, ewWallGeo);

  const wallSpecs: Array<{
    name: string;
    geo: THREE.PlaneGeometry;
    x: number;
    z: number;
    ry: number;
    span: number;
    alongZ: boolean;
  }> = [
    { name: 'wall-north', geo: nsWallGeo, x: 0, z: -D / 2, ry: 0, span: W, alongZ: false },
    { name: 'wall-south', geo: nsWallGeo, x: 0, z: D / 2, ry: Math.PI, span: W, alongZ: false },
    { name: 'wall-west', geo: ewWallGeo, x: -W / 2, z: 0, ry: Math.PI / 2, span: D, alongZ: true },
    { name: 'wall-east', geo: ewWallGeo, x: W / 2, z: 0, ry: -Math.PI / 2, span: D, alongZ: true },
  ];

  const moulding: BoxInstance[] = [];
  const trimThickness = 0.06;
  const chairY = Math.min(1.15, H * 0.16);
  const upperTopY = H - 0.55;
  const lowerBottomY = 0.28;

  for (const w of wallSpecs) {
    const mesh = new THREE.Mesh(w.geo, wallMat);
    mesh.name = w.name;
    mesh.position.set(w.x, H / 2, w.z);
    mesh.rotation.y = w.ry;
    group.add(mesh);

    const nx = Math.sin(w.ry);
    const nz = Math.cos(w.ry);
    const inset = trimThickness * 0.5;
    const baseCx = w.x + nx * inset;
    const baseCz = w.z + nz * inset;

    // Continuous baseboard, chair rail, and crown cornice moulding
    moulding.push(
      { x: baseCx, y: 0.09, z: baseCz, sx: w.span, sy: 0.18, sz: trimThickness, ry: w.ry },
      { x: baseCx, y: chairY, z: baseCz, sx: w.span, sy: 0.08, sz: trimThickness, ry: w.ry },
      { x: baseCx, y: H - 0.14, z: baseCz, sx: w.span, sy: 0.24, sz: trimThickness * 1.4, ry: w.ry },
    );

    // Wainscot and upper framed panels split cleanly into ~3.6m bays, skipping door openings
    const bays = Math.max(4, Math.round(w.span / 3.6));
    const baySpan = w.span / bays;
    const tx = Math.cos(w.ry);
    const tz = -Math.sin(w.ry);

    for (let b = 0; b < bays; b++) {
      const offset = -w.span / 2 + (b + 0.5) * baySpan;
      const px = baseCx + tx * offset;
      const pz = baseCz + tz * offset;

      const blockedByDoor = config.doors.some((d) => {
        const dist = w.alongZ
          ? Math.abs(d.x - w.x) < 1 && Math.abs(d.z - pz) < d.width * 0.65 + baySpan * 0.35
          : Math.abs(d.z - w.z) < 1 && Math.abs(d.x - px) < d.width * 0.65 + baySpan * 0.35;
        return dist;
      });
      if (blockedByDoor) continue;

      const panelW = baySpan - 0.5;
      const upperH = Math.max(0.8, upperTopY - (chairY + 0.3));
      const upperY = (chairY + 0.3 + upperTopY) * 0.5;
      const lowerH = Math.max(0.3, chairY - lowerBottomY - 0.14);
      const lowerY = (lowerBottomY + chairY - 0.14) * 0.5;

      // Upper & lower horizontal + vertical panel trim bars
      for (const frame of [
        { cy: upperY, h: upperH },
        { cy: lowerY, h: lowerH },
      ]) {
        moulding.push(
          { x: px, y: frame.cy + frame.h / 2, z: pz, sx: panelW, sy: 0.05, sz: trimThickness, ry: w.ry },
          { x: px, y: frame.cy - frame.h / 2, z: pz, sx: panelW, sy: 0.05, sz: trimThickness, ry: w.ry },
          {
            x: px - tx * (panelW / 2),
            y: frame.cy,
            z: pz - tz * (panelW / 2),
            sx: 0.05,
            sy: frame.h,
            sz: trimThickness,
            ry: w.ry,
          },
          {
            x: px + tx * (panelW / 2),
            y: frame.cy,
            z: pz + tz * (panelW / 2),
            sx: 0.05,
            sy: frame.h,
            sz: trimThickness,
            ry: w.ry,
          },
        );
      }
    }
  }

  group.add(createInstancedBoxes('wall-moulding', moulding, unitBox, goldMat));
  return group;
}

function buildCeiling(
  config: HallConfig,
  ceilingMat: THREE.Material,
  goldMat: THREE.Material,
  coveMat: THREE.Material,
  unitBox: THREE.BufferGeometry,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const { width: W, depth: D, height: H } = config.hall;
  const group = new THREE.Group();
  group.name = 'hall-ceiling';

  const ceilGeo = new THREE.PlaneGeometry(W, D);
  geometries.push(ceilGeo);
  const slab = new THREE.Mesh(ceilGeo, ceilingMat);
  slab.position.set(0, H, 0);
  slab.rotation.x = Math.PI / 2;
  group.add(slab);

  const cols = Math.max(3, Math.round(W / 7));
  const rows = Math.max(3, Math.round(D / 6));
  const cellW = W / cols;
  const cellD = D / rows;

  const beams: BoxInstance[] = [];
  const goldTrim: BoxInstance[] = [];
  const coves: BoxInstance[] = [];

  for (let i = 0; i <= cols; i++) {
    const x = -W / 2 + i * cellW;
    beams.push({ x, y: H - 0.18, z: 0, sx: 0.36, sy: 0.36, sz: D });
  }
  for (let j = 0; j <= rows; j++) {
    const z = -D / 2 + j * cellD;
    beams.push({ x: 0, y: H - 0.18, z, sx: W, sy: 0.36, sz: 0.36 });
  }

  // Warm recessed cove light strips and gold rim inside each coffer bay
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const cx = -W / 2 + (i + 0.5) * cellW;
      const cz = -D / 2 + (j + 0.5) * cellD;
      const innerW = cellW - 0.72;
      const innerD = cellD - 0.72;
      if (innerW <= 0.4 || innerD <= 0.4) continue;

      const coveY = H - 0.06;
      const trimY = H - 0.35;
      coves.push(
        { x: cx, y: coveY, z: cz - innerD / 2, sx: innerW, sy: 0.06, sz: 0.08 },
        { x: cx, y: coveY, z: cz + innerD / 2, sx: innerW, sy: 0.06, sz: 0.08 },
        { x: cx - innerW / 2, y: coveY, z: cz, sx: 0.08, sy: 0.06, sz: innerD },
        { x: cx + innerW / 2, y: coveY, z: cz, sx: 0.08, sy: 0.06, sz: innerD },
      );
      goldTrim.push(
        { x: cx, y: trimY, z: cz - innerD / 2, sx: innerW + 0.08, sy: 0.04, sz: 0.05 },
        { x: cx, y: trimY, z: cz + innerD / 2, sx: innerW + 0.08, sy: 0.04, sz: 0.05 },
      );
    }
  }

  group.add(createInstancedBoxes('ceiling-coffers', beams, unitBox, ceilingMat));
  group.add(createInstancedBoxes('ceiling-trim', goldTrim, unitBox, goldMat));
  group.add(createInstancedBoxes('ceiling-cove', coves, unitBox, coveMat));
  return group;
}

function buildStageAndSteps(
  config: HallConfig,
  wallMat: THREE.Material,
  goldMat: THREE.Material,
  carpetMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const { width, depth, height, frontZ, steps } = config.stage;
  const stageGroup = new THREE.Group();
  stageGroup.name = 'hall-stage';

  const deckGeo = new THREE.BoxGeometry(width, height, depth);
  const rimGeo = new THREE.BoxGeometry(width + 0.08, 0.07, depth + 0.08);
  geometries.push(deckGeo, rimGeo);

  const deck = new THREE.Mesh(deckGeo, wallMat);
  deck.name = 'hall-stage-deck';
  deck.position.set(0, height / 2, frontZ - depth / 2);
  stageGroup.add(deck);

  const topTrim = new THREE.Mesh(rimGeo, goldMat);
  topTrim.position.set(0, height - 0.035, frontZ - depth / 2);
  stageGroup.add(topTrim);

  const stepsGroup = new THREE.Group();
  stepsGroup.name = 'hall-stage-steps';
  const tread = 0.35; // PRD 5.1
  const stepWidth = config.carpet.width + 0.8;
  const count = Math.max(1, steps);

  for (let s = 0; s < count; s++) {
    const h = ((s + 1) / count) * height;
    const zDepth = (count - s) * tread;
    const zCenter = frontZ + zDepth / 2;

    const stepGeo = new THREE.BoxGeometry(stepWidth, h, zDepth);
    const runnerGeo = new THREE.PlaneGeometry(config.carpet.width, tread);
    geometries.push(stepGeo, runnerGeo);

    const stepMesh = new THREE.Mesh(stepGeo, wallMat);
    stepMesh.name = `stage-step-${s}`;
    stepMesh.position.set(0, h / 2, zCenter);
    stepsGroup.add(stepMesh);

    const stepCarpet = new THREE.Mesh(runnerGeo, carpetMat);
    stepCarpet.position.set(0, h + 0.004, frontZ + (count - s - 0.5) * tread);
    stepCarpet.rotation.x = -Math.PI / 2;
    stepsGroup.add(stepCarpet);
  }

  stageGroup.add(stepsGroup);
  return stageGroup;
}

function buildDoors(
  config: HallConfig,
  doorMat: THREE.Material,
  goldMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const { width: W, depth: D, height: H } = config.hall;
  const group = new THREE.Group();
  group.name = 'hall-doors';
  const doorHeight = Math.min(3.4, H * 0.45);

  const addDoor = (door: DoorDef): void => {
    const onNorthSouth = Math.abs(door.z) >= D * 0.45 && Math.abs(door.x) < W * 0.48;
    const ry = onNorthSouth ? (door.z >= 0 ? Math.PI : 0) : door.x <= 0 ? Math.PI / 2 : -Math.PI / 2;
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);

    const doorGroup = new THREE.Group();
    doorGroup.name = `door-${door.id}`;
    doorGroup.position.set(door.x + nx * 0.04, doorHeight / 2, door.z + nz * 0.04);
    doorGroup.rotation.y = ry;

    const leafGeo = new THREE.BoxGeometry(door.width, doorHeight, 0.06);
    const frameHGeo = new THREE.BoxGeometry(door.width + 0.24, 0.14, 0.1);
    const frameVGeo = new THREE.BoxGeometry(0.14, doorHeight, 0.1);
    const handleGeo = new THREE.BoxGeometry(0.05, 0.5, 0.04);
    geometries.push(leafGeo, frameHGeo, frameVGeo, handleGeo);

    doorGroup.add(new THREE.Mesh(leafGeo, doorMat));

    const lintel = new THREE.Mesh(frameHGeo, goldMat);
    lintel.position.set(0, doorHeight / 2 + 0.05, 0);
    doorGroup.add(lintel);

    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(frameVGeo, goldMat);
      jamb.position.set(side * (door.width / 2 + 0.07), 0, 0);
      doorGroup.add(jamb);

      const handle = new THREE.Mesh(handleGeo, goldMat);
      handle.position.set(side * 0.12, -0.2, 0.05);
      doorGroup.add(handle);
    }

    group.add(doorGroup);
  };

  for (const d of config.doors) addDoor(d);
  return group;
}

/** Build the complete hall shell strictly from HallConfig (PRD 5.1, 5.4, 10.2). */
export function buildHallShell(config: HallConfig, options: BuildHallOptions = {}): BuiltHallShell {
  const loadTextures = options.loadTextures ?? true;
  const carpetLen = config.carpet.toZ - config.carpet.fromZ;
  const carpetY = config.appearance?.carpetElevation ?? 0.012;
  const initialAniso = options.initialQuality?.textureSize === 2048 ? 8 : 4;
  const materials = createHallMaterials(carpetLen, loadTextures, config.appearance, initialAniso);
  const geometries: THREE.BufferGeometry[] = [];

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const floorGeo = new THREE.PlaneGeometry(config.hall.width, config.hall.depth);
  const carpetGeo = new THREE.PlaneGeometry(config.carpet.width, carpetLen);
  geometries.push(unitBox, floorGeo, carpetGeo);

  const root = new THREE.Group();
  root.name = 'hall-shell';

  const floor = new THREE.Mesh(floorGeo, materials.floor);
  floor.name = 'hall-floor';
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  const carpetCenterZ = (config.carpet.fromZ + config.carpet.toZ) * 0.5;
  const carpet = new THREE.Mesh(carpetGeo, materials.carpet);
  carpet.name = 'hall-carpet';
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, carpetY, carpetCenterZ);
  root.add(carpet);

  // Antique-gold edge trim strips along both sides of the crimson carpet (P2 C)
  const trimW = 0.045;
  const trimOffset = config.carpet.width * 0.5 + trimW * 0.5;
  root.add(
    createInstancedBoxes(
      'carpet-edge-trim',
      [
        { x: -trimOffset, y: carpetY + 0.002, z: carpetCenterZ, sx: trimW, sy: 0.015, sz: carpetLen },
        { x: trimOffset, y: carpetY + 0.002, z: carpetCenterZ, sx: trimW, sy: 0.015, sz: carpetLen },
      ],
      unitBox,
      materials.gold,
    ),
  );

  root.add(buildWallsAndMoulding(config, materials.wall, materials.gold, unitBox, geometries));
  root.add(buildCeiling(config, materials.ceiling, materials.gold, materials.cove, unitBox, geometries));
  root.add(buildStageAndSteps(config, materials.wall, materials.gold, materials.carpet, geometries));
  root.add(buildDoors(config, materials.door, materials.gold, geometries));

  return {
    group: root,
    setQuality: (q: QualitySettings) => {
      materials.setCarpetAnisotropy(q.textureSize === 2048 ? 8 : 4);
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      materials.dispose();
    },
  };
}
