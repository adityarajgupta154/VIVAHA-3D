import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTables, parseHallConfig, warmth } from '@vivaha/shared';
import {
  buildWinterOverlay,
  computeHeatMapTextureData,
} from '../src/engine/overlays/winterOverlay';
import { TopOverlay } from '../src/ui/TopOverlay';
import { projectTopView } from '../src/engine/topProjection';
import { WinterKey } from '../src/ui/WinterKey';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('Winter overlay (PRD 5.7, 9.7, 9.8, 12.5, T-18)', () => {
  it('verifies shared warmth() finds 10 to 14 warm tables matching hall.config.yaml', () => {
    const warmTables = tables.filter((t) => warmth(t, hallConfig) >= hallConfig.warmth.warmThreshold);
    expect(warmTables.length).toBeGreaterThanOrEqual(10);
    expect(warmTables.length).toBeLessThanOrEqual(14);
    for (const t of tables) {
      expect(t.warmth).toBeCloseTo(warmth(t, hallConfig), 6);
    }
  });

  it('builds 12 orange-glow heaters, 64x40 cold-to-warm DataTexture at y=0.02, and 3 door chevron flows', () => {
    const data = computeHeatMapTextureData(hallConfig);
    expect(data.width).toBe(64);
    expect(data.height).toBe(40);
    expect(data.pixels).toHaveLength(64 * 40 * 4);

    // Near main door (0, +15 -> row 0, col 32) should be colder (more blue channel than red)
    const doorOffset = (0 * 64 + 32) * 4;
    expect(data.pixels[doorOffset + 2]).toBeGreaterThan(data.pixels[doorOffset]);

    // Near stage-front heater (+7, -8.4 -> col ~42, row ~31) should be warmer (more red channel than blue)
    const warmCol = Math.round(((7 + hallConfig.hall.width / 2) / hallConfig.hall.width) * 63);
    const warmRow = Math.round(((hallConfig.hall.depth / 2 - (-8.4)) / hallConfig.hall.depth) * 39);
    const warmOffset = (warmRow * 64 + warmCol) * 4;
    expect(data.pixels[warmOffset]).toBeGreaterThan(data.pixels[warmOffset + 2]);

    const overlay = buildWinterOverlay(hallConfig);
    const bodies = overlay.group.getObjectByName('winter-heater-bodies') as THREE.InstancedMesh;
    const glows = overlay.group.getObjectByName('winter-heater-glows') as THREE.InstancedMesh;
    const decal = overlay.group.getObjectByName('winter-heat-decal') as THREE.Mesh;
    const chevrons = overlay.group.getObjectByName('winter-draught-chevrons') as THREE.InstancedMesh;

    expect(bodies.count).toBe(12);
    expect(glows.count).toBe(12);
    expect((glows.material as THREE.MeshStandardMaterial).emissive.getHexString().toUpperCase()).toBe('E8782A');
    expect(decal.position.y).toBeCloseTo(0.02, 4);
    expect(chevrons.count).toBe(hallConfig.doors.length * 4);

    overlay.dispose();
  });

  it('cross-fades decal over 400 ms up to 0.35 opacity and stops chevrons under prefers-reduced-motion', () => {
    const overlay = buildWinterOverlay(hallConfig);
    const decal = overlay.group.getObjectByName('winter-heat-decal') as THREE.Mesh;
    const decalMat = decal.material as THREE.MeshBasicMaterial;
    const chevrons = overlay.group.getObjectByName('winter-draught-chevrons') as THREE.InstancedMesh;

    expect(overlay.group.visible).toBe(false);
    expect(decalMat.opacity).toBe(0);

    overlay.setEnabled(true);
    overlay.update(0.2);
    expect(overlay.group.visible).toBe(true);
    expect(decalMat.opacity).toBeCloseTo(0.175, 2);

    overlay.update(0.25);
    expect(decalMat.opacity).toBeCloseTo(0.35, 3);

    // Normal motion advances draught chevrons
    const m0 = new THREE.Matrix4();
    const m1 = new THREE.Matrix4();
    chevrons.getMatrixAt(0, m0);
    overlay.update(0.25);
    chevrons.getMatrixAt(0, m1);
    expect(m0.equals(m1)).toBe(false);

    // Under prefers-reduced-motion, chevrons freeze completely and toggle snaps immediately
    overlay.setReducedMotion(true);
    overlay.update(0.1);
    chevrons.getMatrixAt(0, m0);
    overlay.update(0.6);
    chevrons.getMatrixAt(0, m1);
    expect(m0.equals(m1)).toBe(true);

    overlay.setEnabled(false);
    overlay.update(0.016);
    expect(decalMat.opacity).toBe(0);
    expect(overlay.group.visible).toBe(false);

    overlay.dispose();
  });

  it('renders Top view warmth pills like "0.72 Warm" and the Winter legend only when active', () => {
    const orthoCam = new THREE.OrthographicCamera(-24, 24, 17, -17, 0.1, 100);
    orthoCam.position.set(0, 40, 0);
    orthoCam.up.set(0, 0, -1);
    orthoCam.lookAt(0, 0, 0);
    orthoCam.updateMatrixWorld();

    const proj = projectTopView(orthoCam, 1280, 720, 1.0, tables, hallConfig);
    const htmlWithWinter = renderToStaticMarkup(
      createElement(TopOverlay, {
        projection: proj,
        plan: null,
        guestsById: {},
        showZones: true,
        showWinter: true,
        tables,
        config: hallConfig,
        selectedTableId: null,
        selectedSeatId: null,
      }),
    );
    expect(htmlWithWinter).toContain(' Warm');
    expect(htmlWithWinter).toContain(' Cold');

    const htmlNoWinter = renderToStaticMarkup(
      createElement(TopOverlay, {
        projection: proj,
        plan: null,
        guestsById: {},
        showZones: true,
        showWinter: false,
        tables,
        config: hallConfig,
        selectedTableId: null,
        selectedSeatId: null,
      }),
    );
    expect(htmlNoWinter).not.toContain(' Warm');

    const keyHtml = renderToStaticMarkup(createElement(WinterKey));
    expect(keyHtml).toContain('Warm');
    expect(keyHtml).toContain('Cold');
    expect(keyHtml).toContain('12 heaters');
    expect(keyHtml).toContain('Draught from doors');
  });
});
