import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, deg, parseHallConfig, wrapPi } from '@vivaha/shared';
import * as THREE from 'three';
import {
  clampDt,
  distTuple3,
  forward,
  MAX_DT_SEC,
  pitchTo,
  quatFromLookInto,
  quatRotateVecInto,
  quatSlerpInto,
  rad,
  yawTo,
  type Tuple3,
  type Tuple4,
} from '../src/camera/math';
import { createFlight, sampleFlight } from '../src/camera/flight';
import { CameraRig } from '../src/camera/CameraRig';
import { getViewPose } from '../src/camera/presets';
import { EngineViewController } from '../src/engine/viewController';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('P3 smooth camera movement', () => {
  it('clamps frame dt to [0, 50 ms] (0.05 s)', () => {
    expect(clampDt(0)).toBe(0);
    expect(clampDt(-16)).toBe(0);
    expect(clampDt(Number.NaN)).toBe(0);
    expect(clampDt(16)).toBeCloseTo(0.016, 6);
    expect(clampDt(50)).toBeCloseTo(MAX_DT_SEC, 6);
    expect(clampDt(250)).toBeCloseTo(MAX_DT_SEC, 6);
    expect(clampDt(10_000)).toBeCloseTo(0.05, 6);
  });

  it('slerps orientation across the ±π antimeridian along the shortest arc without flipping', () => {
    const pos: Tuple3 = [0, 1.5, 0];
    const up: Tuple3 = [0, 1, 0];
    // +175 deg and -175 deg are only 10 deg apart across ±180 deg
    const dirA = forward(rad(175), 0);
    const dirB = forward(rad(-175), 0);
    const qA: Tuple4 = [0, 0, 0, 1];
    const qB: Tuple4 = [0, 0, 0, 1];
    quatFromLookInto(pos, [dirA.x * 10, 1.5 + dirA.y * 10, dirA.z * 10], up, qA);
    quatFromLookInto(pos, [dirB.x * 10, 1.5 + dirB.y * 10, dirB.z * 10], up, qB);

    const qMid: Tuple4 = [0, 0, 0, 1];
    const fwdMid: Tuple3 = [0, 0, -1];
    quatSlerpInto(qA, qB, 0.5, qMid);
    quatRotateVecInto(qMid, 0, 0, -1, fwdMid);

    const midYawDeg = Math.abs(deg(yawTo({ x: 0, y: 1.5, z: 0 }, { x: fwdMid[0], y: 1.5 + fwdMid[1], z: fwdMid[2] })));
    // Midpoint across ±180° must stay near 180°, never swing through 0°!
    expect(midYawDeg).toBeGreaterThan(179);

    for (let i = 0; i <= 10; i++) {
      const q: Tuple4 = [0, 0, 0, 1];
      const f: Tuple3 = [0, 0, -1];
      quatSlerpInto(qA, qB, i / 10, q);
      quatRotateVecInto(q, 0, 0, -1, f);
      expect(Number.isFinite(f[0]) && Number.isFinite(f[1]) && Number.isFinite(f[2])).toBe(true);
      const yDeg = Math.abs(deg(yawTo({ x: 0, y: 1.5, z: 0 }, { x: f[0], y: 1.5 + f[1], z: f[2] })));
      expect(yDeg).toBeGreaterThan(174.5);
    }
  });

  it('preserves exact pose and velocity direction on interrupted flight, ending with zero velocity', () => {
    const rig = new CameraRig(hallConfig, 'top');
    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    for (let i = 0; i < 20; i++) rig.update(1 / 60);

    const poseAtInterrupt = rig.getCurrentFrame();
    const velAtInterrupt = rig.getVelocity();
    const speedAtInterrupt = Math.hypot(velAtInterrupt[0], velAtInterrupt[1], velAtInterrupt[2]);
    expect(speedAtInterrupt).toBeGreaterThan(0.5);

    // Interrupt mid-flight with a new destination
    rig.dispatch({ type: 'OPEN_TABLE', tableId: 'T18' });
    const poseAtNewStart = rig.getCurrentFrame();
    expect(distTuple3(poseAtNewStart.position, poseAtInterrupt.position)).toBeLessThan(1e-5);

    // Step one small frame and confirm velocity direction continues forward (positive dot product)
    rig.update(1 / 60);
    const velAfter = rig.getVelocity();
    const dot =
      velAtInterrupt[0] * velAfter[0] +
      velAtInterrupt[1] * velAfter[1] +
      velAtInterrupt[2] * velAfter[2];
    expect(dot).toBeGreaterThan(0);

    // Let flight finish and check target accuracy & zero residual velocity
    const target = getViewPose({ view: 'table', tableId: 'T18' }, hallConfig, tables);
    for (let i = 0; i < 120; i++) rig.update(1 / 60);
    const endPose = rig.getCurrentFrame();
    expect(distTuple3(endPose.position, target.position)).toBeLessThan(0.01);
    expect(Math.hypot(...rig.getVelocity())).toBe(0);
  });

  it('ends flight with zero velocity and within 1 cm and 0.1 degrees without overshoot', () => {
    const start = getViewPose({ view: 'top' }, hallConfig, tables);
    const target = getViewPose({ view: 'seat', seatId: 'T05-S00' }, hallConfig, tables);
    const t05 = tables.find((t) => t.id === 'T05')!;
    const flight = createFlight(start, target, {
      kind: 'seat',
      config: hallConfig,
      tables,
      seatTable: t05,
      seatIndex: 0,
      startVel: [4, -2, 3],
    });

    const beforeEnd = sampleFlight(flight, 0.995);
    const end = sampleFlight(flight, 1);
    const endPosErr = distTuple3(end.position, target.position);
    expect(endPosErr).toBeLessThan(0.01);

    // Near-end velocity approaches zero (tiny move in final 0.5% of duration)
    expect(distTuple3(beforeEnd.position, end.position)).toBeLessThan(0.02);

    const endYaw = yawTo({ x: end.position[0], y: end.position[1], z: end.position[2] }, { x: end.target[0], y: end.target[1], z: end.target[2] });
    const tgtYaw = yawTo({ x: target.position[0], y: target.position[1], z: target.position[2] }, { x: target.target[0], y: target.target[1], z: target.target[2] });
    const endPitch = pitchTo({ x: end.position[0], y: end.position[1], z: end.position[2] }, { x: end.target[0], y: end.target[1], z: end.target[2] });
    const tgtPitch = pitchTo({ x: target.position[0], y: target.position[1], z: target.position[2] }, { x: target.target[0], y: target.target[1], z: target.target[2] });
    expect(Math.abs(deg(wrapPi(endYaw - tgtYaw)))).toBeLessThan(0.1);
    expect(Math.abs(deg(endPitch - tgtPitch))).toBeLessThan(0.1);
  });

  it('throttles seat telemetry to <= 10 Hz during drag and skips hover raycasts during flight', () => {
    const listeners = new Map<string, Array<(ev: unknown) => void>>();
    const fakeCanvas = {
      clientWidth: 1280,
      clientHeight: 720,
      style: {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      addEventListener: (k: string, fn: (ev: unknown) => void) => {
        const arr = listeners.get(k) ?? [];
        arr.push(fn);
        listeners.set(k, arr);
      },
      removeEventListener: (k: string, fn: (ev: unknown) => void) => {
        listeners.set(k, (listeners.get(k) ?? []).filter((f) => f !== fn));
      },
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
    } as unknown as HTMLCanvasElement;

    const emit = (k: string, ev: unknown): void => {
      for (const fn of listeners.get(k) ?? []) fn(ev);
    };

    let hoverCalls = 0;
    let telemetryCalls = 0;
    const ctrl = new EngineViewController(
      hallConfig,
      new THREE.Scene(),
      new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 200),
      fakeCanvas,
      {
        onHover: () => { hoverCalls++; },
        onSeatTelemetry: () => { telemetryCalls++; },
      },
      'top',
      false,
      null,
    );

    // Flight skips hover picking
    ctrl.flyToSeat('T05-S00', false);
    for (let i = 0; i < 60; i++) {
      emit('pointermove', { clientX: 600 + i, clientY: 360, timeStamp: i * 16.67, pointerType: 'mouse' });
      ctrl.update(1 / 60);
    }
    expect(hoverCalls).toBe(0);

    // Jump to Seat view and simulate 5 s of 60 Hz mouse drag
    ctrl.loadShareSeat('T05-S00', false);
    ctrl.update(1 / 60);
    telemetryCalls = 0;

    emit('pointerdown', { pointerId: 1, clientX: 640, clientY: 360, timeStamp: 0, pointerType: 'mouse' });
    for (let f = 1; f <= 300; f++) {
      const ts = f * (1000 / 60);
      emit('pointermove', {
        pointerId: 1,
        clientX: 640 + Math.sin(f * 0.08) * 180,
        clientY: 360 + Math.cos(f * 0.05) * 40,
        timeStamp: ts,
        pointerType: 'mouse',
      });
      ctrl.update(1 / 60);
    }
    emit('pointerup', { pointerId: 1, clientX: 640, clientY: 360, timeStamp: 5000, pointerType: 'mouse' });
    // Over 5 s, max 10 updates/sec => <= 50 calls (allow +1 edge sample)
    expect(telemetryCalls).toBeLessThanOrEqual(51);
    expect(telemetryCalls).toBeGreaterThanOrEqual(35);
    ctrl.dispose();
  });
});
