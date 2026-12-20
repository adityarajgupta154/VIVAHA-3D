import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildTables,
  clamp,
  deg,
  eyePos,
  parseHallConfig,
  pitchTo,
  viewScore,
  yawTo,
} from '@vivaha/shared';
import { CameraRig } from '../src/camera/CameraRig';
import { distTuple3, effectiveVerticalFov } from '../src/camera/math';
import { getViewPose, seatGazeDefaults } from '../src/camera/presets';
import type { Plan } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { buildFurnishings } from '../src/engine/hall/buildFurnishings';
import { handleSeatKeyShortcut, triggerSeatAnglePreset } from '../src/engine/seatInputHelper';
import { computeBearingLine, parseShareGuestHash, resolveGuestSeatTarget } from '../src/ui/seatTelemetry';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('PRD 6.10 test vectors & acceptance (a)-(d) (T-16)', () => {
  it('(d) matches all four PRD 6.10 vectors (T05-S00, T05-S05, T06-S00, T40-S00)', () => {
    const t05 = tables.find((t) => t.id === 'T05')!;
    const t06 = tables.find((t) => t.id === 'T06')!;
    const t40 = tables.find((t) => t.id === 'T40')!;

    // T05-S00
    const e05_0 = eyePos(t05, 0, hallConfig);
    expect(e05_0.x).toBeCloseTo(-3.8, 2);
    expect(e05_0.y).toBeCloseTo(1.2, 2);
    expect(e05_0.z).toBeCloseTo(-3.02, 2);
    expect(deg(yawTo(e05_0, hallConfig.mandapFocal))).toBeCloseTo(21.84, 1);
    expect(deg(pitchTo(e05_0, hallConfig.mandapFocal))).toBeCloseTo(4.5, 1);
    const v05_0 = viewScore(t05, 0, hallConfig);
    expect(v05_0.band).toBe('Front');
    expect(v05_0.score).toBeGreaterThanOrEqual(89.4);
    expect(v05_0.score).toBeLessThanOrEqual(90.4);

    // T05-S05
    const e05_5 = eyePos(t05, 5, hallConfig);
    expect(e05_5.z).toBeCloseTo(-4.98, 2);
    const v05_5 = viewScore(t05, 5, hallConfig);
    expect(v05_5.band).toBe('Back-turned');
    expect(v05_5.score).toBeGreaterThanOrEqual(46.8);
    expect(v05_5.score).toBeLessThanOrEqual(47.8);

    // T06-S00
    const e06_0 = eyePos(t06, 0, hallConfig);
    expect(deg(yawTo(e06_0, hallConfig.mandapFocal))).toBeCloseTo(-21.84, 1);

    // T40-S00
    const e40_0 = eyePos(t40, 0, hallConfig);
    expect(e40_0.x).toBeCloseTo(18.2, 2);
    expect(e40_0.z).toBeCloseTo(9.58, 2);
    expect(deg(yawTo(e40_0, hallConfig.mandapFocal))).toBeCloseTo(-39.5, 1);
    const horizDist = Math.hypot(
      hallConfig.mandapFocal.x - e40_0.x,
      hallConfig.mandapFocal.z - e40_0.z,
    );
    expect(horizDist).toBeCloseTo(28.6, 1);
    const d3d = Math.hypot(
      hallConfig.mandapFocal.x - e40_0.x,
      hallConfig.mandapFocal.y - e40_0.y,
      hallConfig.mandapFocal.z - e40_0.z,
    );
    expect(clamp(1 - (d3d - 6) / 30, 0, 1)).toBeCloseTo(0.25, 1);
  });

  it('(a) & (c) clicking T05-S00 in Top ends in Seat view with default gaze within 2.5s; Esc returns within 0.1m', () => {
    const rig = new CameraRig(hallConfig, 'top');
    const topPos = rig.getCurrentFrame().position;

    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(2.5);
    expect(rig.getState()).toBe('SEAT');

    const t05 = tables.find((t) => t.id === 'T05')!;
    const defaults = seatGazeDefaults(t05, 0, hallConfig);
    const frame = rig.getCurrentFrame();
    expect(distTuple3(frame.position, [defaults.eye.x, defaults.eye.y, defaults.eye.z])).toBeLessThan(0.01);
    expect(rig.getLookController()?.getYaw()).toBeCloseTo(defaults.yaw0, 4);
    expect(rig.getLookController()?.getPitch()).toBeCloseTo(defaults.pitch0, 4);

    // Esc returns to TOP pose within 0.1m
    rig.dispatch({ type: 'BACK' });
    rig.update(1.5);
    expect(rig.getState()).toBe('TOP');
    expect(distTuple3(rig.getCurrentFrame().position, topPos)).toBeLessThan(0.1);
  });

  it('(b) pressing Left 4 times and Up once keeps pitch inside [-70, +80] and formats bearing line', () => {
    const t05 = tables.find((t) => t.id === 'T05')!;
    const rig = new CameraRig(hallConfig, 'side');
    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    rig.update(2.5);

    const look = rig.getLookController()!;
    for (let i = 0; i < 4; i++) {
      look.stepKeys({ left: true }, 0.3);
      rig.update(0.1);
    }
    look.stepKeys({ up: true }, 0.4);
    rig.update(0.2);

    const pitchDeg = deg(look.getPitch());
    expect(pitchDeg).toBeGreaterThanOrEqual(-70);
    expect(pitchDeg).toBeLessThanOrEqual(80);

    const { eye } = seatGazeDefaults(t05, 0, hallConfig);
    expect(computeBearingLine(eye, hallConfig.mandapFocal)).toBe(
      'Mandap 10.2 m, 22 degrees right, 5 degrees up',
    );
  });
});

describe('PRD 6.4 & 6.9 edge cases: wheelchair height, portrait FOV, chair back hiding', () => {
  it('uses 1.15m eye height for wheelchair seats and clamps portrait phone vertical FOV up to 85 deg', () => {
    const poseWc = getViewPose({ view: 'seat', seatId: 'T05-S02', wheelchair: true }, hallConfig);
    expect(poseWc.position[1]).toBeCloseTo(1.15, 4);

    // Desktop landscape keeps base 62 deg FOV
    expect(effectiveVerticalFov(62, 16 / 9)).toBe(62);
    // Tablet/portrait keeps horizontal FOV >= 60 deg
    const v75 = effectiveVerticalFov(62, 0.75);
    expect(v75).toBeGreaterThan(62);
    expect(v75).toBeLessThanOrEqual(85);
    const h75 = 2 * Math.atan(Math.tan((v75 * Math.PI) / 360) * 0.75);
    expect(deg(h75)).toBeCloseTo(60, 1);

    // Tall phone portrait caps cleanly at 85 deg vertical FOV
    expect(effectiveVerticalFov(62, 390 / 844)).toBe(85);
  });

  it('hides the seated guest own chair mesh in Seat view and restores all 400 on exit', () => {
    const furn = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    expect((furn.group.getObjectByName('chair-body') as THREE.InstancedMesh).count).toBe(400);

    furn.setHiddenSeat('T05-S00');
    expect((furn.group.getObjectByName('chair-body') as THREE.InstancedMesh).count).toBe(399);
    expect((furn.group.getObjectByName('chair-bow') as THREE.InstancedMesh).count).toBe(399);

    furn.setHiddenSeat(null);
    expect((furn.group.getObjectByName('chair-body') as THREE.InstancedMesh).count).toBe(400);

    furn.dispose();
  });

  it('resolves share links and unseated guests cleanly, entering wheelchair seat via LOAD_SHARE_LINK', () => {
    expect(parseShareGuestHash('#G0042')).toBe('G0042');
    expect(parseShareGuestHash('#other')).toBeNull();
    expect(resolveGuestSeatTarget('G0042', null, {})).toEqual({ status: 'loading' });

    const minimalPlan: Plan = {
      planId: 'p1',
      eventId: 'ev1',
      status: 'SUCCEEDED',
      mode: 'full',
      seed: 1,
      createdAt: '2026-12-17T08:00:00Z',
      score: { total: 100, breakdown: { warmth: 1, view: 1 } },
      scarcity: {
        warmSeats: 120,
        warmDemand: 1,
        byTier: {
          P0: { guests: 1, warm: 1 },
          P1: { guests: 0, warm: 0 },
          P2: { guests: 0, warm: 0 },
          P3: { guests: 0, warm: 0 },
        },
      },
      assignments: [{ guestId: 'G0042', tableId: 'T05', seatIndex: 2 }],
      explanations: [],
      violations: [],
      stats: { guests: 1, tables: 40, seatsPerTable: 10, assigned: 1, emptySeats: 399 },
    };

    const wcGuests = {
      G0042: {
        id: 'G0042', name: 'Asha', age: 74, category: 'family' as const, groupId: 'F01',
        rsvp: 'confirmed' as const, wheelchair: true, medical: false, pregnant: false,
        wantsWarm: true, vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [],
      },
    };

    expect(resolveGuestSeatTarget('G0042', minimalPlan, wcGuests)).toEqual({
      status: 'seated',
      seatId: 'T05-S02',
      wheelchair: true,
    });
    expect(resolveGuestSeatTarget('G9999', minimalPlan, wcGuests)).toEqual({ status: 'unseated' });

    const rig = new CameraRig(hallConfig, 'side');
    rig.dispatch({ type: 'LOAD_SHARE_LINK', seatId: 'T05-S02', wheelchair: true });
    rig.update(0.5);
    expect(rig.getState()).toBe('SEAT');
    expect(rig.getCurrentFrame().position[1]).toBeCloseTo(1.15, 4);

    // Angle presets & R recentre
    const yaw0 = rig.getLookController()!.getYaw();
    triggerSeatAnglePreset('behind', rig, tables, hallConfig, true);
    rig.update(0.25);
    expect(Math.abs(rig.getLookController()!.getYaw() - yaw0)).toBeGreaterThan(2.5);
    expect(handleSeatKeyShortcut('r', 'KeyR', rig, tables, hallConfig)).toBe(true);
    rig.update(1.0);
    expect(rig.getLookController()!.getYaw()).toBeCloseTo(yaw0, 2);
  });
});
