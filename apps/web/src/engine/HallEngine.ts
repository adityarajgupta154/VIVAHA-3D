import { buildTables, type HallConfig, type Plan, type SeatRef, type Violation } from '@vivaha/shared';
import * as THREE from 'three';
import { MAX_FRAME_DT_MS, clampDt } from '../camera/math';
import { bindEngineVisibility, createFpsBadgeElement, createStatusMessageElement, formatFpsText, mountCanvasElement } from './domOverlays';
import { assembleHallScene, type AssembledHallScene } from './hall/assembleScene';
import { createHeroMotionState, stepAndApplyHeroFrame, stopHeroDrift, type HeroMotionState } from './heroSequence';
import { createPostPipeline, type PostPipeline } from './postprocessing';
import { EngineViewController, type ViewControllerCallbacks } from './viewController';
import { warmupHallViews } from './warmup';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import { QUALITY_PRESETS, createAdaptiveState, effectiveMaxPixelRatio, stepAdaptiveResolution, type AdaptiveState, type QualityPresetName, type QualitySettings } from './quality';
import type { EngineOverlays, EngineStats, EngineView, HallEngineContract, HallEngineOptions } from './types';

/** Renderer defaults from PRD 5.5 and canvas background from DESIGN 3.5. */
export const ENGINE_RENDERER_CONFIG = {
  toneMapping: THREE.ACESFilmicToneMapping,
  exposure: 1.15,
  outputColorSpace: THREE.SRGBColorSpace,
  hemiSkyColor: 0xfff1dc,
  hemiGroundColor: 0x6b4a3a,
  hemiIntensity: 0.55,
  backgroundColor: 0xe6d5bc,
} as const;

const FPS_SAMPLE_WINDOW_MS = 500;

export class HallEngine implements HallEngineContract {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly devMode: boolean;
  private readonly onStats?: (stats: EngineStats) => void;
  private readonly onContextChange?: (available: boolean) => void;
  private readonly viewCallbacks: ViewControllerCallbacks;
  private readonly devicePixelRatioOverride?: number;
  private readonly initialView: 'side' | 'mandap' | 'top';
  private readonly showcaseMode: boolean;
  private readonly externalLoop: boolean;
  private readonly keyboardTarget: HTMLElement | null;
  private paused = false;
  private isVisible = true;

  private renderer: THREE.WebGLRenderer | null = null;
  private hallScene: AssembledHallScene | null = null;
  private viewCtrl: EngineViewController | null = null;
  private postPipeline: PostPipeline | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private unbindVisibility: (() => void) | null = null;
  private readonly prevCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private readonly prevCamQuat = new THREE.Quaternion();
  private hasPrevCam = false;
  private fpsEl: HTMLDivElement | null = null;
  private messageEl: HTMLDivElement | null = null;
  private rafId: number | null = null;
  private disposed = false;
  private webgl2Supported = false;

  private quality: QualityPresetName;
  private adaptive: AdaptiveState;
  private fps = 0;
  private lastTickMs = 0;
  private windowStartMs = 0;
  private windowFrames = 0;

  private currentPlan: Plan | null = null;
  private currentView: EngineView = 'side';
  private pendingTopHide = false;
  private currentTargetId: string | null = null;
  private heroHallConfig: HallConfig | null = null;
  private heroMotion: HeroMotionState | null = null;
  private heroCardsCb: (() => void) | undefined;
  private overlays: EngineOverlays = { winter: false, zones: true, conflicts: true, moved: true, cone: true };

  private readonly onWindowResize = (): void => { this.resize(); };
  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.stopLoop();
    this.showMessage('3D view paused because the graphics context was lost.');
    this.onContextChange?.(false);
  };
  private readonly onContextRestored = (): void => {
    this.clearMessage();
    this.startLoop();
    this.onContextChange?.(true);
  };

  constructor(container: HTMLElement, options: HallEngineOptions = {}) {
    this.container = container;
    this.quality = options.quality ?? 'high';
    this.initialView = options.initialView ?? 'side';
    this.showcaseMode = options.showcaseMode ?? false;
    this.externalLoop = options.externalLoop ?? false;
    this.keyboardTarget = options.keyboardTarget ?? null;
    this.currentView = this.initialView;
    this.devMode = options.devMode ?? import.meta.env.DEV;
    this.onStats = options.onStats;
    this.onContextChange = options.onContextChange;
    this.viewCallbacks = {
      onHover: options.onHover,
      onSelectTable: options.onSelectTable,
      onSelectSeat: options.onSelectSeat,
      onViewChange: (nextView, targetId) => {
        this.currentView = nextView;
        if (nextView === 'top') this.pendingTopHide = false;
        this.hallScene?.setTopView(nextView === 'top' || this.pendingTopHide);
        options.onViewChange?.(nextView, targetId);
      },
      onSeatTelemetry: options.onSeatTelemetry,
      onTopProjection: options.onTopProjection,
      onToggleCone: options.onToggleCone,
      onToggleWinter: options.onToggleWinter,
      onPointerInteract: () => this.stopHeroSequence(),
      onSeatMeshHide: (seatId) => this.hallScene?.setHiddenSeat(seatId),
    };
    this.devicePixelRatioOverride = options.devicePixelRatio;
    this.adaptive = createAdaptiveState(this.maxPixelRatio());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ENGINE_RENDERER_CONFIG.backgroundColor);

    this.hemiLight = new THREE.HemisphereLight(ENGINE_RENDERER_CONFIG.hemiSkyColor, ENGINE_RENDERER_CONFIG.hemiGroundColor, ENGINE_RENDERER_CONFIG.hemiIntensity);
    this.scene.add(this.hemiLight);

    const width = Math.max(1, container.clientWidth || 1);
    const height = Math.max(1, container.clientHeight || 1);
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 200);
    // Initial Side Angle pose from PRD 6.1 until CameraRig lands in Task 16
    this.camera.position.set(-20, 4.5, 10);
    this.camera.lookAt(4, 1.2, -2);

    this.canvas = mountCanvasElement(container);

    const gl = this.canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });

    if (!gl) {
      this.webgl2Supported = false;
      this.showMessage(
        '3D view requires WebGL2, which is unavailable in this browser. Open Top view fallback or update your browser.',
      );
      return;
    }

    this.webgl2Supported = true;
    const renderer = options.createRenderer
      ? options.createRenderer(this.canvas, gl)
      : new THREE.WebGLRenderer({ canvas: this.canvas, context: gl, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.toneMapping = ENGINE_RENDERER_CONFIG.toneMapping;
    renderer.toneMappingExposure = ENGINE_RENDERER_CONFIG.exposure;
    renderer.outputColorSpace = ENGINE_RENDERER_CONFIG.outputColorSpace;
    this.renderer = renderer;
    this.resize(width, height);
    renderer.setPixelRatio(this.adaptive.pixelRatio);
    if (typeof renderer.getContext === 'function') {
      this.postPipeline = createPostPipeline(renderer, this.scene, this.camera, QUALITY_PRESETS[this.quality]);
    }
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.onWindowResize);
    }
    this.unbindVisibility = bindEngineVisibility(container, (visible) => {
      if (this.disposed) return;
      this.isVisible = visible;
      if (visible && !this.paused && !this.externalLoop) { this.lastTickMs = 0; this.startLoop(); } else { this.stopLoop(); }
    });
    if (this.devMode) {
      this.fpsEl = createFpsBadgeElement(container.ownerDocument);
      container.appendChild(this.fpsEl);
      this.updateFpsBadge();
    }
    if (options.hallConfig) this.setHallConfig(options.hallConfig);
    this.renderFrame(this.now());
    this.startLoop();
  }

  /** Build or rebuild the 3D hall shell, furnishings, mandap, and lighting from HallConfig. */
  setHallConfig(config: HallConfig): void {
    this.heroHallConfig = config;
    if (this.renderer && config.appearance) {
      this.renderer.toneMappingExposure = config.appearance.exposure;
      this.hemiLight.intensity = config.appearance.hemiIntensity;
      this.postPipeline?.setAppearance(config.appearance);
    }
    this.hallScene?.dispose(); this.viewCtrl?.dispose();
    this.hallScene = assembleHallScene(this.scene, config, QUALITY_PRESETS[this.quality], this.renderer);
    this.viewCtrl = new EngineViewController(config, this.scene, this.camera, this.canvas, this.viewCallbacks, this.initialView, this.showcaseMode, this.keyboardTarget);
    this.viewCtrl.resize(this.container.clientWidth || 1280, this.container.clientHeight || 720);
    if (this.currentPlan) this.hallScene.applyPlan(this.currentPlan);
    this.hallScene.setZonesVisible(this.overlays.zones);
    this.hallScene.setWinterEnabled(this.overlays.winter);
    this.hallScene.setConflictsEnabled(this.overlays.conflicts);
    this.hallScene.setMovedEnabled(this.overlays.moved);
    this.hallScene.setConeEnabled(this.overlays.cone);
    this.hallScene.setTopView(this.currentView === 'top');
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.hallScene.setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    this.renderFrame(this.now());
  }

  /** Set active seating plan and update occupied wheelchair seats, conflicts, and moved seats (Gap G3, T-19). */
  setPlan(plan: Plan | null, wheelchairGuestIds?: Set<string>): void {
    this.currentPlan = plan;
    this.hallScene?.applyPlan(plan, wheelchairGuestIds);
  }

  setView(view: EngineView, targetId?: string): void {
    this.stopHeroSequence();
    this.currentView = view;
    this.currentTargetId = targetId ?? null;
    this.pendingTopHide = view === 'top';
    this.hallScene?.setTopView(view === 'top');
    this.viewCtrl?.setView(view, targetId);
  }
  startHeroSequence(reducedMotion: boolean, onCardsReady?: () => void): void {
    this.heroMotion = createHeroMotionState(reducedMotion);
    this.heroCardsCb = onCardsReady;
    if (reducedMotion && this.heroHallConfig) {
      if (this.renderer) this.renderer.toneMappingExposure = ENGINE_RENDERER_CONFIG.exposure;
      this.postPipeline?.setBloomFactor(1);
      onCardsReady?.();
    }
  }
  stopHeroSequence(): void {
    if (this.heroMotion) stopHeroDrift(this.heroMotion);
    if (this.renderer) this.renderer.toneMappingExposure = ENGINE_RENDERER_CONFIG.exposure;
    this.postPipeline?.setBloomFactor(1);
    const cb = this.heroCardsCb;
    this.heroCardsCb = undefined;
    cb?.();
  }
  focusTable(tableId: string): void { this.selectTable(tableId); this.setView('table', tableId); }
  focusWarning(violation: Violation, plan: Plan | null = this.currentPlan): void {
    const tid = violation.tableId ?? plan?.assignments.find((a) => violation.guestIds.includes(a.guestId))?.tableId;
    if (tid) this.focusTable(tid);
  }
  setSelectedSeatOverlay(seatId: string | null, wheelchair = false): void {
    this.hallScene?.setConeSeat(seatId, wheelchair, this.camera.aspect);
  }
  triggerMovedSeats(seats: SeatRef[]): void { this.hallScene?.triggerMovedSeats(seats); }
  flyToSeat(seatId: string, wheelchair = false): void { this.pendingTopHide = false; this.currentTargetId = seatId; this.viewCtrl?.flyToSeat(seatId, wheelchair); }
  loadShareSeat(seatId: string, wheelchair = false): void { this.currentTargetId = seatId; this.viewCtrl?.loadShareSeat(seatId, wheelchair); }
  triggerAnglePreset(preset: AngleExplorerName): void { this.viewCtrl?.triggerAnglePreset(preset); }
  recentreSeat(): void { this.viewCtrl?.recentreSeat(); }
  setDpadHold(dir: KeyLookInput | null): void { this.viewCtrl?.setDpadHold(dir); }
  setInvertLook(invert: boolean): void { this.viewCtrl?.setInvertLook(invert); }
  stepSeat(delta: 1 | -1): void { this.viewCtrl?.stepSeat(delta); }
  stepTable(delta: 1 | -1): void { this.viewCtrl?.stepTable(delta); }
  selectTable(tableId: string | null): void { this.viewCtrl?.selectTable(tableId); }
  back(): void { this.viewCtrl?.back(); }
  setOverlay(overlays: Partial<EngineOverlays>): void {
    this.overlays = { ...this.overlays, ...overlays };
    if (overlays.zones !== undefined) this.hallScene?.setZonesVisible(overlays.zones);
    if (overlays.winter !== undefined) this.hallScene?.setWinterEnabled(overlays.winter);
    if (overlays.conflicts !== undefined) this.hallScene?.setConflictsEnabled(overlays.conflicts);
    if (overlays.moved !== undefined) this.hallScene?.setMovedEnabled(overlays.moved);
    if (overlays.cone !== undefined) this.hallScene?.setConeEnabled(overlays.cone);
  }
  getPlan(): Plan | null { return this.currentPlan; }
  getView(): EngineView { return this.currentView; }
  getTargetId(): string | null { return this.currentTargetId; }
  getOverlays(): EngineOverlays { return { ...this.overlays }; }

  setQuality(preset: QualityPresetName): void {
    this.quality = preset;
    this.adaptive = createAdaptiveState(this.maxPixelRatio());
    this.lastTickMs = 0;
    this.windowStartMs = 0;
    this.windowFrames = 0;
    const presetSettings = QUALITY_PRESETS[preset];
    this.hallScene?.setQuality(presetSettings);
    this.postPipeline?.setQuality(presetSettings);
    if (this.renderer) {
      this.renderer.setPixelRatio(this.adaptive.pixelRatio);
      this.resize();
    }
    this.updateFpsBadge();
    this.onStats?.(this.getStats());
  }

  /** Pre-compile shaders, upload textures, and render one hidden frame per pose (P3). */
  async warmup(): Promise<void> {
    if (!this.renderer || !this.heroHallConfig || this.disposed) return;
    await warmupHallViews(this.renderer, this.scene, this.camera, this.heroHallConfig, buildTables(this.heroHallConfig), this.postPipeline);
  }
  getQuality(): QualityPresetName { return this.quality; }
  getQualitySettings(): QualitySettings { return { ...QUALITY_PRESETS[this.quality] }; }
  getScene(): THREE.Scene { return this.scene; }
  getCamera(): THREE.PerspectiveCamera { return this.camera; }
  getStats(): EngineStats {
    return { fps: this.fps, pixelRatio: this.adaptive.pixelRatio, quality: this.quality, drawCalls: this.renderer?.info.render.calls ?? 0, triangles: this.renderer?.info.render.triangles ?? 0, webgl2: this.webgl2Supported };
  }

  resize(width?: number, height?: number): void {
    if (!this.renderer) return;
    const w = Math.max(1, Math.floor(width ?? this.container.clientWidth));
    const h = Math.max(1, Math.floor(height ?? this.container.clientHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewCtrl?.resize(w, h);
    this.renderer.setSize(w, h, false);
    this.postPipeline?.resize(w, h, this.adaptive.pixelRatio);
    this.hallScene?.resize(w, h, this.adaptive.pixelRatio);
  }

  renderFrame(nowMs: number = this.now()): void {
    if (!this.renderer || this.disposed) return;

    if (this.lastTickMs === 0) {
      this.lastTickMs = nowMs;
      this.windowStartMs = nowMs;
    }

    const dt = nowMs - this.lastTickMs;
    this.lastTickMs = nowMs;
    const dtSec = clampDt(dt);

    const activeCam = this.viewCtrl ? this.viewCtrl.update(dtSec) : this.camera;
    if (this.heroHallConfig && this.heroMotion && this.heroMotion.phase !== 'stopped') {
      stepAndApplyHeroFrame(this.heroMotion, dtSec, this.heroHallConfig, this.camera, this.renderer, this.postPipeline, this.heroHallConfig.appearance?.exposure ?? ENGINE_RENDERER_CONFIG.exposure, this.heroCardsCb);
    }
    // Skip expensive floor reflector pass while camera moves rapidly (P2 D.3)
    const movingFast = this.hasPrevCam && (activeCam.position.distanceToSquared(this.prevCamPos) > 0.0064 || 1 - Math.abs(activeCam.quaternion.dot(this.prevCamQuat)) > 0.0004);
    this.prevCamPos.copy(activeCam.position);
    this.prevCamQuat.copy(activeCam.quaternion);
    this.hasPrevCam = true;
    this.hallScene?.setCameraMoving(movingFast);
    this.postPipeline?.setCamera(activeCam);
    this.hallScene?.updateNearCamera(activeCam.position);
    this.hallScene?.update(nowMs * 0.001, dtSec);

    if (this.postPipeline) {
      this.postPipeline.render();
    } else {
      this.renderer.render(this.scene, activeCam);
    }

    if (dt > 0 && dt <= MAX_FRAME_DT_MS) this.windowFrames++;
    const elapsed = nowMs - this.windowStartMs;
    if (elapsed >= FPS_SAMPLE_WINDOW_MS && this.windowFrames > 0) {
      this.fps = Math.round((this.windowFrames * 1000) / elapsed);
      const prevRatio = this.adaptive.pixelRatio;
      this.adaptive = stepAdaptiveResolution(this.adaptive, this.fps, elapsed, this.maxPixelRatio());
      if (this.adaptive.pixelRatio !== prevRatio) { this.renderer.setPixelRatio(this.adaptive.pixelRatio); this.resize(); }
      this.windowStartMs = nowMs;
      this.windowFrames = 0;
      this.updateFpsBadge();
      this.onStats?.(this.getStats());
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.unbindVisibility?.();
    this.unbindVisibility = null;
    if (typeof window !== 'undefined') window.removeEventListener('resize', this.onWindowResize);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.viewCtrl?.dispose(); this.viewCtrl = null;
    this.hallScene?.dispose(); this.hallScene = null;
    this.postPipeline?.dispose(); this.postPipeline = null;
    this.renderer?.dispose(); this.renderer = null;
    this.fpsEl?.remove(); this.messageEl?.remove(); this.canvas.remove();
  }

  private maxPixelRatio(): number {
    const dpr = this.devicePixelRatioOverride ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    const raw = effectiveMaxPixelRatio(this.quality, dpr);
    return this.devicePixelRatioOverride === undefined && this.quality === 'high' ? Math.min(raw, 1.5) : raw;
  }
  private now(): number { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

  /** Pause rendering without destroying the WebGL context (H2 Step 1.3). */
  pause(): void { this.paused = true; this.stopLoop(); }
  resume(): void { this.paused = false; this.lastTickMs = 0; if (this.isVisible && !this.disposed && !this.externalLoop) this.startLoop(); }
  isPaused(): boolean { return this.paused; }
  private startLoop(): void {
    if (this.externalLoop || this.paused || typeof requestAnimationFrame !== 'function' || this.rafId !== null || this.disposed) return;
    const tick = (ts: number): void => {
      if (this.disposed || this.paused || this.externalLoop) { this.rafId = null; return; }
      this.renderFrame(ts);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void { if (this.rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId); this.rafId = null; }
  private updateFpsBadge(): void { if (this.fpsEl) this.fpsEl.textContent = formatFpsText(this.fps, this.quality, this.adaptive.pixelRatio); }
  private showMessage(text: string): void {
    if (!this.messageEl) { this.messageEl = createStatusMessageElement(this.container.ownerDocument); this.container.appendChild(this.messageEl); }
    this.messageEl.textContent = text;
  }
  private clearMessage(): void { this.messageEl?.remove(); this.messageEl = null; }
}
