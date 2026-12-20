import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parseHallConfig } from '@vivaha/shared';
import { HALL_SHELL_PALETTE, buildHallShell } from '../src/engine/hall/buildHall';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);

describe('hall shell builder (PRD 3.1, 5.1, 5.4, 10.2, T-11)', () => {
  it('ships self-made carpet texture at public/textures/carpet.png', () => {
    const carpetUrl = new URL('../public/textures/carpet.png', import.meta.url);
    expect(existsSync(carpetUrl)).toBe(true);
    const bytes = readFileSync(carpetUrl);
    // PNG magic header
    expect(Array.from(bytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it('uses only PRD 3.1 / 5.5 colours', () => {
    expect(HALL_SHELL_PALETTE).toEqual({
      ivory: 0xf5ecdd,
      gold: 0xc9a24b,
      crimson: 0xa31c2e,
      maroon: 0x7b1426,
      warmLight: 0xfff1dc,
    });
  });

  it('builds floor, 4 walls with gold moulding, coffered ceiling, stage + 3 steps, 3 doors, and carpet at exact config scale', () => {
    const shell = buildHallShell(hallConfig, { loadTextures: false });
    const root = shell.group;

    const floor = root.getObjectByName('hall-floor') as THREE.Mesh;
    expect(floor).toBeInstanceOf(THREE.Mesh);
    const floorBox = new THREE.Box3().setFromObject(floor);
    const floorSize = floorBox.getSize(new THREE.Vector3());
    expect(floorSize.x).toBeCloseTo(42, 4);
    expect(floorSize.z).toBeCloseTo(30, 4);
    const floorMat = floor.material as THREE.MeshStandardMaterial;
    expect(floorMat.roughness).toBeCloseTo(0.18, 4);
    expect(floorMat.envMapIntensity).toBeCloseTo(0.6, 4);

    // 4 walls spanning 42 x 30 x 8.5
    const walls = root.getObjectByName('hall-walls') as THREE.Group;
    expect(walls).toBeDefined();
    const wallBox = new THREE.Box3().setFromObject(walls);
    const wallSize = wallBox.getSize(new THREE.Vector3());
    expect(wallSize.x).toBeCloseTo(42, 1);
    expect(wallSize.y).toBeCloseTo(8.5, 2);
    expect(wallSize.z).toBeCloseTo(30, 1);

    // Gold moulding instanced mesh present
    const moulding = root.getObjectByName('wall-moulding') as THREE.InstancedMesh;
    expect(moulding).toBeInstanceOf(THREE.InstancedMesh);
    expect(moulding.count).toBeGreaterThan(0);

    // Coffered ceiling at y = 8.5 with warm cove strips
    const ceiling = root.getObjectByName('hall-ceiling') as THREE.Group;
    expect(ceiling).toBeDefined();
    const ceilingBox = new THREE.Box3().setFromObject(ceiling);
    expect(ceilingBox.max.y).toBeCloseTo(8.5, 2);
    expect(root.getObjectByName('ceiling-cove')).toBeDefined();

    // Stage 14 x 5.5 x 0.9 with frontZ = -9.5 and 3 steps
    const stageDeck = root.getObjectByName('hall-stage-deck') as THREE.Mesh;
    const stageBox = new THREE.Box3().setFromObject(stageDeck);
    const stageSize = stageBox.getSize(new THREE.Vector3());
    expect(stageSize.x).toBeCloseTo(14, 3);
    expect(stageSize.y).toBeCloseTo(0.9, 3);
    expect(stageSize.z).toBeCloseTo(5.5, 3);
    expect(stageBox.max.z).toBeCloseTo(-9.5, 3);

    const stepsGroup = root.getObjectByName('hall-stage-steps') as THREE.Group;
    expect(stepsGroup.children.filter((c) => c.name.startsWith('stage-step-'))).toHaveLength(3);

    // Main + 2 side doors
    const doorsGroup = root.getObjectByName('hall-doors') as THREE.Group;
    expect(doorsGroup.children).toHaveLength(3);

    // Carpet 2.4 m wide from -9.5 to 15 (24.5 m long)
    const carpet = root.getObjectByName('hall-carpet') as THREE.Mesh;
    const carpetBox = new THREE.Box3().setFromObject(carpet);
    const carpetSize = carpetBox.getSize(new THREE.Vector3());
    expect(carpetSize.x).toBeCloseTo(2.4, 3);
    expect(carpetSize.z).toBeCloseTo(24.5, 3);
    expect(carpetBox.min.z).toBeCloseTo(-9.5, 3);
    expect(carpetBox.max.z).toBeCloseTo(15, 3);

    shell.dispose();
  });

  it('scales hall dimensions from config (FR-01: changing config moves walls and carpet)', () => {
    const custom = parseHallConfig(hallYaml);
    custom.hall.width = 50;
    custom.hall.depth = 36;
    custom.hall.height = 10;
    custom.carpet.width = 3.0;

    const shell = buildHallShell(custom, { loadTextures: false });
    const floorSize = new THREE.Box3()
      .setFromObject(shell.group.getObjectByName('hall-floor')!)
      .getSize(new THREE.Vector3());
    const ceilingBox = new THREE.Box3().setFromObject(shell.group.getObjectByName('hall-ceiling')!);
    const carpetSize = new THREE.Box3()
      .setFromObject(shell.group.getObjectByName('hall-carpet')!)
      .getSize(new THREE.Vector3());

    expect(floorSize.x).toBeCloseTo(50, 3);
    expect(floorSize.z).toBeCloseTo(36, 3);
    expect(ceilingBox.max.y).toBeCloseTo(10, 2);
    expect(carpetSize.x).toBeCloseTo(3.0, 3);

    shell.dispose();
  });
});
