import { warmth, type DoorDef, type HallConfig } from '@vivaha/shared';
import * as THREE from 'three';

const HEAT_TEX_W = 64;
const HEAT_TEX_H = 40;
const DECAL_MAX_OPACITY = 0.35;
const FADE_SECONDS = 0.4;
const CHEVRONS_PER_DOOR = 4;

const COLD_RGB = { r: 59, g: 111, b: 182 }; // #3B6FB6 (--heat-cold)
const WARM_RGB = { r: 232, g: 120, b: 42 }; // #E8782A (--heat-warm)

export interface HeatMapTextureData {
  width: number;
  height: number;
  pixels: Uint8Array;
}

export interface WinterOverlayController {
  group: THREE.Group;
  setEnabled: (enabled: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  update: (dtSec: number) => void;
  dispose: () => void;
}

/** Sample @vivaha/shared warmth() onto a 64 x 40 grid matching hall dimensions (PRD 5.7). */
export function computeHeatMapTextureData(config: HallConfig): HeatMapTextureData {
  const pixels = new Uint8Array(HEAT_TEX_W * HEAT_TEX_H * 4);
  const halfW = config.hall.width * 0.5;
  const halfD = config.hall.depth * 0.5;

  for (let row = 0; row < HEAT_TEX_H; row++) {
    // Three.js PlaneGeometry rotated -PI/2 maps UV v=0 (row 0) to +Z (entrance) and v=1 to -Z (stage)
    const z = (0.5 - (row + 0.5) / HEAT_TEX_H) * config.hall.depth;
    for (let col = 0; col < HEAT_TEX_W; col++) {
      const x = ((col + 0.5) / HEAT_TEX_W) * config.hall.width - halfW;
      const w = warmth({ x, z: Math.max(-halfD, Math.min(halfD, z)) }, config);
      const offset = (row * HEAT_TEX_W + col) * 4;
      pixels[offset] = Math.round(COLD_RGB.r + (WARM_RGB.r - COLD_RGB.r) * w);
      pixels[offset + 1] = Math.round(COLD_RGB.g + (WARM_RGB.g - COLD_RGB.g) * w);
      pixels[offset + 2] = Math.round(COLD_RGB.b + (WARM_RGB.b - COLD_RGB.b) * w);
      pixels[offset + 3] = 255;
    }
  }

  return { width: HEAT_TEX_W, height: HEAT_TEX_H, pixels };
}

function createChevronGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.45);
  shape.lineTo(0.45, 0.2);
  shape.lineTo(0.24, 0.28);
  shape.lineTo(0, -0.08);
  shape.lineTo(-0.24, 0.28);
  shape.lineTo(-0.45, 0.2);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function doorInwardDir(door: DoorDef, config: HallConfig): { x: number; z: number } {
  const halfW = config.hall.width * 0.5;
  const halfD = config.hall.depth * 0.5;
  if (Math.abs(door.x) >= halfW - 0.5) {
    return { x: -Math.sign(door.x) || 1, z: 0 };
  }
  return { x: 0, z: -Math.sign(door.z || halfD) || -1 };
}

export function buildWinterOverlay(config: HallConfig): WinterOverlayController {
  const group = new THREE.Group();
  group.name = 'winter-overlay';
  group.visible = false;

  const { width, height, pixels } = computeHeatMapTextureData(config);
  const heatTex = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  heatTex.minFilter = THREE.LinearFilter;
  heatTex.magFilter = THREE.LinearFilter;
  heatTex.needsUpdate = true;

  const decalGeo = new THREE.PlaneGeometry(config.hall.width, config.hall.depth);
  decalGeo.rotateX(-Math.PI / 2);
  const decalMat = new THREE.MeshBasicMaterial({
    map: heatTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const decalMesh = new THREE.Mesh(decalGeo, decalMat);
  decalMesh.name = 'winter-heat-decal';
  decalMesh.position.set(0, 0.02, 0);
  group.add(decalMesh);

  // 12 patio heaters with orange glowing emitters (PRD 5.4, 5.7)
  const heaterCount = config.heaters.length;
  const bodyGeo = new THREE.CylinderGeometry(0.08, 0.22, 1.78, 12);
  bodyGeo.translate(0, 0.89, 0);
  const glowGeo = new THREE.CylinderGeometry(0.32, 0.16, 0.22, 16);
  glowGeo.translate(0, 1.88, 0);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b2420,
    roughness: 0.65,
    metalness: 0.25,
    transparent: true,
    opacity: 0,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xe8782a,
    emissive: 0xe8782a,
    emissiveIntensity: 0,
    roughness: 0.25,
    transparent: true,
    opacity: 0,
  });

  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, heaterCount);
  bodies.name = 'winter-heater-bodies';
  const glows = new THREE.InstancedMesh(glowGeo, glowMat, heaterCount);
  glows.name = 'winter-heater-glows';

  const dummy = new THREE.Object3D();
  config.heaters.forEach((h, idx) => {
    dummy.position.set(h.x, 0, h.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bodies.setMatrixAt(idx, dummy.matrix);
    glows.setMatrixAt(idx, dummy.matrix);
  });
  bodies.instanceMatrix.needsUpdate = true;
  glows.instanceMatrix.needsUpdate = true;
  group.add(bodies, glows);

  // Draught chevrons flowing from doors (PRD 5.7, 9.8)
  const chevronCount = config.doors.length * CHEVRONS_PER_DOOR;
  const chevronGeo = createChevronGeometry();
  const chevronMat = new THREE.MeshBasicMaterial({
    color: 0x3b6fb6,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const chevrons = new THREE.InstancedMesh(chevronGeo, chevronMat, chevronCount);
  chevrons.name = 'winter-draught-chevrons';
  group.add(chevrons);

  const syncChevrons = (animSec: number): void => {
    let idx = 0;
    for (const door of config.doors) {
      const dir = doorInwardDir(door, config);
      const rotY = Math.atan2(dir.x, dir.z);
      const travel = Math.min(door.radius * 0.7, 8.0);
      for (let slot = 0; slot < CHEVRONS_PER_DOOR; slot++) {
        const phase = (slot / CHEVRONS_PER_DOOR + animSec * 0.35) % 1;
        const dist = 0.6 + phase * travel;
        const scale = 0.75 + 0.35 * Math.sin(phase * Math.PI);
        dummy.position.set(door.x + dir.x * dist, 0.03, door.z + dir.z * dist);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(scale, 1, scale);
        dummy.updateMatrix();
        chevrons.setMatrixAt(idx++, dummy.matrix);
      }
    }
    chevrons.instanceMatrix.needsUpdate = true;
  };
  syncChevrons(0);

  let enabled = false;
  let reducedMotion = false;
  let fade = 0;
  let flowTime = 0;

  const applyFade = (value: number): void => {
    group.visible = value > 0;
    decalMat.opacity = DECAL_MAX_OPACITY * value;
    bodyMat.opacity = value;
    glowMat.opacity = value;
    glowMat.emissiveIntensity = 1.6 * value;
    chevronMat.opacity = 0.75 * value;
  };

  return {
    group,
    setEnabled: (next) => {
      enabled = next;
      if (reducedMotion) {
        fade = enabled ? 1 : 0;
        applyFade(fade);
      }
    },
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
      if (reduced) {
        fade = enabled ? 1 : 0;
        applyFade(fade);
      }
    },
    update: (dtSec) => {
      const dt = Math.max(0, dtSec);
      const target = enabled ? 1 : 0;
      if (reducedMotion) {
        if (fade !== target) {
          fade = target;
          applyFade(fade);
        }
        return;
      }
      if (fade !== target) {
        const step = dt / FADE_SECONDS;
        fade = target > fade ? Math.min(1, fade + step) : Math.max(0, fade - step);
        applyFade(fade);
      }
      if (fade > 0 && dt > 0) {
        flowTime += dt;
        syncChevrons(flowTime);
      }
    },
    dispose: () => {
      heatTex.dispose();
      decalGeo.dispose();
      bodyGeo.dispose();
      glowGeo.dispose();
      chevronGeo.dispose();
      decalMat.dispose();
      bodyMat.dispose();
      glowMat.dispose();
      chevronMat.dispose();
    },
  };
}
