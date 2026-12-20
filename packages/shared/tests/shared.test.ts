import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTables,
  deg,
  eyePos,
  forward,
  parseHallConfig,
  parseWeights,
  pitchTo,
  seatFacingYaw,
  seatPos,
  turnAngle,
  viewBand,
  viewScore,
  warmth,
  wrapPi,
  yawTo,
} from '../src/index';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const weightsYaml = readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8');

const hall = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);
const tables = buildTables(hall);

const getTable = (id: string) => {
  const t = tables.find((tbl) => tbl.id === id);
  if (!t) throw new Error(`Missing table ${id}`);
  return t;
};

describe('config loader', () => {
  it('loads hall.config.yaml and weights.yaml', () => {
    expect(hall.hall).toEqual({ width: 42, depth: 30, height: 8.5 });
    expect(hall.mandapFocal).toEqual({ x: 0, y: 2.0, z: -12.5 });
    expect(hall.heaters).toHaveLength(12);
    expect(hall.doors).toHaveLength(3);
    expect(hall.occluders).toHaveLength(6);
    expect(weights.warmth).toEqual({ P0: 100, P1: 60, P2: 25, P3: 15 });
    expect(weights.annealing.iterations).toBe(150000);
  });
});

describe('table layout (PRD 5.2)', () => {
  it('generates T01 to T40 at exact PRD 5.2 coordinates and zones', () => {
    expect(tables).toHaveLength(40);
    expect(getTable('T01')).toMatchObject({ x: -18.2, z: -4.0, zone: 'family', accessible: false, wheelchairSeats: [] });
    expect(getTable('T05')).toMatchObject({ x: -3.8, z: -4.0, zone: 'family', accessible: true, wheelchairSeats: [2, 3] });
    expect(getTable('T06')).toMatchObject({ x: 3.8, z: -4.0, zone: 'friends', accessible: true, wheelchairSeats: [7, 8] });
    expect(getTable('T21')).toMatchObject({ x: -18.2, z: 4.4, zone: 'relatives', accessible: false });
    expect(getTable('T36')).toMatchObject({ x: 3.8, z: 8.6, zone: 'vip', accessible: true, wheelchairSeats: [7, 8] });
    expect(getTable('T40')).toMatchObject({ x: 18.2, z: 8.6, zone: 'vip', accessible: false });
    expect(tables.filter((t) => t.accessible).map((t) => t.id)).toEqual([
      'T05', 'T06', 'T15', 'T16', 'T25', 'T26', 'T35', 'T36',
    ]);
  });
});

describe('seat geometry & math (PRD 5.3, 6.3)', () => {
  it('places seat 0 toward entrance and facing -Z', () => {
    const t05 = getTable('T05');
    expect(seatPos(t05, 0, hall)).toEqual({ x: -3.8, y: 0, z: -4.0 + 1.15 });
    expect(seatFacingYaw(0, hall.tables.seatsPerTable)).toBeCloseTo(0, 6);
    expect(forward(0, 0)).toEqual({ x: 0, y: 0, z: -1 });
    expect(wrapPi(3 * Math.PI)).toBeCloseTo(Math.PI, 6);
  });
});

describe('PRD 6.10 test vectors', () => {
  it('T05-S00', () => {
    const t05 = getTable('T05');
    const eye = eyePos(t05, 0, hall);
    expect(eye.x).toBeCloseTo(-3.8, 2);
    expect(eye.y).toBeCloseTo(1.2, 2);
    expect(eye.z).toBeCloseTo(-3.02, 2);

    const yaw0 = yawTo(eye, hall.mandapFocal);
    const pitch = pitchTo(eye, hall.mandapFocal);
    const dist = Math.hypot(
      hall.mandapFocal.x - eye.x,
      hall.mandapFocal.y - eye.y,
      hall.mandapFocal.z - eye.z,
    );
    const alpha = turnAngle(t05, 0, hall);
    const score = viewScore(t05, 0, hall);

    expect(deg(yaw0)).toBeCloseTo(21.84, 1);
    expect(deg(pitch)).toBeCloseTo(4.5, 1);
    expect(dist).toBeCloseTo(10.25, 1);
    expect(deg(alpha)).toBeCloseTo(21.8, 1);
    expect(viewBand(alpha)).toBe('Front');
    expect(score.score).toBeGreaterThanOrEqual(89.4);
    expect(score.score).toBeLessThanOrEqual(90.4);
  });

  it('T05-S05', () => {
    const t05 = getTable('T05');
    const eye = eyePos(t05, 5, hall);
    expect(eye.x).toBeCloseTo(-3.8, 2);
    expect(eye.y).toBeCloseTo(1.2, 2);
    expect(eye.z).toBeCloseTo(-4.98, 2);

    const yaw = yawTo(eye, hall.mandapFocal);
    const facing = seatFacingYaw(5, hall.tables.seatsPerTable);
    const alpha = turnAngle(t05, 5, hall);
    const score = viewScore(t05, 5, hall);

    expect(deg(yaw)).toBeCloseTo(26.8, 1);
    expect(deg(facing)).toBeCloseTo(-180, 1);
    expect(deg(alpha)).toBeCloseTo(-153.2, 1);
    expect(viewBand(alpha)).toBe('Back-turned');
    expect(score.score).toBeGreaterThanOrEqual(46.8);
    expect(score.score).toBeLessThanOrEqual(47.8);
  });

  it('T06-S00', () => {
    const t06 = getTable('T06');
    const eye = eyePos(t06, 0, hall);
    expect(eye.x).toBeCloseTo(3.8, 2);
    expect(eye.y).toBeCloseTo(1.2, 2);
    expect(eye.z).toBeCloseTo(-3.02, 2);
    expect(deg(yawTo(eye, hall.mandapFocal))).toBeCloseTo(-21.84, 1);
  });

  it('T40-S00', () => {
    const t40 = getTable('T40');
    const eye = eyePos(t40, 0, hall);
    expect(eye.x).toBeCloseTo(18.2, 2);
    expect(eye.y).toBeCloseTo(1.2, 2);
    expect(eye.z).toBeCloseTo(9.58, 2);

    const yaw0 = yawTo(eye, hall.mandapFocal);
    const hDist = Math.hypot(hall.mandapFocal.x - eye.x, hall.mandapFocal.z - eye.z);
    const score = viewScore(t40, 0, hall);

    expect(deg(yaw0)).toBeCloseTo(-39.5, 1);
    expect(hDist).toBeCloseTo(28.6, 1);
    expect(score.distScore).toBeCloseTo(0.25, 2);
  });
});

describe('warmth model & calibration (PRD 5.7, 10.2)', () => {
  it('computes warmth in [0, 1] and calibrates 10 to 14 warm tables', () => {
    const warmCount = tables.filter((t) => warmth(t, hall) >= hall.warmth.warmThreshold).length;
    expect(warmCount).toBeGreaterThanOrEqual(10);
    expect(warmCount).toBeLessThanOrEqual(14);
  });
});
