import { clamp } from './math';
import type { HallConfig } from './types';

export interface XZPoint {
  x: number;
  z: number;
}

const falloff = (distance: number, radius: number): number => {
  if (radius <= 0) return 0;
  const ratio = Math.max(0, 1 - distance / radius);
  return ratio * ratio;
};

export function draughtAt(point: XZPoint, config: HallConfig): number {
  let total = 0;
  for (const door of config.doors) {
    const dist = Math.hypot(point.x - door.x, point.z - door.z);
    total += door.strength * falloff(dist, door.radius);
  }
  return clamp(total, 0, 1);
}

export function warmthAt(point: XZPoint, config: HallConfig): number {
  let heat = 0;
  for (const heater of config.heaters) {
    const dist = Math.hypot(point.x - heater.x, point.z - heater.z);
    heat += heater.power * falloff(dist, heater.radius);
  }
  let cold = 0;
  for (const door of config.doors) {
    const dist = Math.hypot(point.x - door.x, point.z - door.z);
    cold += door.strength * falloff(dist, door.radius);
  }
  return clamp(config.warmth.base + heat - cold, 0, 1);
}

export function warmth(point: XZPoint, config: HallConfig): number {
  return warmthAt(point, config);
}
