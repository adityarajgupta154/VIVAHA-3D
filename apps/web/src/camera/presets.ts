import {
  buildTables,
  eyePos,
  type HallConfig,
  type Pose,
  type TableDef,
  type Vec3,
} from '@vivaha/shared';
import { dist3, forward, parseSeatId, rad, yawTo, type Tuple3 } from './math';

export type CameraViewName = 'side' | 'mandap' | 'top' | 'table' | 'seat';

export interface ViewSpec {
  view: CameraViewName;
  tableId?: string;
  seatId?: string;
  wheelchair?: boolean;
}

export const VIEW_LIMITS = {
  mandap: { minZ: -6, maxZ: 12, maxYawDeg: 60, minPitchDeg: -25, maxPitchDeg: 35, fov: 55 },
  side: { minPolarDeg: 20, maxPolarDeg: 85, minDist: 10, maxDist: 45, damping: 0.08, fov: 50 },
  top: { minZoom: 0.6, maxZoom: 3.0, chairDotsMinZoom: 1.8, height: 40 },
  table: { startDist: 2.6, startPolarDeg: 65, minDist: 1.8, maxDist: 4.5, minPolarDeg: 35, maxPolarDeg: 80, fov: 50 },
  seat: { fov: 62, minFov: 40, maxFov: 95, defaultPitchDeg: -7 },
} as const;

export interface SeatDefaults {
  eye: Vec3;
  yaw0: number;
  pitch0: number;
  target: Tuple3;
}

export function seatGazeDefaults(
  table: Pick<TableDef, 'x' | 'z'>,
  seatIndex: number,
  config: HallConfig,
  wheelchair = false,
): SeatDefaults {
  const eye = eyePos(table, seatIndex, config, wheelchair);
  const yaw0 = yawTo(eye, config.mandapFocal);
  const pitch0 = rad(VIEW_LIMITS.seat.defaultPitchDeg);
  const dir = forward(yaw0, pitch0);
  const dist = Math.max(1, dist3(eye, config.mandapFocal));
  return {
    eye,
    yaw0,
    pitch0,
    target: [eye.x + dir.x * dist, eye.y + dir.y * dist, eye.z + dir.z * dist],
  };
}

export function poseUpVector(pose: Pose): Tuple3 {
  return pose.ortho ? [0, 0, -1] : [0, 1, 0];
}

export function getViewPose(
  spec: ViewSpec,
  config: HallConfig,
  tables: TableDef[] = buildTables(config),
): Pose {
  switch (spec.view) {
    case 'mandap':
      return { position: [0, 1.7, -0.5], target: [0, 2.6, -13], fov: VIEW_LIMITS.mandap.fov };
    case 'side':
      return { position: [-20, 4.5, 10], target: [4, 1.2, -2], fov: VIEW_LIMITS.side.fov };
    case 'top':
      return { position: [0, VIEW_LIMITS.top.height, 0], target: [0, 0, 0], fov: 45, ortho: true };
    case 'table': {
      const table = tables.find((t) => t.id === spec.tableId) ?? tables[0];
      const polar = rad(VIEW_LIMITS.table.startPolarDeg);
      const d = VIEW_LIMITS.table.startDist;
      const targetY = 0.9;
      return {
        position: [table.x, targetY + d * Math.cos(polar), table.z + d * Math.sin(polar)],
        target: [table.x, targetY, table.z],
        fov: VIEW_LIMITS.table.fov,
      };
    }
    case 'seat': {
      const parsed = spec.seatId ? parseSeatId(spec.seatId) : null;
      const table = tables.find((t) => t.id === (parsed?.tableId ?? spec.tableId)) ?? tables[0];
      const seatIndex = parsed?.seatIndex ?? 0;
      const defaults = seatGazeDefaults(table, seatIndex, config, spec.wheelchair ?? false);
      return {
        position: [defaults.eye.x, defaults.eye.y, defaults.eye.z],
        target: defaults.target,
        fov: VIEW_LIMITS.seat.fov,
      };
    }
  }
}
