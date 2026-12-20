import * as THREE from 'three';
import type { EngineView } from '../types';
import type { PickingProxies } from './proxies';
import { VIEW_LIMITS } from '../../camera/presets';

export type PickHit =
  | { kind: 'table'; tableId: string }
  | { kind: 'seat'; seatId: string; tableId: string; seatIndex: number };

export interface PickerContext {
  view: EngineView;
  topZoom: number;
}

export interface PickerCallbacks {
  onHover?: (hit: PickHit | null) => void;
  onClick?: (hit: PickHit | null) => void;
  onDoubleClick?: (hit: PickHit | null) => void;
}

export class ScenePicker {
  private readonly proxies: PickingProxies;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly callbacks: PickerCallbacks;
  private lastHoverKey: string | null = null;

  constructor(proxies: PickingProxies, callbacks: PickerCallbacks = {}) {
    this.proxies = proxies;
    this.callbacks = callbacks;
  }

  getPickTargets(): THREE.Object3D[] {
    return this.proxies.pickTargets;
  }

  pick(ndcX: number, ndcY: number, camera: THREE.Camera, ctx: PickerContext): PickHit | null {
    // PRD 6.8: in Seat view, other chairs/tables are not clickable
    if (ctx.view === 'seat') return null;

    this.proxies.group.updateMatrixWorld(true);
    this.pointerNdc.set(ndcX, ndcY);
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointerNdc, camera);
    const hits = this.raycaster.intersectObjects(this.proxies.pickTargets, false);

    for (const hit of hits) {
      if (hit.object === this.proxies.chairMesh) {
        // PRD 6.8: Top view chair dots are pickable only at zoom >= 1.8
        if (ctx.view === 'top' && ctx.topZoom < VIEW_LIMITS.top.chairDotsMinZoom) {
          continue;
        }
        if (hit.instanceId !== undefined) {
          const info = this.proxies.seatByInstance.get(hit.instanceId);
          if (info) {
            return {
              kind: 'seat',
              seatId: info.seatId,
              tableId: info.tableId,
              seatIndex: info.seatIndex,
            };
          }
        }
        continue;
      }

      const tableId = hit.object.userData?.tableId as string | undefined;
      if (tableId) {
        return { kind: 'table', tableId };
      }
    }
    return null;
  }

  handleHover(ndcX: number, ndcY: number, camera: THREE.Camera, ctx: PickerContext): PickHit | null {
    const hit = this.pick(ndcX, ndcY, camera, ctx);
    const key = hit ? (hit.kind === 'seat' ? hit.seatId : hit.tableId) : null;
    if (key !== this.lastHoverKey) {
      this.lastHoverKey = key;
      this.proxies.setHoveredTable(hit ? hit.tableId : null);
      this.callbacks.onHover?.(hit);
    }
    return hit;
  }

  handleClick(ndcX: number, ndcY: number, camera: THREE.Camera, ctx: PickerContext): PickHit | null {
    const hit = this.pick(ndcX, ndcY, camera, ctx);
    this.callbacks.onClick?.(hit);
    return hit;
  }

  handleDoubleClick(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    ctx: PickerContext,
  ): PickHit | null {
    const hit = this.pick(ndcX, ndcY, camera, ctx);
    this.callbacks.onDoubleClick?.(hit);
    return hit;
  }
}
