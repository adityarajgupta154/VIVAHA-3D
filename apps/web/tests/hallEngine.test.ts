import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  ADAPTIVE_MIN_PIXEL_RATIO,
  QUALITY_PRESETS,
  createAdaptiveState,
  stepAdaptiveResolution,
} from '../src/engine/quality';
import { ENGINE_RENDERER_CONFIG, HallEngine } from '../src/engine/HallEngine';

describe('PRD 5.6 quality presets and adaptive resolution', () => {
  it('matches the PRD 5.6 preset table exactly', () => {
    expect(QUALITY_PRESETS.high).toEqual({
      pixelRatioCap: 2.0,
      bloom: true,
      floorReflector: true,
      flowerDensity: 1.0,
      fairyLights: 1200,
      placeSettings: 'all',
      antialiasing: 'smaa',
      textureSize: 2048,
    });
    expect(QUALITY_PRESETS.medium).toEqual({
      pixelRatioCap: 1.5,
      bloom: true,
      floorReflector: false,
      flowerDensity: 0.6,
      fairyLights: 600,
      placeSettings: 'all',
      antialiasing: 'fxaa',
      textureSize: 1024,
    });
    expect(QUALITY_PRESETS.low).toEqual({
      pixelRatioCap: 1.0,
      bloom: false,
      floorReflector: false,
      flowerDensity: 0.3,
      fairyLights: 200,
      placeSettings: 'near12m',
      antialiasing: 'none',
      textureSize: 512,
    });
  });

  it('lowers pixel ratio by 0.1 down to 0.7 after 2s under 55 fps, and raises when stable', () => {
    let state = createAdaptiveState(1.0);
    // 1.5s below 55 fps is not enough yet
    state = stepAdaptiveResolution(state, 48, 1500, 1.0);
    expect(state.pixelRatio).toBe(1.0);

    // Crossing 2s under 55 fps drops by 0.1
    state = stepAdaptiveResolution(state, 48, 600, 1.0);
    expect(state.pixelRatio).toBe(0.9);

    // Repeated 2s windows clamp at 0.7
    state = stepAdaptiveResolution(state, 40, 2000, 1.0);
    expect(state.pixelRatio).toBe(0.8);
    state = stepAdaptiveResolution(state, 40, 2000, 1.0);
    expect(state.pixelRatio).toBe(ADAPTIVE_MIN_PIXEL_RATIO);
    state = stepAdaptiveResolution(state, 40, 2000, 1.0);
    expect(state.pixelRatio).toBe(ADAPTIVE_MIN_PIXEL_RATIO);

    // Stable >= 58 fps for 5s steps back up by 0.1 toward maxRatio
    state = stepAdaptiveResolution(state, 60, 5000, 1.0);
    expect(state.pixelRatio).toBe(0.8);
    state = stepAdaptiveResolution(state, 60, 5000, 1.0);
    state = stepAdaptiveResolution(state, 60, 5000, 1.0);
    expect(state.pixelRatio).toBe(1.0);
  });
});

interface MockDomContainer {
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  appended: Array<{ textContent: string | null; role: string | null }>;
}

function makeMockContainer(glContext: unknown): MockDomContainer {
  const appended: Array<{ textContent: string | null; role: string | null }> = [];
  const createEl = (tag: string): Record<string, unknown> => {
    const attrs = new Map<string, string>();
    const el: Record<string, unknown> = {
      tagName: tag.toUpperCase(),
      style: {} as Record<string, string>,
      textContent: '',
      clientWidth: 1280,
      clientHeight: 720,
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      appendChild: (child: { textContent: string | null; getAttribute?: (k: string) => string | null }) => {
        appended.push({
          get textContent() {
            return child.textContent ?? null;
          },
          get role() {
            return child.getAttribute?.('role') ?? null;
          },
        });
        return child;
      },
      remove: vi.fn(),
    };
    return el;
  };

  const canvas = {
    ...createEl('canvas'),
    width: 1280,
    height: 720,
    getContext: vi.fn((kind: string) => (kind === 'webgl2' ? glContext : null)),
  } as unknown as HTMLCanvasElement;

  const container = {
    ...createEl('div'),
    ownerDocument: {
      createElement: (tag: string) => (tag === 'canvas' ? canvas : createEl(tag)),
    },
  } as unknown as HTMLElement;

  return { container, canvas, appended };
}

describe('HallEngine skeleton (PRD 5.5, 5.6, 9.2, 12.4)', () => {
  it('uses PRD 5.5 tone mapping, exposure, sRGB color space, and HemisphereLight constants', () => {
    expect(ENGINE_RENDERER_CONFIG.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(ENGINE_RENDERER_CONFIG.exposure).toBe(1.15);
    expect(ENGINE_RENDERER_CONFIG.outputColorSpace).toBe(THREE.SRGBColorSpace);
    expect(ENGINE_RENDERER_CONFIG.hemiSkyColor).toBe(0xfff1dc);
    expect(ENGINE_RENDERER_CONFIG.hemiGroundColor).toBe(0x6b4a3a);
    expect(ENGINE_RENDERER_CONFIG.hemiIntensity).toBe(0.55);
  });

  it('shows a clear WebGL2 message without throwing when WebGL2 is unavailable', () => {
    const { container, appended } = makeMockContainer(null);
    const engine = new HallEngine(container, { quality: 'high', devMode: false });

    expect(engine.getStats().webgl2).toBe(false);
    expect(appended.some((node) => /WebGL2/i.test(node.textContent ?? ''))).toBe(true);

    // Typed public methods remain safe no-ops when uninitialized
    engine.setPlan(null);
    engine.setView('top');
    engine.flyToSeat('T05-S00');
    engine.setOverlay({ winter: true });
    engine.setQuality('low');
    expect(engine.getQuality()).toBe('low');

    engine.dispose();
  });

  it('configures renderer via injected WebGLRenderer factory and switches presets cleanly', () => {
    const { container, appended } = makeMockContainer({ mockWebGL2: true });
    const fakeRenderer = {
      toneMapping: 0,
      toneMappingExposure: 1,
      outputColorSpace: '',
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
      info: { render: { calls: 0, triangles: 0 } },
    } as unknown as THREE.WebGLRenderer;

    const engine = new HallEngine(container, {
      quality: 'high',
      devMode: true,
      devicePixelRatio: 2,
      createRenderer: () => fakeRenderer,
    });

    expect(engine.getStats().webgl2).toBe(true);
    expect(fakeRenderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(fakeRenderer.toneMappingExposure).toBe(1.15);
    expect(fakeRenderer.outputColorSpace).toBe(THREE.SRGBColorSpace);
    expect(fakeRenderer.setPixelRatio).toHaveBeenCalledWith(2.0);
    expect(appended.some((n) => /FPS/i.test(n.textContent ?? ''))).toBe(true);

    const lights = engine.getScene().children.filter((c) => c instanceof THREE.HemisphereLight);
    expect(lights).toHaveLength(1);
    const hemi = lights[0] as THREE.HemisphereLight;
    expect(hemi.color.getHex()).toBe(0xfff1dc);
    expect(hemi.groundColor.getHex()).toBe(0x6b4a3a);
    expect(hemi.intensity).toBeCloseTo(0.55);

    engine.setQuality('medium');
    expect(fakeRenderer.setPixelRatio).toHaveBeenLastCalledWith(1.5);
    expect(engine.getQualitySettings().fairyLights).toBe(600);

    engine.setQuality('low');
    expect(fakeRenderer.setPixelRatio).toHaveBeenLastCalledWith(1.0);
    expect(engine.getQualitySettings().bloom).toBe(false);

    // Sustained ~40 fps across 2.5s triggers adaptive resolution drop from 1.0 -> 0.9
    for (let t = 25; t <= 2600; t += 25) {
      engine.renderFrame(t);
    }
    expect(engine.getStats().pixelRatio).toBe(0.9);
    expect(fakeRenderer.setPixelRatio).toHaveBeenLastCalledWith(0.9);

    engine.dispose();
  });
});
