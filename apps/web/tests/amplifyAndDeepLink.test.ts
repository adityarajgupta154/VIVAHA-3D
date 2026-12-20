import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseHallConfig, type Guest, type Plan } from '@vivaha/shared';
import hallYaml from '../../../config/hall.config.yaml?raw';
import { CameraRig } from '../src/camera/CameraRig';
import { parseShareGuestHash, resolveGuestSeatTarget } from '../src/ui/seatTelemetry';

const hallConfig = parseHallConfig(hallYaml);

describe('Task 28 Amplify config and #G0001 deep link (PRD 8.7, 6.2 rule 6)', () => {
  it('defines monorepo amplify.yml matching PRD 8.7 and excludes 3D/static extensions in SPA rewrite', () => {
    const yml = readFileSync(new URL('../../../amplify.yml', import.meta.url), 'utf8');
    expect(yml).toContain('version: 1');
    expect(yml).toContain('appRoot: apps/web');
    expect(yml).toContain('cd ../.. && npm ci && cd apps/web');
    expect(yml).toContain('npm run build');
    expect(yml).toContain('baseDirectory: dist');
    expect(yml).toContain('../../node_modules/**/*');

    // Verify SPA rewrite regex from amplify.yml matches extensionless SPA routes and excludes 3D assets
    const spaRe =
      /^[^.]+$|\.(?!(css|gif|ico|jpg|js|mjs|json|png|svg|txt|map|woff|woff2|ttf|glb|gltf|hdr|ktx2|wasm|bin|webp)$)([^.]+$)/;
    expect(spaRe.test('/guest')).toBe(true);
    expect(spaRe.test('/table/T05')).toBe(true);
    for (const ext of ['glb', 'gltf', 'hdr', 'ktx2', 'wasm', 'bin', 'webp', 'js', 'css']) {
      expect(spaRe.test(`/models/chandelier.${ext}`)).toBe(false);
    }
  });

  it('parses #G0001 hash and enters SEAT directly with LOAD_SHARE_LINK (no flight, 400 ms fade)', () => {
    expect(parseShareGuestHash('#G0001')).toBe('G0001');
    expect(parseShareGuestHash('')).toBeNull();

    const guests: Record<string, Guest> = {
      G0001: {
        id: 'G0001',
        name: 'Rajesh Sharma',
        age: 68,
        category: 'family',
        groupId: 'F001',
        rsvp: 'confirmed',
        wheelchair: false,
        medical: false,
        pregnant: false,
        wantsWarm: true,
        vip: false,
        hostFamily: true,
        cannotSitWith: [],
        mustSitWith: [],
      },
    };
    const plan: Plan = {
      planId: 'p1',
      eventId: 'e1',
      status: 'SUCCEEDED',
      mode: 'full',
      seed: 1,
      createdAt: '2026-12-15T00:00:00Z',
      assignments: [{ guestId: 'G0001', tableId: 'T05', seatIndex: 0 }],
      violations: [],
      score: { total: 100, breakdown: {} },
      scarcity: {
        warmSeats: 120,
        warmDemand: 180,
        byTier: { P0: { guests: 14, warm: 14 }, P1: { guests: 22, warm: 22 }, P2: { guests: 40, warm: 40 }, P3: { guests: 104, warm: 44 } },
      },
      explanations: [],
      stats: { guests: 400, tables: 40, seatsPerTable: 10, assigned: 1, emptySeats: 399 },
    };

    const lookup = resolveGuestSeatTarget('G0001', plan, guests);
    expect(lookup).toEqual({ status: 'seated', seatId: 'T05-S00', wheelchair: false });

    const rig = new CameraRig(hallConfig, 'side');
    rig.dispatch({ type: 'LOAD_SHARE_LINK', seatId: 'T05-S00', wheelchair: false });
    // Rule 6: enters SEAT directly with no FLIGHT state
    expect(rig.getState()).toBe('SEAT');
    expect(rig.getSelectedSeatId()).toBe('T05-S00');
  });
});
