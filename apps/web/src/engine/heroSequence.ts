import { buildTables, type HallConfig, type Pose } from '@vivaha/shared';
import * as THREE from 'three';
import { clamp, rad } from '../camera/math';
import { getViewPose } from '../camera/presets';

export const HERO_GLIDE_SEC = 3.2;
export const HERO_CARD_STAGGER_SEC = 0.4;
export const HERO_DRIFT_SEC = 24;
export const HERO_DRIFT_MAX_RAD = rad(3);

export type HeroMotionPhase = 'glide' | 'drift' | 'stopped';

export interface HeroMotionState {
  phase: HeroMotionPhase;
  elapsed: number;
  driftElapsed: number;
  lightFactor: number;
  cardsVisible: boolean;
  driftAngleRad: number;
  reducedMotion: boolean;
}

export function createHeroMotionState(reducedMotion: boolean): HeroMotionState {
  if (reducedMotion) {
    return {
      phase: 'stopped',
      elapsed: HERO_GLIDE_SEC,
      driftElapsed: 0,
      lightFactor: 1,
      cardsVisible: true,
      driftAngleRad: 0,
      reducedMotion: true,
    };
  }
  return {
    phase: 'glide',
    elapsed: 0,
    driftElapsed: 0,
    lightFactor: 0.04,
    cardsVisible: false,
    driftAngleRad: 0,
    reducedMotion: false,
  };
}

function easeCameraCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function stepHeroMotion(state: HeroMotionState, dtSec: number): void {
  if (state.phase === 'stopped' || dtSec <= 0) return;
  state.elapsed += dtSec;

  if (state.phase === 'glide') {
    const u = clamp(state.elapsed / HERO_GLIDE_SEC, 0, 1);
    const eased = easeCameraCubic(u);
    state.lightFactor = 0.04 + 0.96 * eased;
    if (u >= 1) {
      state.lightFactor = 1;
      state.cardsVisible = true;
      state.phase = 'drift';
      state.driftElapsed = Math.max(0, state.elapsed - HERO_GLIDE_SEC);
    }
  }

  if (state.phase === 'drift') {
    state.driftElapsed += dtSec;
    const cycle = (state.driftElapsed / HERO_DRIFT_SEC) * Math.PI * 2;
    state.driftAngleRad = HERO_DRIFT_MAX_RAD * Math.sin(cycle);
  }
}

export function stopHeroDrift(state: HeroMotionState): void {
  if (state.phase === 'glide') {
    state.lightFactor = 1;
    state.cardsVisible = true;
  }
  state.phase = 'stopped';
}

export function sampleHeroCameraPose(
  state: HeroMotionState,
  mandapPose: Pose,
  sidePose: Pose,
): Pose {
  if (state.phase === 'glide') {
    const e = easeCameraCubic(clamp(state.elapsed / HERO_GLIDE_SEC, 0, 1));
    return {
      position: [
        mandapPose.position[0] + (sidePose.position[0] - mandapPose.position[0]) * e,
        mandapPose.position[1] + (sidePose.position[1] - mandapPose.position[1]) * e,
        mandapPose.position[2] + (sidePose.position[2] - mandapPose.position[2]) * e,
      ],
      target: [
        mandapPose.target[0] + (sidePose.target[0] - mandapPose.target[0]) * e,
        mandapPose.target[1] + (sidePose.target[1] - mandapPose.target[1]) * e,
        mandapPose.target[2] + (sidePose.target[2] - mandapPose.target[2]) * e,
      ],
      fov: mandapPose.fov + (sidePose.fov - mandapPose.fov) * e,
    };
  }
  if (state.driftAngleRad === 0) return sidePose;
  const dx = sidePose.position[0] - sidePose.target[0];
  const dz = sidePose.position[2] - sidePose.target[2];
  const cos = Math.cos(state.driftAngleRad);
  const sin = Math.sin(state.driftAngleRad);
  return {
    position: [
      sidePose.target[0] + dx * cos - dz * sin,
      sidePose.position[1],
      sidePose.target[2] + dx * sin + dz * cos,
    ],
    target: sidePose.target,
    fov: sidePose.fov,
  };
}

export function applyHeroPoseToCamera(
  cam: THREE.PerspectiveCamera,
  state: HeroMotionState,
  config: HallConfig,
): void {
  const tables = buildTables(config);
  const mandap = getViewPose({ view: 'mandap' }, config, tables);
  const side = getViewPose({ view: 'side' }, config, tables);
  const pose = sampleHeroCameraPose(state, mandap, side);
  cam.position.set(pose.position[0], pose.position[1], pose.position[2]);
  cam.up.set(0, 1, 0);
  cam.lookAt(pose.target[0], pose.target[1], pose.target[2]);
  if (Math.abs(cam.fov - pose.fov) > 0.01) {
    cam.fov = pose.fov;
    cam.updateProjectionMatrix();
  }
}

export function stepAndApplyHeroFrame(
  state: HeroMotionState | null,
  dtSec: number,
  config: HallConfig,
  cam: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer | null,
  post: { setBloomFactor: (f: number) => void } | null,
  baseExposure: number,
  onCardsReady?: () => void,
): void {
  if (!state || state.phase === 'stopped') return;
  const wasCards = state.cardsVisible;
  stepHeroMotion(state, dtSec);
  if (!wasCards && state.cardsVisible) onCardsReady?.();
  if (renderer) renderer.toneMappingExposure = baseExposure * state.lightFactor;
  post?.setBloomFactor(state.lightFactor);
  applyHeroPoseToCamera(cam, state, config);
}
