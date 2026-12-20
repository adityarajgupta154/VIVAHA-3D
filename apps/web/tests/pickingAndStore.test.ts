import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildTables, parseHallConfig } from '@vivaha/shared';
import { createPickingProxies } from '../src/engine/picking/proxies';
import { ScenePicker } from '../src/engine/picking/picker';
import { CameraRig } from '../src/camera/CameraRig';
import { distTuple3 } from '../src/camera/math';
import { useVivahaStore } from '../src/state/store';

const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('engine/picking proxies and ScenePicker (PRD 6.8, 9.2, T-15)', () => {
  it('builds 40 table proxy cylinders and 1 InstancedMesh of 400 chair cylinders with instance->seat map', () => {
    const proxies = createPickingProxies(hallConfig);

    expect(proxies.tableMeshes).toHaveLength(40);
    expect(proxies.chairMesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(proxies.chairMesh.count).toBe(400);
    expect(proxies.seatByInstance.size).toBe(400);
    expect(proxies.seatByInstance.get(0)).toEqual({
      seatId: 'T01-S00',
      tableId: 'T01',
      seatIndex: 0,
    });
    expect(proxies.seatByInstance.get(399)).toEqual({
      seatId: 'T40-S09',
      tableId: 'T40',
      seatIndex: 9,
    });

    proxies.dispose();
  });

  it('raycasts only proxy meshes (not visible meshes) and blocks chair picking when view=seat or Top zoom < 1.8', () => {
    const proxies = createPickingProxies(hallConfig);
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 200);
    // Position looking straight down onto T05 (table centre (-3.8, 0, -4.0))
    camera.position.set(-3.8, 10, -4.0);
    camera.lookAt(-3.8, 0, -4.0);
    camera.updateMatrixWorld();

    const onHover = vi.fn();
    const onClick = vi.fn();
    const onDoubleClick = vi.fn();

    const picker = new ScenePicker(proxies, { onHover, onClick, onDoubleClick });

    // Only proxy objects are inspected
    expect(picker.getPickTargets()).toHaveLength(41); // 40 table cylinders + 1 InstancedMesh

    // Click at screen centre hits table T05
    picker.handleClick(0, 0, camera, { view: 'side', topZoom: 1 });
    expect(onClick).toHaveBeenLastCalledWith({ kind: 'table', tableId: 'T05' });

    // Double-click in Top view emits table open
    picker.handleDoubleClick(0, 0, camera, { view: 'top', topZoom: 1 });
    expect(onDoubleClick).toHaveBeenLastCalledWith({ kind: 'table', tableId: 'T05' });

    // Aim directly at T05-S00 chair proxy (-3.8, 0.5, -2.85)
    camera.position.set(-3.8, 5, -2.85);
    camera.lookAt(-3.8, 0.5, -2.85);
    camera.updateMatrixWorld();

    // In Top view with zoom < 1.8, chair dots are NOT picked (PRD 6.8)
    onClick.mockClear();
    picker.handleClick(0, 0, camera, { view: 'top', topZoom: 1.2 });
    expect(onClick).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'seat' }));

    // In Top view with zoom >= 1.8, chair dot IS picked
    picker.handleClick(0, 0, camera, { view: 'top', topZoom: 1.8 });
    expect(onClick).toHaveBeenLastCalledWith({
      kind: 'seat',
      seatId: 'T05-S00',
      tableId: 'T05',
      seatIndex: 0,
    });

    // In Seat view, picking returns null (PRD 6.8)
    onClick.mockClear();
    picker.handleClick(0, 0, camera, { view: 'seat', topZoom: 1 });
    expect(onClick).toHaveBeenLastCalledWith(null);

    proxies.dispose();
  });
});

describe('Top -> Table -> Esc acceptance & zustand store (PRD 6.2, 9.3, T-15)', () => {
  it('opens Table view on table click from Top and Esc returns within 0.1m of previous pose in <= 1.2s', () => {
    const rig = new CameraRig(hallConfig, 'top');
    const topPose = rig.getCurrentFrame().position;

    // Click T05 in Top -> opens Table T05 via <= 1.2s flight
    rig.dispatch({ type: 'OPEN_TABLE', tableId: tables.find((t) => t.id === 'T05')!.id });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(1.2);
    expect(rig.getState()).toBe('TABLE');
    expect(rig.getSelectedTableId()).toBe('T05');

    // Esc (BACK) returns to previous TOP pose within 0.1m in <= 1.2s
    rig.dispatch({ type: 'BACK' });
    expect(rig.getState()).toBe('FLIGHT');
    rig.update(1.2);
    expect(rig.getState()).toBe('TOP');
    expect(distTuple3(rig.getCurrentFrame().position, topPose)).toBeLessThan(0.1);
  });

  it('tracks PRD 9.3 store slices cleanly', () => {
    useVivahaStore.getState().reset();
    expect(useVivahaStore.getState().view).toBe('side');
    expect(useVivahaStore.getState().selectedTableId).toBeNull();
    expect(useVivahaStore.getState().selectedSeatId).toBeNull();

    useVivahaStore.getState().selectTable('T05');
    expect(useVivahaStore.getState().selectedTableId).toBe('T05');

    useVivahaStore.getState().selectSeat('T05-S00');
    expect(useVivahaStore.getState().selectedSeatId).toBe('T05-S00');
    expect(useVivahaStore.getState().selectedTableId).toBe('T05');

    useVivahaStore.getState().setView('top');
    expect(useVivahaStore.getState().view).toBe('top');
  });
});
