import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTables, parseHallConfig, seatPos } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { buildFurnishings } from '../src/engine/hall/buildFurnishings';
import { OverlayBar } from '../src/ui/OverlayBar';
import { SeatHud } from '../src/ui/SeatHud';
import { GuestsTab } from '../src/ui/GuestsTab';
import { CanvasOverlays } from '../src/ui/CanvasOverlays';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);
const t05 = tables.find((t) => t.id === 'T05')!;

describe('P4 seat HUD, overlay bar, left panel, and adjacent chair clipping', () => {
  it('keeps OverlayBar anchored at the bottom even in Seat view', () => {
    const html = renderToStaticMarkup(
      createElement(OverlayBar, {
        view: 'seat',
        overlays: { winter: false, zones: true, conflicts: true, moved: true, cone: true },
        onToggle: () => {},
      }),
    );
    expect(html).toContain('bottom-');
    expect(html).not.toContain('top-16');
  });

  it('pushes seat chip below ViewPills when canvasWidth < 1100 and keeps top-centre >= 1100', () => {
    const base = {
      config: hallConfig,
      tables,
      table: t05,
      seatIndex: 0,
      seatId: 'T05-S00',
      plan: null,
      guestsById: {},
      telemetry: null,
      showCone: true,
      showHint: true,
      onDismissHint: () => {},
      onAnglePreset: () => {},
      onDpadHold: () => {},
      onRecentre: () => {},
      onStepSeat: () => {},
      onBack: () => {},
    };

    const narrow = renderToStaticMarkup(createElement(SeatHud, { ...base, canvasWidth: 960 }));
    const wide = renderToStaticMarkup(createElement(SeatHud, { ...base, canvasWidth: 1600 }));
    expect(narrow).toContain('pt-[64px]');
    expect(wide).not.toContain('pt-[64px]');
    // Round 44px D-pad buttons without enclosing box card, plus 40px round seat switcher & ghost Back
    expect(narrow).toContain('h-[44px] w-[44px] touch-none select-none items-center justify-center rounded-full border border-line bg-surface/90');
    expect(narrow).toContain('h-[36px] w-[36px]');
    expect(narrow).toContain('h-[40px] w-[40px]');
    expect(narrow).not.toContain('bg-brown px-4 text-[14px] font-semibold text-white');
  });

  it('stacks the Seat view quality badge cleanly under the Quality selector inside CanvasOverlays', () => {
    const html = renderToStaticMarkup(
      createElement(CanvasOverlays, {
        hallConfig,
        tables,
        view: 'seat',
        quality: 'high',
        overlays: { winter: false, zones: true, conflicts: true, moved: true, cone: true },
        renderPlan: null,
        guestsById: {},
        selectedTableId: 'T05',
        selectedSeatId: 'T05-S00',
        activeTable: t05,
        activeSeatTable: t05,
        parsedSeat: { tableId: 'T05', seatIndex: 0 },
        isWheelchairSeat: false,
        topProjection: null,
        telemetry: null,
        hover: null,
        shareGuestId: null,
        hintDismissed: true,
        toast: null,
        canvasWidth: 960,
        onDismissHint: () => {},
        onDismissToast: () => {},
        onAnnounce: () => {},
        onAnglePreset: () => {},
        onDpadHold: () => {},
        onRecentre: () => {},
        onStepSeat: () => {},
        onBack: () => {},
      }),
    );
    expect(html).toContain('flex-col items-end gap-2');
    expect(html).toContain('Quality preset');
    expect(html).toContain('Front, 90');
  });

  it('renders GuestsTab with table-fixed, labeled Actions column, and non-cramped 2-column filters', () => {
    const html = renderToStaticMarkup(
      createElement(GuestsTab, {
        guests: {
          G0001: {
            id: 'G0001', name: 'Ashok Bansal', age: 62, category: 'relatives', groupId: 'F01',
            rsvp: 'confirmed', wheelchair: false, medical: false, pregnant: false, wantsWarm: true,
            vip: false, hostFamily: false, cannotSitWith: [], mustSitWith: [],
          },
        },
        plan: null,
        movedGuestIds: [],
        selectedSeatId: null,
        invalidImportRows: [],
        onOpenGuest: () => {},
        onAddGuest: () => {},
        onEditGuest: () => {},
        onDeleteGuest: () => {},
        onImportCsvText: () => {},
        onLoadDemo: () => {},
      }),
    );
    expect(html).toContain('table-fixed');
    expect(html).toContain('>Actions</th>');
    expect(html).toContain('grid-cols-2');
    expect(html).toContain('col-span-2');
  });

  it('renders lower chair back for ±1 adjacent seats inside 0.8 m camera radius', () => {
    const furn = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    furn.setHiddenSeat('T05-S00');

    // Move camera directly onto T05-S00 seat position — both S09 and S01 are ~0.71m away (<= 0.8m)
    const s0 = seatPos(t05, 0, hallConfig);
    furn.updateNearCamera(new THREE.Vector3(s0.x, 1.2, s0.z));

    const fullChairs = furn.group.getObjectByName('chair-body') as THREE.InstancedMesh;
    const lowerChairs = furn.group.getObjectByName('chair-body-lower') as THREE.InstancedMesh;
    expect(lowerChairs.count).toBe(2);
    expect(fullChairs.count).toBe(397);

    // Moving camera far away restores the 2 adjacent chairs to full height (399 full, 0 lower)
    furn.updateNearCamera(new THREE.Vector3(20, 5, 20));
    expect(lowerChairs.count).toBe(0);
    expect(fullChairs.count).toBe(399);

    // Exiting seat view restores all 400 full chairs
    furn.setHiddenSeat(null);
    expect(fullChairs.count).toBe(400);
    furn.dispose();
  });
});
