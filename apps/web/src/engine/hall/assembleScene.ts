import type { HallConfig, Plan, SeatRef } from '@vivaha/shared';
import * as THREE from 'three';
import type { QualitySettings } from '../quality';
import { buildConflictRings } from '../overlays/conflictRings';
import { buildMovedGlow } from '../overlays/movedGlow';
import { buildViewCone } from '../overlays/viewCone';
import { buildWinterOverlay } from '../overlays/winterOverlay';
import { buildFurnishings } from './buildFurnishings';
import { buildHallShell } from './buildHall';
import { buildMandapAndFixtures } from './buildMandap';
import { resolveFogSettings, setupHallLighting } from './lights';

export interface AssembledHallScene {
  group: THREE.Group;
  applyPlan: (plan: Plan | null, wheelchairGuestIds?: Set<string>) => void;
  setHiddenSeat: (seatId: string | null) => void;
  setZonesVisible: (visible: boolean) => void;
  setWinterEnabled: (enabled: boolean) => void;
  setConflictsEnabled: (enabled: boolean) => void;
  setMovedEnabled: (enabled: boolean) => void;
  triggerMovedSeats: (seats: SeatRef[]) => void;
  setConeEnabled: (enabled: boolean) => void;
  setConeSeat: (seatId: string | null, wheelchair?: boolean, aspect?: number) => void;
  setTopView: (isTop: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  setQuality: (quality: QualitySettings) => void;
  setCameraMoving: (moving: boolean) => void;
  updateNearCamera: (cameraPos: THREE.Vector3) => void;
  update: (timeSec: number, dtSec?: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function assembleHallScene(
  scene: THREE.Scene,
  config: HallConfig,
  initialQuality: QualitySettings,
  renderer: THREE.WebGLRenderer | null,
): AssembledHallScene {
  const hasRealGl = Boolean(renderer && typeof renderer.getContext === 'function');
  const shell = buildHallShell(config, { initialQuality });
  const furnishings = buildFurnishings(config, initialQuality);
  const mandap = buildMandapAndFixtures(config, initialQuality);
  const winter = buildWinterOverlay(config);
  const conflicts = buildConflictRings(config);
  const moved = buildMovedGlow(config);
  const cone = buildViewCone(config);
  const lighting = setupHallLighting(scene, config, initialQuality, {
    renderer: hasRealGl ? renderer : null,
    useReflector: hasRealGl,
  });

  const group = new THREE.Group();
  group.name = 'vivaha-hall-root';
  group.add(shell.group, furnishings.group, mandap.group, winter.group, conflicts.group, moved.group, cone.group);
  scene.add(group);

  return {
    group,
    applyPlan: (plan, wheelchairGuestIds) => {
      furnishings.applyPlan(plan, wheelchairGuestIds);
      conflicts.setFromPlan(plan);
      moved.triggerFromPlan(plan);
    },
    setHiddenSeat: furnishings.setHiddenSeat,
    setZonesVisible: furnishings.setZonesVisible,
    setWinterEnabled: winter.setEnabled,
    setConflictsEnabled: conflicts.setEnabled,
    setMovedEnabled: moved.setEnabled,
    triggerMovedSeats: moved.triggerSeats,
    setConeEnabled: cone.setEnabled,
    setConeSeat: cone.setSeat,
    setTopView: (isTop: boolean) => {
      cone.setTopView(isTop);
      const fogCfg = resolveFogSettings(config.appearance);
      scene.fog = isTop ? null : new THREE.FogExp2(fogCfg.color, fogCfg.density);
      for (const name of ['hall-ceiling', 'chandelier-bodies', 'chandelier-crystals', 'chandelier-glows']) {
        const obj = group.getObjectByName(name);
        if (obj) obj.visible = !isTop;
      }
    },
    setReducedMotion: (reduced) => {
      winter.setReducedMotion(reduced);
      conflicts.setReducedMotion(reduced);
      moved.setReducedMotion(reduced);
    },
    setQuality: (quality: QualitySettings) => {
      shell.setQuality(quality);
      furnishings.setQuality(quality);
      mandap.setQuality(quality);
      lighting.setQuality(quality);
    },
    setCameraMoving: lighting.setCameraMoving,
    updateNearCamera: furnishings.updateNearCamera,
    update: (timeSec, dtSec = 0) => {
      mandap.update(timeSec);
      winter.update(dtSec);
      conflicts.update(dtSec);
      moved.update(dtSec);
    },
    resize: lighting.resize,
    dispose: () => {
      scene.remove(group);
      shell.dispose();
      furnishings.dispose();
      mandap.dispose();
      winter.dispose();
      conflicts.dispose();
      moved.dispose();
      cone.dispose();
      lighting.dispose();
    },
  };
}
