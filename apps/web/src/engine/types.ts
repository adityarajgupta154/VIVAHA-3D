import type { HallConfig, Plan } from '@vivaha/shared';
import type * as THREE from 'three';
import type { QualityPresetName } from './quality';
import type { TopViewProjection } from './topProjection';

export type EngineView = 'side' | 'mandap' | 'top' | 'table' | 'seat';

export interface EngineOverlays {
  winter: boolean;
  zones: boolean;
  conflicts: boolean;
  moved: boolean;
  cone: boolean;
}

export interface EngineStats {
  fps: number;
  pixelRatio: number;
  quality: QualityPresetName;
  drawCalls: number;
  triangles: number;
  webgl2: boolean;
}

export type RendererFactory = (
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
) => THREE.WebGLRenderer;

export interface HoverTooltipData {
  tableId: string;
  seatId?: string;
  seatIndex?: number;
  x: number;
  y: number;
}

export interface SeatTelemetry {
  seatId: string;
  yaw: number;
  pitch: number;
  fov: number;
  hFovRad: number;
}

export interface HallEngineOptions {
  quality?: QualityPresetName;
  devMode?: boolean;
  devicePixelRatio?: number;
  hallConfig?: HallConfig;
  initialView?: 'side' | 'mandap' | 'top';
  showcaseMode?: boolean;
  /** When true, caller drives renderFrame(ts) from a shared rAF loop (H2 Step 1.5). */
  externalLoop?: boolean;
  keyboardTarget?: HTMLElement | null;
  createRenderer?: RendererFactory;
  onStats?: (stats: EngineStats) => void;
  onHover?: (hover: HoverTooltipData | null) => void;
  onSelectTable?: (tableId: string) => void;
  onSelectSeat?: (seatId: string) => void;
  onViewChange?: (view: EngineView, targetId: string | null) => void;
  onSeatTelemetry?: (telemetry: SeatTelemetry | null) => void;
  onTopProjection?: (projection: TopViewProjection | null) => void;
  onToggleCone?: () => void;
  onToggleWinter?: () => void;
  onContextChange?: (available: boolean) => void;
}

export interface HallEngineContract {
  setPlan(plan: Plan | null): void;
  setView(view: EngineView, targetId?: string): void;
  flyToSeat(seatId: string): void;
  setOverlay(overlays: Partial<EngineOverlays>): void;
  setQuality(preset: QualityPresetName): void;
  dispose(): void;
}
