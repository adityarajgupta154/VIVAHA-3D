import type { HallConfig, Pose, TableDef } from '@vivaha/shared';
import {
  clamp,
  copyTuple3,
  distTuple3,
  easeInOutCubic,
  evalCentripetalSegmentInto,
  lerp,
  quatFromLookInto,
  quatRotateVecInto,
  quatSlerpInto,
  rad,
  wrapPi,
  type Tuple3,
  type Tuple4,
} from './math';
import { poseUpVector } from './presets';

export interface FlightOptions {
  kind: 'seat' | 'view';
  config: HallConfig;
  tables: TableDef[];
  seatTable?: Pick<TableDef, 'x' | 'z'>;
  seatIndex?: number;
  durationOverride?: number;
  reducedMotion?: boolean;
  startVel?: Tuple3;
  eyeCircleArc?: {
    centerX: number;
    centerZ: number;
    radius: number;
    eyeY: number;
    phi0: number;
    phi1: number;
  };
}

export interface CameraFlight {
  start: Pose;
  target: Pose;
  duration: number;
  kind: 'seat' | 'view';
  swoop: Tuple3 | null;
  ghostStart: Tuple3 | null;
  ghostEnd: Tuple3 | null;
  tableCenter: Tuple3 | null;
  boundsX: number;
  boundsZ: number;
  startUp: Tuple3;
  targetUp: Tuple3;
  startQuat: Tuple4;
  midQuat: Tuple4 | null;
  targetQuat: Tuple4;
  startLookDist: number;
  targetLookDist: number;
  startVelImpulse: Tuple3;
  eyeCircleArc?: FlightOptions['eyeCircleArc'];
}

export interface SampledCameraFrame extends Pose {
  up: Tuple3;
}

const _qScratch: Tuple4 = [0, 0, 0, 1];
const _fwdScratch: Tuple3 = [0, 0, -1];
const _upScratch: Tuple3 = [0, 1, 0];
const _posScratch: Tuple3 = [0, 0, 0];
const _worldUp: Tuple3 = [0, 1, 0];

function evalThreePointCatmullRomInto(
  p0: Tuple3,
  p1: Tuple3,
  p2: Tuple3,
  ghostStart: Tuple3,
  ghostEnd: Tuple3,
  u: number,
  out: Tuple3,
): Tuple3 {
  if (u <= 0.5) {
    return evalCentripetalSegmentInto(ghostStart, p0, p1, p2, u * 2, out);
  }
  return evalCentripetalSegmentInto(p0, p1, p2, ghostEnd, (u - 0.5) * 2, out);
}

/** Build a flight between poses per PRD 6.7 with quaternion orientation and C1 interruption continuity. */
export function createFlight(start: Pose, target: Pose, options: FlightOptions): CameraFlight {
  const dist = distTuple3(start.position, target.position);
  const duration = options.reducedMotion
    ? 0.15
    : (options.durationOverride ?? clamp(0.9 + 0.05 * dist, 1.2, 2.4));

  const boundsX = options.config.hall.width * 0.5 - 0.5;
  const boundsZ = options.config.hall.depth * 0.5 - 0.5;

  let swoop: Tuple3 | null = null;
  let ghostStart: Tuple3 | null = null;
  let ghostEnd: Tuple3 | null = null;
  let tableCenter: Tuple3 | null = null;

  if (options.kind === 'seat' && options.seatTable && options.seatIndex !== undefined && !options.eyeCircleArc) {
    const phi = rad((360 / options.config.tables.seatsPerTable) * options.seatIndex);
    tableCenter = [options.seatTable.x, 0.95, options.seatTable.z];
    const p1: Tuple3 = [
      clamp(options.seatTable.x + 2.2 * Math.sin(phi), -boundsX, boundsX),
      2.8,
      clamp(options.seatTable.z + 2.2 * Math.cos(phi), -boundsZ, boundsZ),
    ];

    // Skip swoop P1 if P0 is already within 3 m of it (PRD 6.7)
    if (distTuple3(start.position, p1) > 3.0) {
      // Clearance check: raise P1 by 1m up to 3 times if curve passes within 1m of a table below y = 1.0
      for (let attempt = 0; attempt < 3; attempt++) {
        let lowClearance = false;
        const gs: Tuple3 = [2 * start.position[0] - p1[0], 2 * start.position[1] - p1[1], 2 * start.position[2] - p1[2]];
        const ge: Tuple3 = [2 * target.position[0] - p1[0], 2 * target.position[1] - p1[1], 2 * target.position[2] - p1[2]];
        for (let i = 1; i < 16; i++) {
          evalThreePointCatmullRomInto(start.position, p1, target.position, gs, ge, i / 16, _posScratch);
          if (_posScratch[1] < 1.0 && options.tables.some((t) => Math.hypot(_posScratch[0] - t.x, _posScratch[2] - t.z) < 1.0)) {
            lowClearance = true;
            break;
          }
        }
        if (!lowClearance) break;
        p1[1] += 1.0;
      }
      swoop = p1;
      ghostStart = [2 * start.position[0] - p1[0], 2 * start.position[1] - p1[1], 2 * start.position[2] - p1[2]];
      ghostEnd = [2 * target.position[0] - p1[0], 2 * target.position[1] - p1[1], 2 * target.position[2] - p1[2]];
    }
  }

  const startUp = poseUpVector(start);
  const targetUp = poseUpVector(target);
  const startQuat: Tuple4 = [0, 0, 0, 1];
  const targetQuat: Tuple4 = [0, 0, 0, 1];
  quatFromLookInto(start.position, start.target, startUp, startQuat);
  quatFromLookInto(target.position, target.target, targetUp, targetQuat);

  let midQuat: Tuple4 | null = null;
  if (options.kind === 'seat' && tableCenter && !options.eyeCircleArc) {
    if (swoop && ghostStart && ghostEnd) {
      evalThreePointCatmullRomInto(start.position, swoop, target.position, ghostStart, ghostEnd, 0.45, _posScratch);
    } else {
      _posScratch[0] = lerp(start.position[0], target.position[0], 0.45);
      _posScratch[1] = lerp(start.position[1], target.position[1], 0.45);
      _posScratch[2] = lerp(start.position[2], target.position[2], 0.45);
    }
    midQuat = [0, 0, 0, 1];
    quatFromLookInto(_posScratch, tableCenter, _worldUp, midQuat);
  }

  // Cap C1 impulse magnitude while preserving exact velocity direction to prevent overshoot (max of t*(1-t)^2 is 4/27).
  const startVelImpulse: Tuple3 = [0, 0, 0];
  if (!options.reducedMotion && options.startVel) {
    const rawX = options.startVel[0] * duration;
    const rawY = options.startVel[1] * duration;
    const rawZ = options.startVel[2] * duration;
    const rawMag = Math.hypot(rawX, rawY, rawZ);
    if (rawMag > 1e-4) {
      const maxImpulse = Math.max(0.5, dist * 0.35) / (4 / 27);
      const scale = rawMag > maxImpulse ? maxImpulse / rawMag : 1;
      startVelImpulse[0] = rawX * scale;
      startVelImpulse[1] = rawY * scale;
      startVelImpulse[2] = rawZ * scale;
    }
  }

  return {
    start: {
      position: [start.position[0], start.position[1], start.position[2]],
      target: [start.target[0], start.target[1], start.target[2]],
      fov: start.fov,
      ortho: start.ortho,
    },
    target: {
      position: [target.position[0], target.position[1], target.position[2]],
      target: [target.target[0], target.target[1], target.target[2]],
      fov: target.fov,
      ortho: target.ortho,
    },
    duration,
    kind: options.kind,
    swoop,
    ghostStart,
    ghostEnd,
    tableCenter,
    boundsX,
    boundsZ,
    startUp,
    targetUp,
    startQuat,
    midQuat,
    targetQuat,
    startLookDist: Math.max(1e-3, distTuple3(start.position, start.target)),
    targetLookDist: Math.max(1e-3, distTuple3(target.position, target.target)),
    startVelImpulse,
    eyeCircleArc: options.eyeCircleArc,
  };
}

/** Zero-allocation flight sampler using quaternion slerp and C1 velocity continuity. */
export function sampleFlightInto(
  flight: CameraFlight,
  rawProgress: number,
  out: SampledCameraFrame,
): SampledCameraFrame {
  const t = clamp(rawProgress, 0, 1);
  const u = easeInOutCubic(t);

  if (flight.eyeCircleArc) {
    const arc = flight.eyeCircleArc;
    const dPhi = wrapPi(arc.phi1 - arc.phi0);
    const phi = arc.phi0 + dPhi * u;
    out.position[0] = arc.centerX + arc.radius * Math.sin(phi);
    out.position[1] = arc.eyeY;
    out.position[2] = arc.centerZ + arc.radius * Math.cos(phi);
  } else if (flight.swoop && flight.ghostStart && flight.ghostEnd) {
    evalThreePointCatmullRomInto(
      flight.start.position,
      flight.swoop,
      flight.target.position,
      flight.ghostStart,
      flight.ghostEnd,
      u,
      out.position,
    );
  } else {
    out.position[0] = lerp(flight.start.position[0], flight.target.position[0], u);
    out.position[1] = lerp(flight.start.position[1], flight.target.position[1], u);
    out.position[2] = lerp(flight.start.position[2], flight.target.position[2], u);
  }

  // Apply C1 velocity-preserving Hermite decay: 0 at t=0, slope=startVel at t=0, 0 & slope=0 at t=1.
  const oneMinusT = 1 - t;
  const h = t * oneMinusT * oneMinusT;
  if (h !== 0 && !flight.eyeCircleArc) {
    out.position[0] += flight.startVelImpulse[0] * h;
    out.position[1] += flight.startVelImpulse[1] * h;
    out.position[2] += flight.startVelImpulse[2] * h;
  }

  // Clearance clamp (keep y >= 0.6 and within hall bounds with 0.5m margin)
  out.position[0] = clamp(out.position[0], -flight.boundsX, flight.boundsX);
  out.position[1] = Math.max(0.6, out.position[1]);
  out.position[2] = clamp(out.position[2], -flight.boundsZ, flight.boundsZ);

  // Shortest-arc quaternion slerp orientation (no Euler flip or wobble)
  if (flight.midQuat) {
    if (u <= 0.45) {
      quatSlerpInto(flight.startQuat, flight.midQuat, u / 0.45, _qScratch);
    } else {
      quatSlerpInto(flight.midQuat, flight.targetQuat, (u - 0.45) / 0.55, _qScratch);
    }
  } else {
    quatSlerpInto(flight.startQuat, flight.targetQuat, u, _qScratch);
  }

  quatRotateVecInto(_qScratch, 0, 0, -1, _fwdScratch);
  quatRotateVecInto(_qScratch, 0, 1, 0, _upScratch);
  const lookDist = lerp(flight.startLookDist, flight.targetLookDist, u);
  out.target[0] = out.position[0] + _fwdScratch[0] * lookDist;
  out.target[1] = out.position[1] + _fwdScratch[1] * lookDist;
  out.target[2] = out.position[2] + _fwdScratch[2] * lookDist;

  copyTuple3(_upScratch, out.up);
  out.fov = lerp(flight.start.fov, flight.target.fov, u);
  out.ortho = t >= 1 ? flight.target.ortho : undefined;
  return out;
}

export function sampleFlight(flight: CameraFlight, rawProgress: number): SampledCameraFrame {
  const out: SampledCameraFrame = {
    position: [0, 0, 0],
    target: [0, 0, 0],
    fov: flight.start.fov,
    ortho: undefined,
    up: [0, 1, 0],
  };
  return sampleFlightInto(flight, rawProgress, out);
}
