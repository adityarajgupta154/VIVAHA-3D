import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parseHallConfig } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { buildHallShell } from '../src/engine/hall/buildHall';
import { buildFurnishings } from '../src/engine/hall/buildFurnishings';
import { buildMandapAndFixtures } from '../src/engine/hall/buildMandap';
import { BLOOM_CONFIG, FOG_CONFIG, setupHallLighting } from '../src/engine/hall/lights';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);

function countDrawCalls(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count > 0 && obj.visible) count += 1;
    } else if (obj instanceof THREE.Mesh && obj.visible) {
      count += 1;
    }
  });
  return count;
}

describe('mandap, chandeliers, sconces, lighting, and presets (PRD 5.4, 5.5, 5.6, T-13)', () => {
  it('builds mandap pillars, canopy, 24 garlands, 4 drapes, loveseat, 4 stands, 14 palms, 24 carpet lanterns, 8 chandeliers, 22 sconces', () => {
    const mandap = buildMandapAndFixtures(hallConfig, QUALITY_PRESETS.high);
    const root = mandap.group;

    // 4 pillars + 4 base urns
    const pillars = root.getObjectByName('mandap-pillars') as THREE.InstancedMesh;
    expect(pillars.count).toBe(4);
    expect((root.getObjectByName('mandap-pillar-urns') as THREE.InstancedMesh).count).toBe(4);

    // Canopy ~1500 flowers across colour/foliage instanced meshes on High
    const canopyCount = ['canopy-crimson', 'canopy-blush', 'canopy-ivory', 'canopy-foliage']
      .map((n) => (root.getObjectByName(n) as THREE.InstancedMesh).count)
      .reduce((a, b) => a + b, 0);
    expect(canopyCount).toBe(1500);

    // 24 hanging garlands, 4 sheer drapes
    expect((root.getObjectByName('mandap-garlands') as THREE.InstancedMesh).count).toBe(24);
    const drapes = root.getObjectByName('mandap-drapes') as THREE.Group;
    expect(drapes.children).toHaveLength(4);

    // Loveseat at (0, 0.9, -12.5)
    const loveseat = root.getObjectByName('mandap-loveseat') as THREE.Group;
    expect(loveseat.position.x).toBeCloseTo(0, 3);
    expect(loveseat.position.y).toBeCloseTo(0.9, 3);
    expect(loveseat.position.z).toBeCloseTo(-12.5, 3);

    // 4 flower stands, 14 palms, 24 carpet lanterns
    expect((root.getObjectByName('mandap-flower-stands') as THREE.InstancedMesh).count).toBe(4);
    expect((root.getObjectByName('hall-palms') as THREE.InstancedMesh).count).toBe(14);
    expect((root.getObjectByName('carpet-lantern-frames') as THREE.InstancedMesh).count).toBe(24);

    // 8 chandeliers at exact PRD 5.4 coordinates, ~22 wall sconces (no real lights in sconces)
    expect((root.getObjectByName('chandelier-bodies') as THREE.InstancedMesh).count).toBe(8);
    expect((root.getObjectByName('wall-sconces') as THREE.InstancedMesh).count).toBe(22);

    // Fairy lights scale per PRD 5.6: 1200 / 600 / 200
    const fairy = root.getObjectByName('fairy-lights') as THREE.InstancedMesh;
    expect(fairy.count).toBe(1200);
    mandap.setQuality(QUALITY_PRESETS.medium);
    expect(fairy.count).toBe(600);
    mandap.setQuality(QUALITY_PRESETS.low);
    expect(fairy.count).toBe(200);

    mandap.dispose();
  });

  it('adds 3 stage spotlights without shadows, <= 6 point lights, FogExp2, and matches PRD 5.5 bloom values', () => {
    const scene = new THREE.Scene();
    const lighting = setupHallLighting(scene, hallConfig, QUALITY_PRESETS.high, {
      useReflector: false,
    });

    const spots: THREE.SpotLight[] = [];
    const points: THREE.PointLight[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.SpotLight) spots.push(obj);
      if (obj instanceof THREE.PointLight) points.push(obj);
    });

    expect(spots).toHaveLength(3);
    expect(spots.every((s) => s.castShadow === false)).toBe(true);
    expect(points.length).toBeLessThanOrEqual(6);
    expect(points.every((p) => p.castShadow === false)).toBe(true);

    expect(scene.fog).toBeInstanceOf(THREE.FogExp2);
    const fog = scene.fog as THREE.FogExp2;
    expect(fog.color.getHex()).toBe(FOG_CONFIG.color);
    expect(fog.density).toBeCloseTo(hallConfig.appearance?.fogDensity ?? FOG_CONFIG.density, 5);

    expect(BLOOM_CONFIG).toEqual({
      strength: 0.55,
      radius: 0.6,
      threshold: 0.82,
    });

    lighting.dispose();
  });

  it('keeps total renderable draw calls under 250 on High and under 150 on Low', () => {
    const shell = buildHallShell(hallConfig, { loadTextures: false });
    const furn = buildFurnishings(hallConfig, QUALITY_PRESETS.high, { loadTextures: false });
    const mandap = buildMandapAndFixtures(hallConfig, QUALITY_PRESETS.high);

    const highCalls = countDrawCalls(shell.group) + countDrawCalls(furn.group) + countDrawCalls(mandap.group);
    expect(highCalls).toBeLessThan(250);

    furn.setQuality(QUALITY_PRESETS.low);
    mandap.setQuality(QUALITY_PRESETS.low);
    const lowCalls = countDrawCalls(shell.group) + countDrawCalls(furn.group) + countDrawCalls(mandap.group);
    expect(lowCalls).toBeLessThan(150);

    shell.dispose();
    furn.dispose();
    mandap.dispose();
  });
});
