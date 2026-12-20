import { buildTables, seatFacingYaw, seatPos, type HallConfig, type Plan } from '@vivaha/shared';
import * as THREE from 'three';
import type { QualitySettings } from '../quality';
import { buildCentrepiecesAndPlacards } from './centrepiecesAndPlacards';
import {
  createChairBodyGeometry,
  createChairBowGeometry,
  createPairedGlassesGeometry,
  createTableclothGeometry,
  createWheelchairMarkerGeometry,
} from './furnishingGeometries';
import { createContactShadowTexture } from './placardAtlas';

export interface BuildFurnishingsOptions {
  loadTextures?: boolean;
}

export interface BuiltFurnishings {
  group: THREE.Group;
  applyPlan: (plan: Plan | null, wheelchairGuestIds?: Set<string>) => void;
  setHiddenSeat: (seatId: string | null) => void;
  setZonesVisible: (visible: boolean) => void;
  setTopDiscsVisible: (visible: boolean) => void;
  setQuality: (quality: QualitySettings) => void;
  updateNearCamera: (cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

const ZONE_HEX: Record<'family' | 'friends' | 'relatives' | 'vip', number> = {
  family: 0x2f5bd8,
  friends: 0x4c8c2b,
  relatives: 0x9b2fb3,
  vip: 0xc8660f,
};
const BOW_FILLED = 0x7b1426;
const BOW_EMPTY = 0xe6d5bc;
const DISC_NEUTRAL = 0xe6d5bc;

interface SeatSlot {
  tableId: string;
  seatIndex: number;
  x: number;
  z: number;
  rotY: number;
  tableX: number;
  tableZ: number;
}

function getOccupiedWheelchairKeys(
  plan: Plan | null,
  wheelchairGuestIds?: Set<string>,
): Set<string> {
  const keys = new Set<string>();
  if (!plan) return keys;

  const wcGuests = wheelchairGuestIds ?? new Set<string>();
  if (!wheelchairGuestIds) {
    for (const exp of plan.explanations) {
      if (exp.reasons.some((r) => r.startsWith('accessible seat '))) {
        wcGuests.add(exp.guestId);
      }
    }
  }

  for (const a of plan.assignments) {
    if (wcGuests.has(a.guestId)) {
      keys.add(`${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`);
    }
  }
  return keys;
}

export function buildFurnishings(
  config: HallConfig,
  initialQuality: QualitySettings,
  options: BuildFurnishingsOptions = {},
): BuiltFurnishings {
  const loadTextures = options.loadTextures ?? true;
  const tables = buildTables(config);
  const tableCount = tables.length;
  const seatsPerTable = config.tables.seatsPerTable;
  const totalSeats = tableCount * seatsPerTable;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const root = new THREE.Group();
  root.name = 'hall-furnishings';

  // Materials (strictly PRD 3.1 + 5.4)
  const ivoryClothMat = new THREE.MeshStandardMaterial({ color: 0xf5ecdd, roughness: 0.82, metalness: 0.02 });
  const maroonMat = new THREE.MeshStandardMaterial({ color: 0x7b1426, roughness: 0.68, metalness: 0.05 });
  const bowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.05 });
  const discMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.34, metalness: 0.72 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf5ecdd, roughness: 0.22, metalness: 0.04 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffd194,
    emissive: 0xffc878,
    emissiveIntensity: config.appearance?.lanternEmissive ?? 1.25,
    roughness: 0.3,
  });
  const shadowTex = createContactShadowTexture(loadTextures);
  if (shadowTex) textures.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x3b2420,
    map: shadowTex,
    transparent: true,
    opacity: shadowTex ? 1 : 0.28,
    depthWrite: false,
  });
  materials.push(ivoryClothMat, maroonMat, bowMat, discMat, goldMat, plateMat, glassMat, glowMat, shadowMat);

  // 1. Tables, contact shadows, and Top-view zone discs
  const tableGeo = createTableclothGeometry(config.tables.diameter);
  const discGeo = new THREE.CircleGeometry(config.tables.diameter * 0.36, 28);
  discGeo.rotateX(-Math.PI / 2);
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(tableGeo, discGeo, shadowGeo);

  const tableMesh = new THREE.InstancedMesh(tableGeo, ivoryClothMat, tableCount);
  tableMesh.name = 'hall-tables';
  const topZoneDiscs = new THREE.InstancedMesh(discGeo, discMat, tableCount);
  topZoneDiscs.name = 'top-zone-discs';
  topZoneDiscs.visible = false;
  const tableShadows = new THREE.InstancedMesh(shadowGeo, shadowMat, tableCount);
  tableShadows.name = 'table-shadows';
  const stageShadow = new THREE.Mesh(shadowGeo, shadowMat);
  stageShadow.name = 'stage-shadow';
  stageShadow.position.set(0, 0.003, config.stage.frontZ - config.stage.depth * 0.5 + 0.15);
  stageShadow.scale.set(config.stage.width * 1.12, 1, config.stage.depth * 1.24);
  root.add(stageShadow);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  tables.forEach((t, idx) => {
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tableMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, 0.772, t.z);
    dummy.updateMatrix();
    topZoneDiscs.setMatrixAt(idx, dummy.matrix);
    topZoneDiscs.setColorAt(idx, tmpColor.setHex(DISC_NEUTRAL));

    const blobDia = config.tables.diameter * 1.24;
    dummy.position.set(t.x, 0.004, t.z);
    dummy.scale.set(blobDia, 1, blobDia);
    dummy.updateMatrix();
    tableShadows.setMatrixAt(idx, dummy.matrix);
  });
  tableMesh.instanceMatrix.needsUpdate = true;
  topZoneDiscs.instanceMatrix.needsUpdate = true;
  if (topZoneDiscs.instanceColor) topZoneDiscs.instanceColor.needsUpdate = true;
  tableShadows.instanceMatrix.needsUpdate = true;
  root.add(tableMesh, topZoneDiscs, tableShadows);

  // 2. Seat slots (400 chairs, bows, shadows, + wheelchair marker pool)
  const slots: SeatSlot[] = [];
  for (const t of tables) {
    for (let s = 0; s < seatsPerTable; s++) {
      const p = seatPos(t, s, config);
      slots.push({
        tableId: t.id,
        seatIndex: s,
        x: p.x,
        z: p.z,
        rotY: -seatFacingYaw(s, seatsPerTable),
        tableX: t.x,
        tableZ: t.z,
      });
    }
  }

  const chairBodyGeo = createChairBodyGeometry(config.appearance?.chair);
  const baseChair = config.appearance?.chair ?? { seatHeight: 0.46, seatWidth: 0.42, seatDepth: 0.42, backTop: 0.92, backWidth: 0.42, sashY: 0.55 };
  // Lower-only chair back for ±1 adjacent seats inside 0.8 m camera radius (P4 item 6)
  const chairLowerBodyGeo = createChairBodyGeometry({ ...baseChair, backTop: baseChair.seatHeight + 0.04 });
  const chairBowGeo = createChairBowGeometry(config.appearance?.chair);
  const wcGeo = createWheelchairMarkerGeometry();
  geometries.push(chairBodyGeo, chairLowerBodyGeo, chairBowGeo, wcGeo);

  const chairBody = new THREE.InstancedMesh(chairBodyGeo, ivoryClothMat, totalSeats);
  chairBody.name = 'chair-body';
  const chairBodyLower = new THREE.InstancedMesh(chairLowerBodyGeo, ivoryClothMat, 2);
  chairBodyLower.name = 'chair-body-lower';
  chairBodyLower.count = 0;
  const chairBow = new THREE.InstancedMesh(chairBowGeo, bowMat, totalSeats);
  chairBow.name = 'chair-bow';
  const chairShadows = new THREE.InstancedMesh(shadowGeo, shadowMat, totalSeats);
  chairShadows.name = 'chair-shadows';
  const maxWcMarkers = tables.reduce((s, t) => s + t.wheelchairSeats.length, 0) || 16;
  const wcMarkers = new THREE.InstancedMesh(wcGeo, maroonMat, maxWcMarkers);
  wcMarkers.name = 'wheelchair-markers';
  root.add(chairBody, chairBodyLower, chairBow, chairShadows, wcMarkers);

  let activePlan: Plan | null = null;
  let zonesVisible = true;
  let activeWcKeys = new Set<string>();
  let filledSeatKeys: Set<string> | null = null;
  let hiddenSeatId: string | null = null;
  let lastNearCam: THREE.Vector3 | null = null;
  let lastAdjMask = 0;
  const adjSeatKeys = new Set<string>();

  const computeAdjacentMask = (cam: THREE.Vector3 | null): number => {
    adjSeatKeys.clear();
    if (!hiddenSeatId || !cam) return 0;
    const m = /^(T\d{2})-S(\d{2})$/.exec(hiddenSeatId);
    if (!m) return 0;
    const tid = m[1];
    const idx = Number(m[2]);
    let mask = 0;
    for (let bit = 0; bit < 2; bit++) {
      const nIdx = (idx + (bit === 0 ? -1 : 1) + seatsPerTable) % seatsPerTable;
      const key = `${tid}-S${String(nIdx).padStart(2, '0')}`;
      const slot = slots.find((s) => s.tableId === tid && s.seatIndex === nIdx);
      if (slot && (slot.x - cam.x) ** 2 + (slot.z - cam.z) ** 2 <= 0.64) {
        adjSeatKeys.add(key);
        mask |= 1 << bit;
      }
    }
    return mask;
  };

  const syncZoneDiscs = (): void => {
    tables.forEach((t, idx) => {
      const hex = activePlan && zonesVisible ? ZONE_HEX[t.zone] : DISC_NEUTRAL;
      topZoneDiscs.setColorAt(idx, tmpColor.setHex(hex));
    });
    if (topZoneDiscs.instanceColor) topZoneDiscs.instanceColor.needsUpdate = true;
  };

  const syncSeatInstances = (): void => {
    lastAdjMask = computeAdjacentMask(lastNearCam);
    let chairCount = 0;
    let lowerCount = 0;
    let wcCount = 0;
    for (const slot of slots) {
      const key = `${slot.tableId}-S${String(slot.seatIndex).padStart(2, '0')}`;
      dummy.position.set(slot.x, 0, slot.z); dummy.rotation.set(0, slot.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      if (activeWcKeys.has(key) && wcCount < maxWcMarkers) { wcMarkers.setMatrixAt(wcCount++, dummy.matrix); continue; }
      if (hiddenSeatId === key) continue; // PRD 6.4 step 4: hide the guest's own chair
      if (adjSeatKeys.has(key) && lowerCount < 2) {
        chairBodyLower.setMatrixAt(lowerCount++, dummy.matrix);
      } else {
        chairBody.setMatrixAt(chairCount, dummy.matrix);
        chairBow.setMatrixAt(chairCount, dummy.matrix);
        const isFilled = !filledSeatKeys || filledSeatKeys.has(key);
        chairBow.setColorAt(chairCount, tmpColor.setHex(isFilled ? BOW_FILLED : BOW_EMPTY));
        chairCount++;
      }
      dummy.position.set(slot.x, 0.003, slot.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.68, 1, 0.68); dummy.updateMatrix();
      chairShadows.setMatrixAt(lowerCount + chairCount - 1, dummy.matrix);
    }
    chairBody.count = chairCount; chairBodyLower.count = lowerCount; chairBow.count = chairCount; chairShadows.count = chairCount + lowerCount; wcMarkers.count = wcCount;
    chairBody.instanceMatrix.needsUpdate = true; chairBodyLower.instanceMatrix.needsUpdate = true; chairBow.instanceMatrix.needsUpdate = true;
    if (chairBow.instanceColor) chairBow.instanceColor.needsUpdate = true;
    chairShadows.instanceMatrix.needsUpdate = true; wcMarkers.instanceMatrix.needsUpdate = true;
  };
  syncSeatInstances();

  // 3. Centrepieces, lanterns, and placards
  const decor = buildCentrepiecesAndPlacards(
    tables,
    goldMat,
    glowMat,
    initialQuality.textureSize,
    loadTextures,
    geometries,
    materials,
    textures,
  );
  root.add(decor.group);

  // 4. Place settings (400: gold charger 0.32m, ivory plate 0.26m, maroon napkin, 2 glasses)
  const chargerGeo = new THREE.CylinderGeometry(0.16, 0.15, 0.012, 20);
  const plateGeo = new THREE.CylinderGeometry(0.13, 0.11, 0.014, 20);
  const napkinGeo = new THREE.BoxGeometry(0.1, 0.026, 0.16);
  const glassesGeo = createPairedGlassesGeometry();
  geometries.push(chargerGeo, plateGeo, napkinGeo, glassesGeo);

  const chargers = new THREE.InstancedMesh(chargerGeo, goldMat, totalSeats);
  chargers.name = 'place-chargers';
  const plates = new THREE.InstancedMesh(plateGeo, plateMat, totalSeats);
  plates.name = 'place-plates';
  const napkins = new THREE.InstancedMesh(napkinGeo, maroonMat, totalSeats);
  napkins.name = 'place-napkins';
  const glasses = new THREE.InstancedMesh(glassesGeo, glassMat, totalSeats);
  glasses.name = 'place-glasses';
  root.add(chargers, plates, napkins, glasses);

  const settingRadius = config.tables.diameter * 0.5 - 0.24;
  const settingMatrices: THREE.Matrix4[] = [];
  for (const slot of slots) {
    const phi = -slot.rotY;
    dummy.position.set(slot.tableX + settingRadius * Math.sin(phi), 0.766, slot.tableZ + settingRadius * Math.cos(phi));
    dummy.rotation.set(0, slot.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    settingMatrices.push(dummy.matrix.clone());
  }

  // Hoisted scratch matrices so per-frame Low-preset culling allocates zero objects (P2 D.4)
  const mPlate = new THREE.Matrix4(); const mNapkin = new THREE.Matrix4(); const mGlass = new THREE.Matrix4();
  const liftPlate = new THREE.Matrix4().makeTranslation(0, 0.011, 0);
  const liftNapkin = new THREE.Matrix4().makeTranslation(0, 0.028, 0);
  const liftGlass = new THREE.Matrix4().makeTranslation(0, 0.004, 0);
  const syncPlaceSettings = (cameraPos: THREE.Vector3 | null, nearOnly: boolean): void => {
    let visible = 0;
    for (let i = 0; i < slots.length; i++) {
      if (nearOnly && cameraPos && (slots[i].x - cameraPos.x) ** 2 + (slots[i].z - cameraPos.z) ** 2 > 144) continue;
      const base = settingMatrices[i];
      chargers.setMatrixAt(visible, base);
      mPlate.multiplyMatrices(base, liftPlate); plates.setMatrixAt(visible, mPlate);
      mNapkin.multiplyMatrices(base, liftNapkin); napkins.setMatrixAt(visible, mNapkin);
      mGlass.multiplyMatrices(base, liftGlass); glasses.setMatrixAt(visible, mGlass);
      visible++;
    }
    chargers.count = visible; plates.count = visible; napkins.count = visible; glasses.count = visible;
    chargers.instanceMatrix.needsUpdate = true; plates.instanceMatrix.needsUpdate = true;
    napkins.instanceMatrix.needsUpdate = true; glasses.instanceMatrix.needsUpdate = true;
  };
  syncPlaceSettings(null, false);

  let activeQuality = initialQuality;
  const applyQuality = (q: QualitySettings): void => {
    activeQuality = q;
    decor.setFlowerDensity(q.flowerDensity);
    if (q.placeSettings === 'all') {
      syncPlaceSettings(null, false);
    }
  };
  applyQuality(initialQuality);

  return {
    group: root,
    applyPlan: (plan, wheelchairGuestIds) => {
      activePlan = plan;
      activeWcKeys = getOccupiedWheelchairKeys(plan, wheelchairGuestIds);
      filledSeatKeys = plan
        ? new Set(plan.assignments.map((a) => `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`))
        : null;
      syncSeatInstances();
      syncZoneDiscs();
    },
    setHiddenSeat: (seatId) => {
      hiddenSeatId = seatId;
      syncSeatInstances();
    },
    setZonesVisible: (visible) => {
      zonesVisible = visible;
      syncZoneDiscs();
    },
    setTopDiscsVisible: (visible) => {
      topZoneDiscs.visible = visible;
    },
    setQuality: applyQuality,
    updateNearCamera: (cameraPos) => {
      lastNearCam = cameraPos;
      if (hiddenSeatId) {
        const nextMask = computeAdjacentMask(cameraPos);
        if (nextMask !== lastAdjMask) syncSeatInstances();
      }
      if (activeQuality.placeSettings === 'near12m') {
        syncPlaceSettings(cameraPos, true);
      }
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
