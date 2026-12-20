import { buildTables, type HallConfig, type Pose, type TableDef } from '@vivaha/shared';
import * as THREE from 'three';
import { CameraRig } from '../camera/CameraRig';
import type { SampledCameraFrame } from '../camera/flight';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import { effectiveVerticalFov, horizontalFovRad } from '../camera/math';
import { VIEW_LIMITS } from '../camera/presets';
import { ScenePicker, type PickHit } from './picking/picker';
import { createPickingProxies, type PickingProxies } from './picking/proxies';
import { handleSeatKeyShortcut, resolveSeatInfo, stepSeatKeysFromSet, triggerSeatAnglePreset } from './seatInputHelper';
import { projectTopView, type TopViewProjection } from './topProjection';
import {
  applyNonSeatDrag,
  applyNonSeatWheel,
  createInteractiveBases,
  resetInteractiveBase,
  updateTopOrthoFrustum,
  type InteractiveCameraBases,
} from './viewOrbitHelpers';
import type { EngineView, HoverTooltipData, SeatTelemetry } from './types';

export interface ViewControllerCallbacks {
  onHover?: (hover: HoverTooltipData | null) => void;
  onSelectTable?: (tableId: string) => void;
  onSelectSeat?: (seatId: string) => void;
  onViewChange?: (view: EngineView, targetId: string | null) => void;
  onSeatTelemetry?: (telemetry: SeatTelemetry | null) => void;
  onTopProjection?: (projection: TopViewProjection | null) => void;
  onSeatMeshHide?: (seatId: string | null) => void;
  onToggleCone?: () => void;
  onToggleWinter?: () => void;
  onPointerInteract?: () => void;
}

const TELEMETRY_INTERVAL_SEC = 0.1; // Max 10 HUD updates/sec during look drag (P3)

export class EngineViewController {
  private readonly config: HallConfig;
  private readonly tables: TableDef[];
  private readonly rig: CameraRig;
  private readonly perspCam: THREE.PerspectiveCamera;
  private readonly orthoCam: THREE.OrthographicCamera;
  private readonly proxies: PickingProxies;
  private readonly picker: ScenePicker;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: ViewControllerCallbacks;

  private aspect = 16 / 9;
  private readonly bases: InteractiveCameraBases = createInteractiveBases();
  private userOverrideActive = false;

  private dragging = false;
  private dragMoved = false;
  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private lastPointerMoveTime = 0;
  private pendingHoverDirty = false;
  private pendingHoverX = 0;
  private pendingHoverY = 0;

  private lastEmittedView: EngineView = 'side';
  private lastHiddenSeat: string | null = null;
  private lastTopSig: string | null = null;
  private telemetryAccumSec = TELEMETRY_INTERVAL_SEC;
  private lastTelemetrySeat: string | null = null;
  private lastTelemetryYaw = NaN;
  private lastTelemetryPitch = NaN;
  private lastTelemetryFov = NaN;

  private readonly scratchFrame: SampledCameraFrame = { position: [0, 0, 0], target: [0, 0, 0], fov: 50, ortho: undefined, up: [0, 1, 0] };
  private pressedKeys = new Set<string>();
  private dpadDir: KeyLookInput | null = null;
  private invertLook = false;
  private reducedMotion = false;
  private readonly aspectInitialView: 'side' | 'mandap' | 'top';
  private readonly showcaseMode: boolean;
  private readonly keyboardTarget: HTMLElement | null;

  constructor(config: HallConfig, scene: THREE.Scene, perspCam: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, callbacks: ViewControllerCallbacks, initialView: 'side' | 'mandap' | 'top' = 'side', showcaseMode = false, keyboardTarget: HTMLElement | null = null) {
    this.config = config;
    this.tables = buildTables(config);
    this.aspectInitialView = initialView;
    this.showcaseMode = showcaseMode;
    this.keyboardTarget = keyboardTarget;
    this.rig = new CameraRig(config, initialView);
    this.lastEmittedView = initialView;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.rig.setReducedMotion(this.reducedMotion);
    }
    this.perspCam = perspCam;
    this.orthoCam = new THREE.OrthographicCamera(-24, 24, 17, -17, 0.1, 100);
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.proxies = createPickingProxies(config);
    scene.add(this.proxies.group);
    this.picker = new ScenePicker(this.proxies, { onClick: (h) => this.onPickClick(h), onDoubleClick: (h) => this.onPickDoubleClick(h) });
    resetInteractiveBase(this.bases, this.aspectInitialView);
    this.bindEvents(true);
  }

  setView(view: EngineView, targetId?: string): void {
    this.userOverrideActive = false;
    this.pendingHoverDirty = false;
    if (view === 'table') {
      const tId = targetId ?? this.rig.getSelectedTableId() ?? this.tables[0].id;
      this.proxies.setSelectedTable(tId);
      this.rig.dispatch({ type: 'OPEN_TABLE', tableId: tId });
    } else if (view === 'seat') {
      const sId = targetId ?? this.rig.getSelectedSeatId();
      if (!sId) return;
      this.rig.dispatch({ type: 'OPEN_SEAT', seatId: sId });
    } else {
      this.rig.dispatch({ type: 'SELECT_VIEW', view });
    }
    this.notifyViewIfChanged();
  }

  flyToSeat(seatId: string, wheelchair = false): void { this.userOverrideActive = false; this.pendingHoverDirty = false; this.rig.dispatch({ type: 'OPEN_SEAT', seatId, wheelchair }); this.notifyViewIfChanged(); }
  loadShareSeat(seatId: string, wheelchair = false): void { this.userOverrideActive = false; this.pendingHoverDirty = false; this.rig.dispatch({ type: 'LOAD_SHARE_LINK', seatId, wheelchair }); this.notifyViewIfChanged(); }
  triggerAnglePreset(preset: AngleExplorerName): void { triggerSeatAnglePreset(preset, this.rig, this.tables, this.config, this.reducedMotion); }
  recentreSeat(): void { const info = resolveSeatInfo(this.rig.getSelectedSeatId(), this.tables, this.config); if (info) this.rig.getLookController()?.recentre(info.yaw0, info.pitch0); }
  setDpadHold(dir: KeyLookInput | null): void { this.dpadDir = dir; }
  setInvertLook(invert: boolean): void { this.invertLook = invert; }
  stepSeat(delta: 1 | -1): void { this.rig.dispatch({ type: delta > 0 ? 'NEXT_SEAT' : 'PREV_SEAT' }); this.notifyViewIfChanged(); }
  stepTable(delta: 1 | -1): void { this.rig.dispatch({ type: delta > 0 ? 'NEXT_TABLE' : 'PREV_TABLE' }); this.notifyViewIfChanged(); }
  selectTable(tableId: string | null): void { this.proxies.setSelectedTable(tableId); }
  back(): void { this.userOverrideActive = false; this.pendingHoverDirty = false; this.rig.dispatch({ type: 'BACK' }); this.notifyViewIfChanged(); }

  resize(width: number, height: number): void {
    this.aspect = Math.max(0.1, width / Math.max(1, height));
    this.perspCam.aspect = this.aspect;
    this.perspCam.updateProjectionMatrix();
    updateTopOrthoFrustum(this.orthoCam, this.config, this.bases.topZoom, this.aspect);
  }

  update(dtSec: number): THREE.Camera {
    const prevState = this.rig.getState();
    if (prevState === 'SEAT') stepSeatKeysFromSet(this.rig, this.pressedKeys, this.dpadDir, dtSec);
    this.rig.update(dtSec);
    const nextState = this.rig.getState();
    if (prevState === 'FLIGHT' && nextState !== 'FLIGHT') {
      resetInteractiveBase(this.bases, this.rig.getActiveViewName());
      this.notifyViewIfChanged();
    }

    const hiddenSeat = nextState === 'SEAT' ? this.rig.getSelectedSeatId() : null;
    if (hiddenSeat !== this.lastHiddenSeat) {
      this.lastHiddenSeat = hiddenSeat;
      this.callbacks.onSeatMeshHide?.(hiddenSeat);
    }

    // Coalesce hover picking to at most once per frame; skip while flying or dragging.
    if (this.pendingHoverDirty && !this.dragging && nextState !== 'FLIGHT') {
      this.pendingHoverDirty = false;
      const [nx, ny] = this.toNdc(this.pendingHoverX, this.pendingHoverY);
      const hit = this.picker.handleHover(nx, ny, this.getActiveCamera(), { view: this.rig.getActiveViewName(), topZoom: this.bases.topZoom });
      this.callbacks.onHover?.(
        hit ? { tableId: hit.tableId, seatId: hit.kind === 'seat' ? hit.seatId : undefined, seatIndex: hit.kind === 'seat' ? hit.seatIndex : undefined, x: this.pendingHoverX, y: this.pendingHoverY } : null,
      );
    }

    const frame = this.rig.getCurrentFrameInto(this.scratchFrame);
    if (nextState === 'TOP') {
      if (prevState === 'SEAT') this.clearSeatTelemetry();
      this.orthoCam.position.set(this.bases.topPan.x, VIEW_LIMITS.top.height, this.bases.topPan.z);
      this.orthoCam.up.set(0, 0, -1);
      this.orthoCam.lookAt(this.bases.topPan.x, 0, this.bases.topPan.z);
      updateTopOrthoFrustum(this.orthoCam, this.config, this.bases.topZoom, this.aspect);
      const cw = this.canvas.clientWidth || 1280;
      const ch = this.canvas.clientHeight || 720;
      const sig = `${cw}x${ch}:${this.bases.topZoom.toFixed(4)}:${this.bases.topPan.x.toFixed(3)},${this.bases.topPan.z.toFixed(3)}`;
      if (sig !== this.lastTopSig) {
        this.lastTopSig = sig;
        this.callbacks.onTopProjection?.(projectTopView(this.orthoCam, cw, ch, this.bases.topZoom, this.tables, this.config));
      }
      return this.orthoCam;
    }
    if (this.lastTopSig !== null) {
      this.lastTopSig = null;
      this.callbacks.onTopProjection?.(null);
    }

    if (this.userOverrideActive && (nextState === 'SIDE' || nextState === 'MANDAP' || nextState === 'TABLE')) {
      return this.perspCam;
    }

    const appliedFov = this.rig.getActiveViewName() === 'seat' ? effectiveVerticalFov(frame.fov, this.aspect) : frame.fov;
    if (Math.abs(appliedFov - this.perspCam.fov) > 1e-5) {
      this.perspCam.fov = appliedFov;
      this.perspCam.updateProjectionMatrix();
    }
    this.perspCam.position.set(frame.position[0], frame.position[1], frame.position[2]);
    this.perspCam.up.set(frame.up[0], frame.up[1], frame.up[2]);
    this.perspCam.lookAt(frame.target[0], frame.target[1], frame.target[2]);

    const look = nextState === 'SEAT' ? this.rig.getLookController() : null;
    const seatId = this.rig.getSelectedSeatId();
    if (nextState === 'SEAT' && look && seatId) {
      this.maybeEmitSeatTelemetry(seatId, look.getYaw(), look.getPitch(), appliedFov, dtSec);
    } else if (prevState === 'SEAT' && nextState !== 'SEAT') {
      this.clearSeatTelemetry();
    }
    return this.perspCam;
  }

  private maybeEmitSeatTelemetry(seatId: string, yaw: number, pitch: number, fov: number, dtSec: number): void {
    this.telemetryAccumSec += Math.max(0, dtSec);
    const seatChanged = seatId !== this.lastTelemetrySeat;
    if (!seatChanged && this.telemetryAccumSec < TELEMETRY_INTERVAL_SEC) return;
    const changed =
      seatChanged ||
      Math.abs(yaw - this.lastTelemetryYaw) > 1e-4 ||
      Math.abs(pitch - this.lastTelemetryPitch) > 1e-4 ||
      Math.abs(fov - this.lastTelemetryFov) > 1e-3;
    if (!changed) return;
    this.telemetryAccumSec = 0;
    this.lastTelemetrySeat = seatId;
    this.lastTelemetryYaw = yaw;
    this.lastTelemetryPitch = pitch;
    this.lastTelemetryFov = fov;
    this.callbacks.onSeatTelemetry?.({ seatId, yaw, pitch, fov, hFovRad: horizontalFovRad(fov, this.aspect) });
  }

  private clearSeatTelemetry(): void {
    this.telemetryAccumSec = TELEMETRY_INTERVAL_SEC;
    this.lastTelemetrySeat = null;
    this.lastTelemetryYaw = NaN;
    this.lastTelemetryPitch = NaN;
    this.lastTelemetryFov = NaN;
    this.callbacks.onSeatTelemetry?.(null);
  }

  getActiveCamera(): THREE.Camera { return this.rig.getState() === 'TOP' ? this.orthoCam : this.perspCam; }
  getCameraRig(): CameraRig { return this.rig; }
  getCurrentPose(): Pose { return this.rig.getCurrentFrame(); }
  dispose(): void { this.bindEvents(false); this.proxies.dispose(); }

  private bindEvents(add: boolean): void {
    const cOp = add ? this.canvas.addEventListener.bind(this.canvas) : this.canvas.removeEventListener.bind(this.canvas);
    cOp('pointerdown', this.onPointerDown);
    cOp('pointermove', this.onPointerMove);
    cOp('pointerup', this.onPointerUp);
    cOp('pointercancel', this.onPointerCancel);
    cOp('dblclick', this.onDoubleClick);
    if (!this.showcaseMode) cOp('wheel', this.onWheel, add ? { passive: false } : undefined);
    const keyHost = this.keyboardTarget ?? (!this.showcaseMode && typeof window !== 'undefined' ? window : null);
    if (keyHost) {
      const kOp = add ? keyHost.addEventListener.bind(keyHost) : keyHost.removeEventListener.bind(keyHost);
      kOp('keydown', this.onKeyDown as EventListener);
      kOp('keyup', this.onKeyUp as EventListener);
      kOp('blur', this.onWindowBlur);
    }
  }

  private toNdc(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return [0, 0];
    return [((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1];
  }

  private onPickClick(hit: PickHit | null): void {
    if (!hit) return;
    this.proxies.setSelectedTable(hit.tableId);
    if (hit.kind === 'seat') this.callbacks.onSelectSeat?.(hit.seatId);
    else this.callbacks.onSelectTable?.(hit.tableId);
  }

  private onPickDoubleClick(hit: PickHit | null): void {
    if (!hit) return;
    this.proxies.setSelectedTable(hit.tableId);
    if (hit.kind === 'seat') {
      this.callbacks.onSelectSeat?.(hit.seatId);
      this.flyToSeat(hit.seatId);
    } else {
      this.setView('table', hit.tableId);
    }
  }

  private releaseCapture(): void {
    if (this.activePointerId === null) return;
    try { this.canvas.releasePointerCapture?.(this.activePointerId); } catch { /* ignore detached */ }
    this.activePointerId = null;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.callbacks.onPointerInteract?.();
    this.dragging = true; this.dragMoved = false; this.pendingHoverDirty = false;
    this.downX = e.clientX; this.downY = e.clientY; this.lastX = e.clientX; this.lastY = e.clientY;
    this.lastPointerMoveTime = e.timeStamp; this.activePointerId = e.pointerId;
    try { this.canvas.setPointerCapture?.(e.pointerId); } catch { /* synthetic event */ }
    this.rig.onPointerInput();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) {
      if (this.rig.getState() === 'FLIGHT') return;
      this.pendingHoverX = e.clientX;
      this.pendingHoverY = e.clientY;
      this.pendingHoverDirty = true;
      return;
    }

    const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const samples = coalesced && coalesced.length > 0 ? coalesced : [e];
    const state = this.rig.getState();

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = s.clientX - this.lastX;
      const dy = s.clientY - this.lastY;
      this.lastX = s.clientX;
      this.lastY = s.clientY;
      if (Math.hypot(s.clientX - this.downX, s.clientY - this.downY) > 4) this.dragMoved = true;

      if (state === 'SEAT') {
        const dt = Math.max(0.004, Math.min(0.05, (s.timeStamp - this.lastPointerMoveTime) * 0.001 || 0.016));
        this.lastPointerMoveTime = s.timeStamp;
        this.rig.getLookController()?.applyDrag(dx, dy, e.pointerType === 'touch' ? 'touch' : 'mouse', this.invertLook, dt);
      } else if (state !== 'FLIGHT') {
        if (state !== 'TOP') this.userOverrideActive = true;
        applyNonSeatDrag(state, dx, dy, this.bases, this.perspCam, this.config, this.canvas.clientHeight, this.tables, this.rig.getSelectedTableId());
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const wasClick = this.dragging && !this.dragMoved;
    this.dragging = false;
    this.releaseCapture();
    if (this.rig.getState() === 'SEAT') this.rig.getLookController()?.releaseDrag();
    if (!wasClick) return;
    const [nx, ny] = this.toNdc(e.clientX, e.clientY);
    this.picker.handleClick(nx, ny, this.getActiveCamera(), { view: this.rig.getActiveViewName(), topZoom: this.bases.topZoom });
  };

  private readonly onPointerCancel = (): void => {
    this.dragging = false;
    this.releaseCapture();
    if (this.rig.getState() === 'SEAT') this.rig.getLookController()?.releaseDrag();
  };

  private readonly onDoubleClick = (e: MouseEvent): void => {
    const [nx, ny] = this.toNdc(e.clientX, e.clientY);
    this.picker.handleDoubleClick(nx, ny, this.getActiveCamera(), { view: this.rig.getActiveViewName(), topZoom: this.bases.topZoom });
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const state = this.rig.getState();
    const delta = Math.sign(e.deltaY);
    if (state === 'SEAT') {
      this.rig.getLookController()?.applyZoom(delta);
    } else if (state !== 'FLIGHT') {
      if (state !== 'TOP') this.userOverrideActive = true;
      applyNonSeatWheel(state, delta, this.bases, this.perspCam, this.orthoCam, this.config, this.aspect, this.tables, this.rig.getSelectedTableId());
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (this.keyboardTarget && e.key.startsWith('Arrow')) e.preventDefault();
    this.pressedKeys.add(e.code);
    if (e.key === 'Escape') this.back();
    else if (this.rig.getState() === 'SEAT') {
      if (handleSeatKeyShortcut(e.key, e.code, this.rig, this.tables, this.config, this.callbacks.onToggleCone)) {
        e.preventDefault();
        this.notifyViewIfChanged();
      }
    } else if (e.key.toLowerCase() === 'w' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      this.callbacks.onToggleWinter?.();
    } else if (e.key === 'Enter') {
      const seat = this.rig.getSelectedSeatId();
      const tbl = this.rig.getSelectedTableId();
      if (seat) this.flyToSeat(seat);
      else if (tbl) this.setView('table', tbl);
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => { this.pressedKeys.delete(e.code); };
  private readonly onWindowBlur = (): void => { this.pressedKeys.clear(); this.dpadDir = null; };
  private notifyViewIfChanged(): void {
    const view = this.rig.getActiveViewName();
    const targetId = view === 'seat' ? this.rig.getSelectedSeatId() : view === 'table' ? this.rig.getSelectedTableId() : null;
    if (view !== this.lastEmittedView) this.lastEmittedView = view;
    this.callbacks.onViewChange?.(view, targetId);
  }
}
