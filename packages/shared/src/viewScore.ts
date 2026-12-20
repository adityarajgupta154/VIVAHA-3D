import { eyePos, seatFacingYaw, type TableOrigin } from './layout';
import { clamp, deg, wrapPi, yawTo } from './math';
import type { HallConfig, OccluderDef, Vec3 } from './types';

export type ViewBand = 'Front' | 'Side' | 'Over-shoulder' | 'Back-turned';

export interface ViewScoreResult {
  score: number;
  turnAngle: number;
  band: ViewBand;
  angleScore: number;
  distScore: number;
  clearScore: number;
}

// PRD 6.6: eye -> M, M+(1.5,0,0), M-(1.5,0,0)
const MANDAP_RAY_OFFSET_X = 1.5;

export function turnAngle(
  table: TableOrigin,
  seatIndex: number,
  config: HallConfig,
  wheelchair = false,
): number {
  const eye = eyePos(table, seatIndex, config, wheelchair);
  const facing = seatFacingYaw(seatIndex, config.tables.seatsPerTable);
  return wrapPi(yawTo(eye, config.mandapFocal) - facing);
}

export function viewBand(alphaRadians: number): ViewBand {
  const absDeg = Math.abs(deg(alphaRadians));
  if (absDeg <= 45) return 'Front';
  if (absDeg <= 100) return 'Side';
  if (absDeg <= 140) return 'Over-shoulder';
  return 'Back-turned';
}

function segmentHitsCylinder(a: Vec3, b: Vec3, occ: OccluderDef): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - occ.x;
  const fz = a.z - occ.z;

  const qa = dx * dx + dz * dz;
  if (qa < 1e-12) return false;
  const qb = 2 * (fx * dx + fz * dz);
  const qc = fx * fx + fz * fz - occ.r * occ.r;
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return false;

  const sqrtDisc = Math.sqrt(disc);
  const t1 = Math.max(0, (-qb - sqrtDisc) / (2 * qa));
  const t2 = Math.min(1, (-qb + sqrtDisc) / (2 * qa));
  if (t1 >= t2) return false;

  const y1 = a.y + t1 * (b.y - a.y);
  const y2 = a.y + t2 * (b.y - a.y);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return maxY >= 0 && minY <= occ.h;
}

export function isRayBlocked(from: Vec3, to: Vec3, occluders: OccluderDef[]): boolean {
  return occluders.some((occ) => segmentHitsCylinder(from, to, occ));
}

export function viewScore(
  table: TableOrigin,
  seatIndex: number,
  config: HallConfig,
  wheelchair = false,
): ViewScoreResult {
  const eye = eyePos(table, seatIndex, config, wheelchair);
  const focal = config.mandapFocal;
  const alpha = turnAngle(table, seatIndex, config, wheelchair);

  const dist = Math.hypot(focal.x - eye.x, focal.y - eye.y, focal.z - eye.z);
  const angleScore = 1 - Math.abs(alpha) / Math.PI;
  const distScore = clamp(1 - (dist - 6) / 30, 0, 1);

  const targets: Vec3[] = [
    focal,
    { x: focal.x + MANDAP_RAY_OFFSET_X, y: focal.y, z: focal.z },
    { x: focal.x - MANDAP_RAY_OFFSET_X, y: focal.y, z: focal.z },
  ];
  let unblockedRays = 0;
  for (const target of targets) {
    if (!isRayBlocked(eye, target, config.occluders)) unblockedRays++;
  }
  const clearScore = unblockedRays / targets.length;
  const score = 100 * (0.6 * angleScore + 0.2 * distScore + 0.2 * clearScore);

  return {
    score,
    turnAngle: alpha,
    band: viewBand(alpha),
    angleScore,
    distScore,
    clearScore,
  };
}
