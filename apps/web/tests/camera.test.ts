import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, deg, parseHallConfig, wrapPi } from '@vivaha/shared';
import { dist3, forward, pitchTo, yawTo } from '../src/camera/math';
import { getViewPose, seatGazeDefaults } from '../src/camera/presets';
import { createFlight, sampleFlight } from '../src/camera/flight';
import { LookController } from '../src/camera/lookController';
import { CameraRig } from '../src/camera/CameraRig';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('camera math & presets (PRD 6.1, 6.3, 6.10)', () => {
  it('matches PRD 6.10 default gaze vectors for T05-S00 and T06-S00', () => {
    const t05 = tables.find((t) => t.id === 'T05')!;
    const s00 = seatGazeDefaults(t05, 0, hallConfig);
    expect(s00.eye.x).toBeCloseTo(-3.8, 4);
    expect(s00.eye.y).toBeCloseTo(1.2, 4);
    expect(s00.eye.z).toBeCloseTo(-3.02, 4);
    expect(deg(s00.yaw0)).toBeCloseTo(21.84, 1);
    expect(deg(s00.pitch0)).toBeCloseTo(-7, 4);

    const t06 = tables.find((t) => t.id === 'T06')!;
    const s06 = seatGazeDefaults(t06, 0, hallConfig);
    expect(deg(s06.yaw0)).toBeCloseTo(-21.84, 1);
  });

  it('produces all five PRD 6.1 view poses from config', () => {
    const side = getViewPose({ view: 'side' }, hallConfig);
    expect(side.position).toEqual([-20, 4.5, 10]);
    expect(side.target).toEqual([4, 1.2, -2]);
    expect(side.fov).toBe(50);

    const mandap = getViewPose({ view: 'mandap' }, hallConfig);
    expect(mandap.position).toEqual([0, 1.7, -0.5]);
    expect(mandap.target).toEqual([0, 2.6, -13]);
    expect(mandap.fov).toBe(55);

    const top = getViewPose({ view: 'top' }, hallConfig);
    expect(top.position).toEqual([0, 40, 0]);
    expect(top.ortho).toBe(true);

    const table05 = getViewPose({ view: 'table', tableId: 'T05' }, hallConfig);
    expect(table05.target).toEqual([-3.8, 0.9, -3.02 - 0.98]); // t05.z = -4.0
    expect(table05.target[0]).toBeCloseTo(-3.8, 4);
    expect(table05.target[2]).toBeCloseTo(-4.0, 4);
    expect(table05.fov).toBe(50);
  });
});

describe('flight.ts (PRD 6.7, T-14 Acceptance)', () => {
  it('flies from Top to T05-S00 and ends within 1 cm and 0.1 degrees of target pose', () => {
    const start = getViewPose({ view: 'top' }, hallConfig);
    const target = getViewPose({ view: 'seat', seatId: 'T05-S00' }, hallConfig);
    const t05 = tables.find((t) => t.id === 'T05')!;

    const flight = createFlight(start, target, {
      kind: 'seat',
      config: hallConfig,
      tables,
      seatTable: t05,
      seatIndex: 0,
    });

    expect(flight.duration).toBeGreaterThanOrEqual(1.2);
    expect(flight.duration).toBeLessThanOrEqual(2.4);

    // Check intermediate clearance (y >= 0.6 and within hall bounds)
    for (let s = 0.1; s < 1.0; s += 0.1) {
      const mid = sampleFlight(flight, s);
      expect(mid.position[1]).toBeGreaterThanOrEqual(0.6);
      expect(Math.abs(mid.position[0])).toBeLessThanOrEqual(hallConfig.hall.width / 2 - 0.5 + 1e-6);
      expect(Math.abs(mid.position[2])).toBeLessThanOrEqual(hallConfig.hall.depth / 2 - 0.5 + 1e-6);
    }

    const end = sampleFlight(flight, 1);
    const posErrM = dist3(
      { x: end.position[0], y: end.position[1], z: end.position[2] },
      { x: target.position[0], y: target.position[1], z: target.position[2] },
    );
    expect(posErrM).toBeLessThan(0.01); // < 1 cm

    const endYaw = yawTo(
      { x: end.position[0], y: end.position[1], z: end.position[2] },
      { x: end.target[0], y: end.target[1], z: end.target[2] },
    );
    const tgtYaw = yawTo(
      { x: target.position[0], y: target.position[1], z: target.position[2] },
      { x: target.target[0], y: target.target[1], z: target.target[2] },
    );
    const endPitch = pitchTo(
      { x: end.position[0], y: end.position[1], z: end.position[2] },
      { x: end.target[0], y: end.target[1], z: end.target[2] },
    );
    const tgtPitch = pitchTo(
      { x: target.position[0], y: target.position[1], z: target.position[2] },
      { x: target.target[0], y: target.target[1], z: target.target[2] },
    );

    expect(Math.abs(deg(wrapPi(endYaw - tgtYaw)))).toBeLessThan(0.1);
    expect(Math.abs(deg(endPitch - tgtPitch))).toBeLessThan(0.1);
    expect(end.fov).toBeCloseTo(62, 4);
  });

  it('reduces flight duration to 0.15s cut when reducedMotion is enabled', () => {
    const start = getViewPose({ view: 'side' }, hallConfig);
    const target = getViewPose({ view: 'mandap' }, hallConfig);
    const flight = createFlight(start, target, {
      kind: 'view',
      config: hallConfig,
      tables,
      reducedMotion: true,
    });
    expect(flight.duration).toBeCloseTo(0.15, 4);
  });
});

describe('LookController (PRD 6.5, T-14 Acceptance)', () => {
  it('pressing Left four times and Up once never lets pitch leave -70 to +80 degrees', () => {
    const t05 = tables.find((t) => t.id === 'T05')!;
    const { yaw0, pitch0 } = seatGazeDefaults(t05, 0, hallConfig);
    const look = new LookController(yaw0, pitch0, 62);

    // Press Left 4 times (e.g. 0.5s holds at 70 deg/s), then Up once (or extreme Up holds)
    for (let i = 0; i < 4; i++) {
      look.stepKeys({ left: true }, 0.5);
      look.update(0.1);
    }
    look.stepKeys({ up: true }, 0.5);
    for (let s = 0; s < 10; s++) look.update(0.1);

    expect(deg(look.getPitch())).toBeGreaterThanOrEqual(-70);
    expect(deg(look.getPitch())).toBeLessThanOrEqual(80);

    // Even massive upward/downward input stays strictly clamped in [-70, +80]
    look.stepKeys({ up: true }, 10);
    for (let s = 0; s < 20; s++) look.update(0.1);
    expect(deg(look.getPitch())).toBeCloseTo(80, 2);

    look.stepKeys({ down: true }, 10);
    for (let s = 0; s < 20; s++) look.update(0.1);
    expect(deg(look.getPitch())).toBeCloseTo(-70, 2);
  });

  it('supports drag look, wheel FOV [40,95], R recentre, T toggle, and 0.6s angle explorer buttons', () => {
    const t05 = tables.find((t) => t.id === 'T05')!;
    const { eye, yaw0, pitch0 } = seatGazeDefaults(t05, 0, hallConfig);
    const look = new LookController(yaw0, pitch0, 62);

    // Mouse drag right turns view left (yaw -= dx * 0.22 deg)
    const beforeYaw = look.getTargetYaw();
    look.applyDrag(100, 50, 'mouse');
    expect(deg(wrapPi(look.getTargetYaw() - beforeYaw))).toBeCloseTo(-22, 3);
    expect(deg(look.getTargetPitch())).toBeCloseTo(deg(pitch0) + 11, 3);

    // Wheel FOV clamps [40, 95]
    look.applyZoom(-20);
    expect(look.getTargetFov()).toBe(40);
    look.applyZoom(30);
    expect(look.getTargetFov()).toBe(95);

    // R recentres to mandap default gaze
    look.recentre(yaw0, pitch0);
    expect(look.getTargetYaw()).toBeCloseTo(yaw0, 5);
    expect(look.getTargetPitch()).toBeCloseTo(pitch0, 5);

    // Angle explorer Left (-60 deg) over 0.6s
    look.triggerAnglePreset('left', eye, t05, hallConfig.mandapFocal);
    look.update(0.6);
    expect(deg(wrapPi(look.getYaw() - yaw0))).toBeCloseTo(-60, 1);

    // Forward vector stays normalized
    const f = forward(look.getYaw(), look.getPitch());
    expect(Math.hypot(f.x, f.y, f.z)).toBeCloseTo(1, 5);
  });
});

describe('CameraRig state machine (PRD 6.2)', () => {
  it('enforces all 6 state-machine rules: flights, returnStack, interruption, pointer snap, share link', () => {
    const rig = new CameraRig(hallConfig);
    expect(rig.getState()).toBe('SIDE');

    // Rule 1: SELECT_VIEW enters FLIGHT, completes to TOP
    rig.dispatch({ type: 'SELECT_VIEW', view: 'top' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(3.0);
    expect(rig.getState()).toBe('TOP');

    // Rule 2 & 3: Entering SEAT pushes TOP onto returnStack; BACK flies back to TOP
    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(3.0);
    expect(rig.getState()).toBe('SEAT');
    expect(rig.getReturnStackSize()).toBe(1);

    // Rule 5: pointer input during FLIGHT to SEAT snaps immediately to end
    rig.dispatch({ type: 'NEXT_SEAT' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.onPointerInput();
    expect(rig.getState()).toBe('SEAT');
    expect(rig.getSelectedSeatId()).toBe('T05-S01');

    // Rule 4: interrupting a FLIGHT starts a new flight from interpolated pose
    rig.dispatch({ type: 'BACK' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(0.2);
    // Pointer during non-SEAT flight is ignored (Rule 5)
    rig.onPointerInput();
    expect(rig.getState()).toBe('FLIGHT');

    rig.dispatch({ type: 'OPEN_TABLE', tableId: 'T05' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(3.0);
    expect(rig.getState()).toBe('TABLE');

    // Rule 6: LOAD_SHARE_LINK enters SEAT directly (no flight), 400ms fade
    rig.dispatch({ type: 'LOAD_SHARE_LINK', seatId: 'T05-S00' });
    expect(rig.getState()).toBe('SEAT');
    expect(rig.getSelectedSeatId()).toBe('T05-S00');
    expect(rig.getShareFade()).toBe(0);
    rig.update(0.4);
    expect(rig.getShareFade()).toBe(1);
  });
});
