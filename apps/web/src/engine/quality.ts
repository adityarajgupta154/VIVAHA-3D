export type QualityPresetName = 'high' | 'medium' | 'low';

export interface QualitySettings {
  pixelRatioCap: number;
  bloom: boolean;
  floorReflector: boolean;
  flowerDensity: number;
  fairyLights: number;
  placeSettings: 'all' | 'near12m';
  antialiasing: 'smaa' | 'fxaa' | 'none';
  textureSize: 2048 | 1024 | 512;
}

/** Exact quality preset values from PRD 5.6. */
export const QUALITY_PRESETS: Record<QualityPresetName, QualitySettings> = {
  high: {
    pixelRatioCap: 2.0,
    bloom: true,
    floorReflector: true,
    flowerDensity: 1.0,
    fairyLights: 1200,
    placeSettings: 'all',
    antialiasing: 'smaa',
    textureSize: 2048,
  },
  medium: {
    pixelRatioCap: 1.5,
    bloom: true,
    floorReflector: false,
    flowerDensity: 0.6,
    fairyLights: 600,
    placeSettings: 'all',
    antialiasing: 'fxaa',
    textureSize: 1024,
  },
  low: {
    pixelRatioCap: 1.0,
    bloom: false,
    floorReflector: false,
    flowerDensity: 0.3,
    fairyLights: 200,
    placeSettings: 'near12m',
    antialiasing: 'none',
    textureSize: 512,
  },
};

export const ADAPTIVE_FPS_LOW = 55;
export const ADAPTIVE_FPS_HIGH = 58;
export const ADAPTIVE_DOWN_DURATION_MS = 2000;
export const ADAPTIVE_UP_DURATION_MS = 5000;
export const ADAPTIVE_MIN_PIXEL_RATIO = 0.7;
export const ADAPTIVE_STEP = 0.1;

export interface AdaptiveState {
  pixelRatio: number;
  lowDurationMs: number;
  highDurationMs: number;
}

export function createAdaptiveState(initialRatio: number): AdaptiveState {
  return {
    pixelRatio: roundRatio(Math.max(ADAPTIVE_MIN_PIXEL_RATIO, initialRatio)),
    lowDurationMs: 0,
    highDurationMs: 0,
  };
}

/** Step adaptive pixel ratio per PRD 5.6 (<55 fps for 2s drops by 0.1 down to 0.7; raises when stable). */
export function stepAdaptiveResolution(
  state: AdaptiveState,
  fps: number,
  dtMs: number,
  maxRatio: number,
): AdaptiveState {
  if (dtMs <= 0) return state;

  if (fps < ADAPTIVE_FPS_LOW) {
    const low = state.lowDurationMs + dtMs;
    if (low >= ADAPTIVE_DOWN_DURATION_MS) {
      return {
        pixelRatio: roundRatio(Math.max(ADAPTIVE_MIN_PIXEL_RATIO, state.pixelRatio - ADAPTIVE_STEP)),
        lowDurationMs: 0,
        highDurationMs: 0,
      };
    }
    return { pixelRatio: state.pixelRatio, lowDurationMs: low, highDurationMs: 0 };
  }

  if (fps >= ADAPTIVE_FPS_HIGH && state.pixelRatio < maxRatio) {
    const high = state.highDurationMs + dtMs;
    if (high >= ADAPTIVE_UP_DURATION_MS) {
      return {
        pixelRatio: roundRatio(Math.min(maxRatio, state.pixelRatio + ADAPTIVE_STEP)),
        lowDurationMs: 0,
        highDurationMs: 0,
      };
    }
    return { pixelRatio: state.pixelRatio, lowDurationMs: 0, highDurationMs: high };
  }

  return { pixelRatio: state.pixelRatio, lowDurationMs: 0, highDurationMs: 0 };
}

export function effectiveMaxPixelRatio(preset: QualityPresetName, devicePixelRatio: number): number {
  const safeDpr = Math.max(1, devicePixelRatio || 1);
  return roundRatio(Math.min(safeDpr, QUALITY_PRESETS[preset].pixelRatioCap));
}

function roundRatio(v: number): number {
  return Math.round(v * 10) / 10;
}
