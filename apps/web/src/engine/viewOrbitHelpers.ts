import type { HallConfig, TableDef } from '@vivaha/shared';
import type * as THREE from 'three';
import { clamp, pitchTo, rad, yawTo } from '../camera/math';
import { VIEW_LIMITS } from '../camera/presets';
import type { EngineView } from './types';

export interface InteractiveCameraBases {
  topZoom: number;
  topPan: { x: number; z: number };
  sideOrbit: { azimuth: number; polar: number; dist: number };
  tableOrbit: { azimuth: number; polar: number; dist: number };
  mandapControl: { z: number; yaw: number; pitch: number };
}

export function createInteractiveBases(): InteractiveCameraBases {
  const dx = -20 - 4;
  const dy = 4.5 - 1.2;
  const dz = 10 - (-2);
  const d = Math.hypot(dx, dy, dz);
  return {
    topZoom: 1,
    topPan: { x: 0, z: 0 },
    sideOrbit: { azimuth: Math.atan2(dx, dz), polar: Math.acos(dy / d), dist: d },
    tableOrbit: { azimuth: 0, polar: rad(VIEW_LIMITS.table.startPolarDeg), dist: VIEW_LIMITS.table.startDist },
    mandapControl: {
      z: -0.5,
      yaw: yawTo({ x: 0, y: 1.7, z: -0.5 }, { x: 0, y: 2.6, z: -13 }),
      pitch: pitchTo({ x: 0, y: 1.7, z: -0.5 }, { x: 0, y: 2.6, z: -13 }),
    },
  };
}

export function resetInteractiveBase(bases: InteractiveCameraBases, view: EngineView): void {
  const fresh = createInteractiveBases();
  if (view === 'top') {
    bases.topZoom = fresh.topZoom;
    bases.topPan = fresh.topPan;
  } else if (view === 'side') {
    bases.sideOrbit = fresh.sideOrbit;
  } else if (view === 'table') {
    bases.tableOrbit = fresh.tableOrbit;
  } else if (view === 'mandap') {
    bases.mandapControl = fresh.mandapControl;
  }
}

export function applyOrbitPose(
  perspCam: THREE.PerspectiveCamera,
  config: HallConfig,
  tx: number,
  ty: number,
  tz: number,
  orbit: { azimuth: number; polar: number; dist: number },
): void {
  const sinP = Math.sin(orbit.polar);
  const px = clamp(tx + orbit.dist * sinP * Math.sin(orbit.azimuth), -config.hall.width * 0.5 + 0.5, config.hall.width * 0.5 - 0.5);
  const py = Math.max(0.6, ty + orbit.dist * Math.cos(orbit.polar));
  const pz = clamp(tz + orbit.dist * sinP * Math.cos(orbit.azimuth), -config.hall.depth * 0.5 + 0.5, config.hall.depth * 0.5 - 0.5);
  perspCam.position.set(px, py, pz);
  perspCam.up.set(0, 1, 0);
  perspCam.lookAt(tx, ty, tz);
}

export function applyMandapCamPose(
  perspCam: THREE.PerspectiveCamera,
  mandapControl: { z: number; yaw: number; pitch: number },
): void {
  if (Math.abs(perspCam.fov - VIEW_LIMITS.mandap.fov) > 1e-5) {
    perspCam.fov = VIEW_LIMITS.mandap.fov;
    perspCam.updateProjectionMatrix();
  }
  perspCam.position.set(0, 1.7, mandapControl.z);
  perspCam.up.set(0, 1, 0);
  perspCam.rotation.set(mandapControl.pitch, -mandapControl.yaw, 0, 'YXZ');
}

export function applyNonSeatDrag(
  state: 'TOP' | 'SIDE' | 'TABLE' | 'MANDAP',
  dx: number,
  dy: number,
  bases: InteractiveCameraBases,
  perspCam: THREE.PerspectiveCamera,
  config: HallConfig,
  canvasHeight: number,
  tables: TableDef[],
  selectedTableId: string | null,
): void {
  if (state === 'TOP') {
    const worldHalfH = (config.hall.depth * 0.56) / bases.topZoom;
    const unitsPerPx = (worldHalfH * 2) / Math.max(1, canvasHeight);
    bases.topPan.x = clamp(bases.topPan.x - dx * unitsPerPx, -config.hall.width * 0.45, config.hall.width * 0.45);
    bases.topPan.z = clamp(bases.topPan.z - dy * unitsPerPx, -config.hall.depth * 0.45, config.hall.depth * 0.45);
  } else if (state === 'SIDE') {
    bases.sideOrbit.azimuth -= dx * 0.005;
    bases.sideOrbit.polar = clamp(bases.sideOrbit.polar - dy * 0.005, rad(VIEW_LIMITS.side.minPolarDeg), rad(VIEW_LIMITS.side.maxPolarDeg));
    applyOrbitPose(perspCam, config, 4, 1.2, -2, bases.sideOrbit);
  } else if (state === 'TABLE') {
    const tbl = tables.find((t) => t.id === selectedTableId) ?? tables[0];
    bases.tableOrbit.azimuth -= dx * 0.007;
    bases.tableOrbit.polar = clamp(bases.tableOrbit.polar - dy * 0.007, rad(VIEW_LIMITS.table.minPolarDeg), rad(VIEW_LIMITS.table.maxPolarDeg));
    applyOrbitPose(perspCam, config, tbl.x, 0.9, tbl.z, bases.tableOrbit);
  } else {
    bases.mandapControl.yaw = clamp(bases.mandapControl.yaw - dx * 0.003, -rad(VIEW_LIMITS.mandap.maxYawDeg), rad(VIEW_LIMITS.mandap.maxYawDeg));
    bases.mandapControl.pitch = clamp(bases.mandapControl.pitch + dy * 0.003, rad(VIEW_LIMITS.mandap.minPitchDeg), rad(VIEW_LIMITS.mandap.maxPitchDeg));
    applyMandapCamPose(perspCam, bases.mandapControl);
  }
}

export function applyNonSeatWheel(
  state: 'TOP' | 'SIDE' | 'TABLE' | 'MANDAP',
  delta: number,
  bases: InteractiveCameraBases,
  perspCam: THREE.PerspectiveCamera,
  orthoCam: THREE.OrthographicCamera,
  config: HallConfig,
  aspect: number,
  tables: TableDef[],
  selectedTableId: string | null,
): void {
  if (state === 'TOP') {
    bases.topZoom = clamp(bases.topZoom * (delta > 0 ? 0.9 : 1.1), VIEW_LIMITS.top.minZoom, VIEW_LIMITS.top.maxZoom);
    updateTopOrthoFrustum(orthoCam, config, bases.topZoom, aspect);
  } else if (state === 'SIDE') {
    bases.sideOrbit.dist = clamp(bases.sideOrbit.dist + delta * 1.4, VIEW_LIMITS.side.minDist, VIEW_LIMITS.side.maxDist);
    applyOrbitPose(perspCam, config, 4, 1.2, -2, bases.sideOrbit);
  } else if (state === 'TABLE') {
    const tbl = tables.find((t) => t.id === selectedTableId) ?? tables[0];
    bases.tableOrbit.dist = clamp(bases.tableOrbit.dist + delta * 0.25, VIEW_LIMITS.table.minDist, VIEW_LIMITS.table.maxDist);
    applyOrbitPose(perspCam, config, tbl.x, 0.9, tbl.z, bases.tableOrbit);
  } else {
    bases.mandapControl.z = clamp(bases.mandapControl.z + delta * 0.8, VIEW_LIMITS.mandap.minZ, VIEW_LIMITS.mandap.maxZ);
    applyMandapCamPose(perspCam, bases.mandapControl);
  }
}

export function updateTopOrthoFrustum(
  orthoCam: THREE.OrthographicCamera,
  config: HallConfig,
  topZoom: number,
  aspect: number,
): void {
  const halfH = (config.hall.depth * 0.56) / topZoom;
  const halfW = halfH * aspect;
  orthoCam.left = -halfW;
  orthoCam.right = halfW;
  orthoCam.top = halfH;
  orthoCam.bottom = -halfH;
  orthoCam.updateProjectionMatrix();
}
