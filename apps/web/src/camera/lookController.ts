import type { TableDef, Vec3 } from '@vivaha/shared';
import { clamp, easeInOutCubic, lerp, pitchTo, rad, wrapPi, yawTo } from './math';
import { VIEW_LIMITS } from './presets';

export type AngleExplorerName = 'mandap' | 'left' | 'right' | 'up' | 'down' | 'table' | 'behind';

export interface KeyLookInput {
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
}

const MIN_PITCH = rad(-70);
const MAX_PITCH = rad(80);
const KEY_SPEED_RAD = rad(70);
const KEY_SHIFT_SPEED_RAD = rad(140);
const MOUSE_SENS_RAD = rad(0.22);
const TOUCH_SENS_RAD = rad(0.28);
const SMOOTH_TAU = 0.08;
const INERTIA_HALF_LIFE = 0.15;
const ANGLE_ANIM_DURATION = 0.6;

export class LookController {
  private yaw: number;
  private pitch: number;
  private targetYaw: number;
  private targetPitch: number;
  private fov: number;
  private targetFov: number;
  private velYaw = 0;
  private velPitch = 0;
  private lookingAtTable = false;
  private turnedFromDefault = false;

  private anim: {
    startYaw: number;
    startPitch: number;
    endYaw: number;
    endPitch: number;
    elapsed: number;
    duration: number;
  } | null = null;

  constructor(yaw0: number, pitch0: number, fov: number = VIEW_LIMITS.seat.fov) {
    this.yaw = wrapPi(yaw0);
    this.pitch = clamp(pitch0, MIN_PITCH, MAX_PITCH);
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.fov = clamp(fov, VIEW_LIMITS.seat.minFov, VIEW_LIMITS.seat.maxFov);
    this.targetFov = this.fov;
  }

  applyDrag(dx: number, dy: number, input: 'mouse' | 'touch', invertLook = false, dtSec = 0): void {
    this.anim = null;
    const sens = input === 'mouse' ? MOUSE_SENS_RAD : TOUCH_SENS_RAD;
    const sign = invertLook ? -1 : 1;
    const dYaw = -dx * sens * sign;
    const dPitch = dy * sens * sign;

    this.targetYaw = wrapPi(this.targetYaw + dYaw);
    this.targetPitch = clamp(this.targetPitch + dPitch, MIN_PITCH, MAX_PITCH);
    this.turnedFromDefault = true;

    if (dtSec > 0) {
      this.velYaw = dYaw / dtSec;
      this.velPitch = dPitch / dtSec;
    }
  }

  releaseDrag(): void {
    // Inertia decays inside update() with half-life 0.15s
  }

  stepKeys(keys: KeyLookInput, dtSec: number, shiftHeld = false): void {
    if (dtSec <= 0) return;
    const speed = shiftHeld ? KEY_SHIFT_SPEED_RAD : KEY_SPEED_RAD;
    const yawDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const pitchDir = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    if (yawDir !== 0 || pitchDir !== 0) {
      this.anim = null;
      this.velYaw = 0;
      this.velPitch = 0;
      this.targetYaw = wrapPi(this.targetYaw + yawDir * speed * dtSec);
      this.targetPitch = clamp(this.targetPitch + pitchDir * KEY_SPEED_RAD * dtSec, MIN_PITCH, MAX_PITCH);
      this.turnedFromDefault = true;
    }
  }

  applyZoom(notches: number): void {
    this.targetFov = clamp(this.targetFov + notches * 3, VIEW_LIMITS.seat.minFov, VIEW_LIMITS.seat.maxFov);
  }

  recentre(yaw0: number, pitch0: number): void {
    this.anim = null;
    this.velYaw = 0;
    this.velPitch = 0;
    this.lookingAtTable = false;
    this.turnedFromDefault = false;
    this.targetYaw = wrapPi(yaw0);
    this.targetPitch = clamp(pitch0, MIN_PITCH, MAX_PITCH);
    this.targetFov = VIEW_LIMITS.seat.fov;
  }

  toggleTableGaze(
    eye: Vec3,
    tableCenter: Pick<TableDef, 'x' | 'z'>,
    mandapFocal: Vec3,
  ): void {
    this.lookingAtTable = !this.lookingAtTable;
    if (this.lookingAtTable) {
      this.setAngleTarget(
        yawTo(eye, { x: tableCenter.x, y: 0.95, z: tableCenter.z }),
        pitchTo(eye, { x: tableCenter.x, y: 0.95, z: tableCenter.z }),
      );
      this.turnedFromDefault = true;
    } else {
      this.setAngleTarget(yawTo(eye, mandapFocal), rad(VIEW_LIMITS.seat.defaultPitchDeg));
      this.turnedFromDefault = false;
    }
  }

  triggerAnglePreset(
    preset: AngleExplorerName,
    eye: Vec3,
    tableCenter: Pick<TableDef, 'x' | 'z'>,
    mandapFocal: Vec3,
    reducedMotion = false,
  ): void {
    const duration = reducedMotion ? 0.15 : ANGLE_ANIM_DURATION;
    let endYaw = this.targetYaw;
    let endPitch = this.targetPitch;

    switch (preset) {
      case 'mandap':
        endYaw = yawTo(eye, mandapFocal);
        endPitch = rad(VIEW_LIMITS.seat.defaultPitchDeg);
        this.turnedFromDefault = false;
        break;
      case 'left':
        endYaw = wrapPi(this.targetYaw - rad(60));
        this.turnedFromDefault = true;
        break;
      case 'right':
        endYaw = wrapPi(this.targetYaw + rad(60));
        this.turnedFromDefault = true;
        break;
      case 'up':
        endPitch = rad(55);
        this.turnedFromDefault = true;
        break;
      case 'down':
        endPitch = rad(-55);
        this.turnedFromDefault = true;
        break;
      case 'table':
        endYaw = yawTo(eye, { x: tableCenter.x, y: 0.95, z: tableCenter.z });
        endPitch = rad(-25);
        this.turnedFromDefault = true;
        break;
      case 'behind':
        endYaw = wrapPi(this.targetYaw + Math.PI);
        this.turnedFromDefault = true;
        break;
    }

    this.anim = {
      startYaw: this.yaw,
      startPitch: this.pitch,
      endYaw: wrapPi(endYaw),
      endPitch: clamp(endPitch, MIN_PITCH, MAX_PITCH),
      elapsed: 0,
      duration,
    };
  }

  update(dtSec: number): void {
    if (dtSec <= 0) return;

    if (this.anim) {
      this.anim.elapsed += dtSec;
      const t = clamp(this.anim.elapsed / this.anim.duration, 0, 1);
      const u = easeInOutCubic(t);
      const dYaw = wrapPi(this.anim.endYaw - this.anim.startYaw);
      this.yaw = wrapPi(this.anim.startYaw + dYaw * u);
      this.pitch = clamp(lerp(this.anim.startPitch, this.anim.endPitch, u), MIN_PITCH, MAX_PITCH);
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      if (t >= 1) this.anim = null;
    } else {
      if (Math.abs(this.velYaw) > 1e-4 || Math.abs(this.velPitch) > 1e-4) {
        this.targetYaw = wrapPi(this.targetYaw + this.velYaw * dtSec);
        this.targetPitch = clamp(this.targetPitch + this.velPitch * dtSec, MIN_PITCH, MAX_PITCH);
        const decay = 0.5 ** (dtSec / INERTIA_HALF_LIFE);
        this.velYaw *= decay;
        this.velPitch *= decay;
      }

      const alpha = 1 - Math.exp(-dtSec / SMOOTH_TAU);
      this.yaw = wrapPi(this.yaw + wrapPi(this.targetYaw - this.yaw) * alpha);
      this.pitch = clamp(this.pitch + (this.targetPitch - this.pitch) * alpha, MIN_PITCH, MAX_PITCH);
    }

    const fovAlpha = 1 - Math.exp(-dtSec / SMOOTH_TAU);
    this.fov = clamp(lerp(this.fov, this.targetFov, fovAlpha), VIEW_LIMITS.seat.minFov, VIEW_LIMITS.seat.maxFov);
  }

  private setAngleTarget(yaw: number, pitch: number): void {
    this.anim = null;
    this.targetYaw = wrapPi(yaw);
    this.targetPitch = clamp(pitch, MIN_PITCH, MAX_PITCH);
  }

  getYaw(): number { return this.yaw; }
  getPitch(): number { return this.pitch; }
  getTargetYaw(): number { return this.targetYaw; }
  getTargetPitch(): number { return this.targetPitch; }
  getFov(): number { return this.fov; }
  getTargetFov(): number { return this.targetFov; }
  hasTurnedFromDefault(): boolean { return this.turnedFromDefault; }
}
