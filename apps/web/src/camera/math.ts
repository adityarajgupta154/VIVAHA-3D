import { clamp, deg, rad, type Vec3 } from '@vivaha/shared';

export { rad, deg, clamp, forward, yawTo, pitchTo, wrapPi } from '@vivaha/shared';

/** Single-clock dt clamp per P3 (50 ms max frame delta). */
export const MAX_FRAME_DT_MS = 50;
export const MAX_DT_SEC = MAX_FRAME_DT_MS * 0.001;

/** Convert millisecond frame delta to seconds clamped to [0, 0.05]. */
export function clampDt(dtMs: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return 0;
  return Math.min(dtMs, MAX_FRAME_DT_MS) * 0.001;
}

/** Compute horizontal FOV (radians) from vertical FOV (degrees) and viewport aspect. */
export function horizontalFovRad(vFovDeg: number, aspect: number): number {
  return 2 * Math.atan(Math.tan(rad(vFovDeg) * 0.5) * Math.max(0.1, aspect));
}

/** Keep horizontal FOV >= 60 deg on portrait phones by raising vertical FOV up to 85 deg (PRD 6.9). */
export function effectiveVerticalFov(baseVFovDeg: number, aspect: number): number {
  const safeAspect = Math.max(0.1, aspect);
  if (horizontalFovRad(baseVFovDeg, safeAspect) >= rad(60)) return baseVFovDeg;
  const needed = deg(2 * Math.atan(Math.tan(rad(30)) / safeAspect));
  return clamp(needed, baseVFovDeg, 85);
}

export type Tuple3 = [number, number, number];
export type Tuple4 = [number, number, number, number];

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerpTuple3 = (a: Tuple3, b: Tuple3, t: number): Tuple3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

export function copyTuple3(src: Tuple3, out: Tuple3): Tuple3 {
  out[0] = src[0];
  out[1] = src[1];
  out[2] = src[2];
  return out;
}

export function copyTuple4(src: Tuple4, out: Tuple4): Tuple4 {
  out[0] = src[0];
  out[1] = src[1];
  out[2] = src[2];
  out[3] = src[3];
  return out;
}

export const dist3 = (a: Vec3, b: Vec3): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const distTuple3 = (a: Tuple3, b: Tuple3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

const _a1: Tuple3 = [0, 0, 0];
const _a2: Tuple3 = [0, 0, 0];
const _a3: Tuple3 = [0, 0, 0];
const _b1: Tuple3 = [0, 0, 0];
const _b2: Tuple3 = [0, 0, 0];

function knotInterval(a: Tuple3, b: Tuple3): number {
  return Math.max(1e-4, Math.sqrt(distTuple3(a, b)));
}

function interpTInto(a: Tuple3, b: Tuple3, t0: number, t1: number, t: number, out: Tuple3): Tuple3 {
  const denom = Math.max(1e-6, t1 - t0);
  const w1 = (t1 - t) / denom;
  const w2 = (t - t0) / denom;
  out[0] = a[0] * w1 + b[0] * w2;
  out[1] = a[1] * w1 + b[1] * w2;
  out[2] = a[2] * w1 + b[2] * w2;
  return out;
}

/** Zero-allocation centripetal Catmull-Rom segment passing through p1 (u=0) -> p2 (u=1). */
export function evalCentripetalSegmentInto(
  p0: Tuple3,
  p1: Tuple3,
  p2: Tuple3,
  p3: Tuple3,
  u: number,
  out: Tuple3,
): Tuple3 {
  const t0 = 0;
  const t1 = t0 + knotInterval(p0, p1);
  const t2 = t1 + knotInterval(p1, p2);
  const t3 = t2 + knotInterval(p2, p3);
  const t = lerp(t1, t2, u);

  interpTInto(p0, p1, t0, t1, t, _a1);
  interpTInto(p1, p2, t1, t2, t, _a2);
  interpTInto(p2, p3, t2, t3, t, _a3);
  interpTInto(_a1, _a2, t0, t2, t, _b1);
  interpTInto(_a2, _a3, t1, t3, t, _b2);
  return interpTInto(_b1, _b2, t1, t2, t, out);
}

/** Centripetal Catmull-Rom interpolation passing through p1 (u=0) -> p2 (u=1). */
export function evalCentripetalSegment(
  p0: Tuple3,
  p1: Tuple3,
  p2: Tuple3,
  p3: Tuple3,
  u: number,
): Tuple3 {
  const out: Tuple3 = [0, 0, 0];
  return evalCentripetalSegmentInto(p0, p1, p2, p3, u, out);
}

/** Build a unit quaternion [x, y, z, w] from right-handed camera look basis (camera looks along -Z). */
export function quatFromLookInto(pos: Tuple3, target: Tuple3, upHint: Tuple3, out: Tuple4): Tuple4 {
  let zx = pos[0] - target[0];
  let zy = pos[1] - target[1];
  let zz = pos[2] - target[2];
  let zLen = Math.hypot(zx, zy, zz);
  if (zLen < 1e-6) {
    zx = 0;
    zy = 0;
    zz = 1;
    zLen = 1;
  }
  zx /= zLen;
  zy /= zLen;
  zz /= zLen;

  // x = normalize(upHint × z)
  let xx = upHint[1] * zz - upHint[2] * zy;
  let xy = upHint[2] * zx - upHint[0] * zz;
  let xz = upHint[0] * zy - upHint[1] * zx;
  let xLen = Math.hypot(xx, xy, xz);
  if (xLen < 1e-6) {
    // Fallback when upHint is parallel to look axis
    const fx = Math.abs(zz) < 0.9 ? 0 : 1;
    const fy = Math.abs(zz) < 0.9 ? 0 : 0;
    const fz = Math.abs(zz) < 0.9 ? -1 : 0;
    xx = fy * zz - fz * zy;
    xy = fz * zx - fx * zz;
    xz = fx * zy - fy * zx;
    xLen = Math.hypot(xx, xy, xz) || 1;
  }
  xx /= xLen;
  xy /= xLen;
  xz /= xLen;

  // y = z × x
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  // Rotation matrix columns are (x, y, z)
  const trace = xx + yy + zz;
  let qx: number;
  let qy: number;
  let qz: number;
  let qw: number;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    qw = 0.25 / s;
    qx = (yz - zy) * s;
    qy = (zx - xz) * s;
    qz = (xy - yx) * s;
  } else if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz);
    qw = (yz - zy) / s;
    qx = 0.25 * s;
    qy = (yx + xy) / s;
    qz = (zx + xz) / s;
  } else if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz);
    qw = (zx - xz) / s;
    qx = (yx + xy) / s;
    qy = 0.25 * s;
    qz = (zy + yz) / s;
  } else {
    const s = 2 * Math.sqrt(1 + zz - xx - yy);
    qw = (xy - yx) / s;
    qx = (zx + xz) / s;
    qy = (zy + yz) / s;
    qz = 0.25 * s;
  }
  const qLen = Math.hypot(qx, qy, qz, qw) || 1;
  out[0] = qx / qLen;
  out[1] = qy / qLen;
  out[2] = qz / qLen;
  out[3] = qw / qLen;
  return out;
}

/** Shortest-arc spherical linear interpolation between unit quaternions into out. */
export function quatSlerpInto(a: Tuple4, b: Tuple4, t: number, out: Tuple4): Tuple4 {
  let bx = b[0];
  let by = b[1];
  let bz = b[2];
  let bw = b[3];
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (dot > 0.9995) {
    const nx = a[0] + (bx - a[0]) * t;
    const ny = a[1] + (by - a[1]) * t;
    const nz = a[2] + (bz - a[2]) * t;
    const nw = a[3] + (bw - a[3]) * t;
    const len = Math.hypot(nx, ny, nz, nw) || 1;
    out[0] = nx / len;
    out[1] = ny / len;
    out[2] = nz / len;
    out[3] = nw / len;
    return out;
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const theta = theta0 * t;
  const sinTheta = Math.sin(theta);
  const sinTheta0 = Math.sin(theta0);
  const s0 = Math.cos(theta) - (dot * sinTheta) / sinTheta0;
  const s1 = sinTheta / sinTheta0;
  out[0] = a[0] * s0 + bx * s1;
  out[1] = a[1] * s0 + by * s1;
  out[2] = a[2] * s0 + bz * s1;
  out[3] = a[3] * s0 + bw * s1;
  return out;
}

/** Rotate vector (vx, vy, vz) by unit quaternion q into out (zero allocations). */
export function quatRotateVecInto(
  q: Tuple4,
  vx: number,
  vy: number,
  vz: number,
  out: Tuple3,
): Tuple3 {
  const qx = q[0];
  const qy = q[1];
  const qz = q[2];
  const qw = q[3];
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy;
  out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz;
  out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  return out;
}

export function parseSeatId(seatId: string): { tableId: string; seatIndex: number } | null {
  const m = /^(T\d{2})-S(\d{2})$/.exec(seatId);
  if (!m) return null;
  return { tableId: m[1], seatIndex: Number(m[2]) };
}
