import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { buildTables, parseHallConfig } from '@vivaha/shared';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/camera/CameraRig';
import { preloadHallAssets, type AssetLoadProgress } from '../src/engine/assetPreloader';
import { assembleHallScene } from '../src/engine/hall/assembleScene';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { defaultQualityForViewport } from '../src/state/store';
import { OrganizerWorkspace } from '../src/ui/OrganizerWorkspace';
import { LoadingSplash } from '../src/ui/LoadingSplash';
import { SeatHud } from '../src/ui/SeatHud';
import { SvgTopFallback } from '../src/ui/SvgTopFallback';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);

function measureSceneBudgets(presetName: 'high' | 'low'): { drawCalls: number; triangles: number } {
  const scene = new THREE.Scene();
  const assembled = assembleHallScene(scene, hallConfig, QUALITY_PRESETS[presetName], null);
  let drawCalls = 0;
  let triangles = 0;

  assembled.group.traverse((obj) => {
    if (!obj.visible) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const inst = obj as THREE.InstancedMesh;
      if (inst.count <= 0) return;
      drawCalls += 1;
      const geo = inst.geometry;
      const triPerInst = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
      triangles += Math.round(triPerInst * inst.count);
      return;
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      drawCalls += 1;
      const geo = mesh.geometry;
      const tri = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
      triangles += Math.round(tri);
    }
  });

  assembled.dispose();
  return { drawCalls, triangles };
}

describe('Task 34 (T-27): loading splash, performance budgets, mobile, accessibility, SVG fallback', () => {
  it('streams byte-counting progress and renders the branded loading splash', async () => {
    const chunkA = new Uint8Array(1024);
    const chunkB = new Uint8Array(512);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunkA);
        controller.enqueue(chunkB);
        controller.close();
      },
    });
    const fakeFetch: typeof fetch = async () =>
      new Response(stream, { headers: { 'Content-Length': '1536' } });

    const events: AssetLoadProgress[] = [];
    const final = await preloadHallAssets(['/textures/carpet.png'], (p) => events.push(p), fakeFetch);
    expect(final.done).toBe(true);
    expect(final.loadedBytes).toBe(1536);
    expect(final.totalBytes).toBe(1536);
    expect(final.percent).toBe(100);
    expect(events.some((e) => e.loadedBytes > 0 && e.percent <= 100)).toBe(true);

    const splashHtml = renderToStaticMarkup(
      createElement(LoadingSplash, { visible: true, progress: final }),
    );
    expect(splashHtml).toContain('role="status"');
    expect(splashHtml).toContain('Preparing banquet hall');
    expect(splashHtml).toContain('role="progressbar"');
    expect(splashHtml).toContain('2 KB of 2 KB');
  });

  it('meets PRD 5.6 and 12.3 draw call, triangle, and Low-preset flight frame time budgets', () => {
    const high = measureSceneBudgets('high');
    const low = measureSceneBudgets('low');
    // Log measured numbers so T-27 acceptance output carries real scene counts
    console.info(
      `[T-27 PERF] High: ${high.drawCalls} drawCalls, ${high.triangles} tris | Low: ${low.drawCalls} drawCalls, ${low.triangles} tris`,
    );

    expect(high.drawCalls).toBeLessThanOrEqual(250);
    expect(low.drawCalls).toBeLessThanOrEqual(150);
    expect(high.triangles).toBeLessThanOrEqual(1_500_000);
    expect(low.triangles).toBeLessThanOrEqual(500_000);

    const rig = new CameraRig(hallConfig, 'top');
    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    const frameTimesMs: number[] = [];
    for (let i = 0; i < 160; i += 1) {
      const t0 = performance.now();
      rig.update(1 / 60);
      frameTimesMs.push(performance.now() - t0);
    }
    const maxFrameMs = Math.max(...frameTimesMs);
    console.info(`[T-27 FLIGHT] maxStepMs=${maxFrameMs.toFixed(3)}ms (< 50ms target)`);
    expect(maxFrameMs).toBeLessThan(50);
  });

  it('uses Low quality on mobile viewports, keeps 44px touch targets, and shows D-pad in Seat view', () => {
    expect(defaultQualityForViewport(390)).toBe('low');
    expect(defaultQualityForViewport(767)).toBe('low');
    expect(defaultQualityForViewport(768)).toBe('high');
    expect(defaultQualityForViewport(1280)).toBe('high');

    const tables = buildTables(hallConfig);
    const hudHtml = renderToStaticMarkup(
      createElement(SeatHud, {
        config: hallConfig,
        tables,
        table: tables[4],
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
      }),
    );
    expect(hudHtml).toContain('aria-label="Turn left"');
    expect(hudHtml).toContain('aria-label="Turn right"');
    expect(hudHtml).toContain('h-[44px] w-[44px]');
    expect(hudHtml).toContain('min-h-[44px]');
  });

  it('renders interactive 2D SVG Top view fallback and keyboard-accessible workspace landmarks', () => {
    const tables = buildTables(hallConfig);
    const svgHtml = renderToStaticMarkup(
      createElement(SvgTopFallback, {
        config: hallConfig,
        tables,
        plan: null,
        guestsById: {},
        overlays: { zones: true, winter: false, conflicts: true, moved: true, cone: true },
        selectedTableId: 'T05',
        selectedSeatId: 'T05-S00',
        movedGuestIds: [],
        onSelectTable: () => {},
        onSelectSeat: () => {},
      }),
    );
    expect(svgHtml).toContain('2D floor plan fallback');
    expect(svgHtml).toContain('Mandap (Stage)');
    expect(svgHtml).toContain('Select T05');
    expect(svgHtml).toContain('Select T40');
    expect(svgHtml).toContain('aria-label="Select T05 seat 1"');

    const workspaceHtml = renderToStaticMarkup(createElement(OrganizerWorkspace));
    expect(workspaceHtml).toContain('tabindex="0"');
    expect(workspaceHtml).toContain('aria-label="3D banquet hall canvas"');
    expect(workspaceHtml).toContain('role="status"');
    expect(workspaceHtml).toContain('aria-live="polite"');
    expect(workspaceHtml).toContain('Solve seating');

    // Reduced motion cuts flights cleanly within 150ms (PRD 9.8, DESIGN 6)
    const rig = new CameraRig(hallConfig, 'top');
    rig.setReducedMotion(true);
    rig.dispatch({ type: 'OPEN_SEAT', seatId: 'T05-S00' });
    rig.update(0.16);
    expect(rig.getState()).toBe('SEAT');
  });
});
