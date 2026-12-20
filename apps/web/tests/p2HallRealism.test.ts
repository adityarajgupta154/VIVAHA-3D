import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parseHallConfig } from '@vivaha/shared';
import { QUALITY_PRESETS } from '../src/engine/quality';
import { assembleHallScene } from '../src/engine/hall/assembleScene';
import { createChairBodyGeometry, createChairBowGeometry } from '../src/engine/hall/furnishingGeometries';
import { resolveFogSettings } from '../src/engine/hall/lights';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);

describe('P2 realism & performance fixes', () => {
  it('loads calibrated appearance and chair dimensions from hall.config.yaml', () => {
    expect(hallConfig.appearance).toBeDefined();
    expect(hallConfig.appearance!.fogDensity).toBeLessThan(0.012);
    expect(hallConfig.appearance!.coveEmissive).toBeLessThan(0.82);
    expect(hallConfig.appearance!.carpetElevation).toBeCloseTo(0.012, 4);
    expect(hallConfig.appearance!.carpetRoughness).toBeCloseTo(0.85, 4);
    expect(hallConfig.appearance!.chair.backTop).toBeCloseTo(0.92, 4);
    expect(hallConfig.appearance!.chair.sashY).toBeCloseTo(0.55, 4);

    const fog = resolveFogSettings(hallConfig.appearance);
    expect(fog.color).toBe(0xf3d9b8);
    expect(fog.density).toBeCloseTo(0.0035, 5);
  });

  it('builds draped banquet chair with top at 0.92m (below 1.2m eye), <=300 body triangles, sash at 0.55m', () => {
    const body = createChairBodyGeometry(hallConfig.appearance!.chair);
    const bodyTris = body.index ? body.index.count / 3 : body.attributes.position.count / 3;
    expect(bodyTris).toBeLessThanOrEqual(300);

    const box = new THREE.Box3().setFromBufferAttribute(body.attributes.position as THREE.BufferAttribute);
    expect(box.max.y).toBeCloseTo(0.92, 2);
    expect(box.max.y).toBeLessThan(hallConfig.eye.eyeHeight);
    expect(box.min.y).toBeCloseTo(0.02, 2);

    const bow = createChairBowGeometry(hallConfig.appearance!.chair);
    const bowBox = new THREE.Box3().setFromBufferAttribute(bow.attributes.position as THREE.BufferAttribute);
    expect(bowBox.max.y).toBeGreaterThanOrEqual(0.58);
    expect(bowBox.min.y).toBeLessThanOrEqual(0.45);
    body.dispose();
    bow.dispose();
  });

  it('places carpet at y=0.012 with polygonOffset, zero env reflection, edge trims, stage shadow, and 24 lanterns', () => {
    const scene = new THREE.Scene();
    const assembled = assembleHallScene(scene, hallConfig, QUALITY_PRESETS.high, null);
    const carpet = assembled.group.getObjectByName('hall-carpet') as THREE.Mesh;
    expect(carpet.position.y).toBeCloseTo(0.012, 4);
    const mat = carpet.material as THREE.MeshStandardMaterial;
    expect(mat.polygonOffset).toBe(true);
    expect(mat.roughness).toBeCloseTo(0.85, 4);
    expect(mat.envMapIntensity).toBe(0);

    const trim = assembled.group.getObjectByName('carpet-edge-trim') as THREE.InstancedMesh;
    expect(trim).toBeInstanceOf(THREE.InstancedMesh);
    expect(trim.count).toBe(2);

    const stageShadow = assembled.group.getObjectByName('stage-shadow') as THREE.Mesh;
    expect(stageShadow).toBeInstanceOf(THREE.Mesh);

    const lanterns = assembled.group.getObjectByName('carpet-lantern-frames') as THREE.InstancedMesh;
    expect(lanterns.count).toBe(24);
    assembled.dispose();
  });

  it('does not leak objects or grow scene children across 20 preset/top-view switches', () => {
    const scene = new THREE.Scene();
    const assembled = assembleHallScene(scene, hallConfig, QUALITY_PRESETS.high, null);
    const baseChildren = scene.children.length;
    const baseGroupChildren = assembled.group.children.length;

    for (let i = 0; i < 20; i++) {
      assembled.setQuality(i % 2 === 0 ? QUALITY_PRESETS.low : QUALITY_PRESETS.high);
      assembled.setTopView(i % 3 === 0);
      assembled.update(i * 0.05, 1 / 60);
    }

    expect(scene.children.length).toBe(baseChildren);
    expect(assembled.group.children.length).toBe(baseGroupChildren);
    // Exiting top view restores calibrated config fog density (0.0035, not stale 0.012)
    assembled.setTopView(false);
    expect((scene.fog as THREE.FogExp2).density).toBeCloseTo(0.0035, 5);
    assembled.dispose();
  });

  it('removes double tonemapping/colorspace includes from the floor reflector shader', () => {
    const src = readFileSync(new URL('../src/engine/hall/lights.ts', import.meta.url), 'utf8');
    expect(src).not.toContain('#include <tonemapping_fragment>');
    expect(src).not.toContain('#include <colorspace_fragment>');
  });
});
