import type { Vec3 } from './types';

export const rad = (degrees: number): number => (degrees * Math.PI) / 180;
export const deg = (radians: number): number => (radians * 180) / Math.PI;
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

// yaw 0 looks toward the stage (-Z); positive yaw turns right (+X); pitch positive looks up (PRD 6.3).
export const forward = (yaw: number, pitch: number): Vec3 => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

export const yawTo = (from: Vec3, to: Vec3): number =>
  Math.atan2(to.x - from.x, -(to.z - from.z));

export const pitchTo = (from: Vec3, to: Vec3): number =>
  Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));

export const wrapPi = (angle: number): number =>
  Math.atan2(Math.sin(angle), Math.cos(angle));
