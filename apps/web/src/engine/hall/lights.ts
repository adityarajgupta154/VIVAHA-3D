import type { AppearanceConfig, HallConfig } from '@vivaha/shared';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { QualitySettings } from '../quality';

export const FOG_CONFIG = {
  color: 0xf3d9b8,
  density: 0.012,
} as const;

export const BLOOM_CONFIG = {
  strength: 0.55,
  radius: 0.6,
  threshold: 0.82,
} as const;

export function parseHexColor(hex: string | undefined, fallback: number): number {
  if (!hex) return fallback;
  const cleaned = hex.trim().replace(/^#|^0x/i, '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function resolveFogSettings(appearance?: AppearanceConfig): { color: number; density: number } {
  return {
    color: parseHexColor(appearance?.fogColor, FOG_CONFIG.color),
    density: appearance?.fogDensity ?? FOG_CONFIG.density,
  };
}

export interface HallLightingSetup {
  setQuality: (quality: QualitySettings) => void;
  setCameraMoving: (moving: boolean) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export interface SetupLightingOptions {
  renderer?: THREE.WebGLRenderer | null;
  useReflector?: boolean;
}

/**
 * Linear-HDR floor reflector shader.
 * Intentionally omits <tonemapping_fragment> and <colorspace_fragment> so OutputPass runs both EXACTLY ONCE (P2 A.1).
 */
const FLOOR_REFLECTOR_SHADER = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uMix: { value: 0.25 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uMix;
    varying vec4 vUv;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2DProj( tDiffuse, vUv );
      gl_FragColor = vec4( base.rgb * color, uMix );
    }
  `,
};

function createFloorReflector(config: HallConfig, mix: number): Reflector {
  const geo = new THREE.PlaneGeometry(config.hall.width, config.hall.depth);
  const shader = {
    uniforms: THREE.UniformsUtils.clone(FLOOR_REFLECTOR_SHADER.uniforms),
    vertexShader: FLOOR_REFLECTOR_SHADER.vertexShader,
    fragmentShader: FLOOR_REFLECTOR_SHADER.fragmentShader,
  };
  shader.uniforms.uMix.value = mix;

  const reflector = new Reflector(geo, {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0xd9bfa0,
    shader,
  });
  reflector.name = 'hall-floor-reflector';
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.002;
  const mat = reflector.material as THREE.ShaderMaterial;
  mat.transparent = true;
  mat.depthWrite = false;
  return reflector;
}

export function setupHallLighting(
  scene: THREE.Scene,
  config: HallConfig,
  initialQuality: QualitySettings,
  options: SetupLightingOptions = {},
): HallLightingSetup {
  const fogSettings = resolveFogSettings(config.appearance);
  scene.fog = new THREE.FogExp2(fogSettings.color, fogSettings.density);

  const createdObjects: THREE.Object3D[] = [];
  let envRT: THREE.WebGLRenderTarget | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;

  if (options.renderer) {
    pmrem = new THREE.PMREMGenerator(options.renderer);
    const room = new RoomEnvironment();
    envRT = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = config.appearance?.envIntensity ?? 0.14;
  }

  // 3 warm 2700 K stage spotlights without shadows (PRD 5.5)
  const stageGroup = new THREE.Group();
  stageGroup.name = 'hall-stage-lights';
  const spotSpecs: ReadonlyArray<{ pos: [number, number, number]; target: [number, number, number]; intensity: number }> = [
    { pos: [0, 7.6, -7.2], target: [0, 1.4, -12.5], intensity: 28 },
    { pos: [-5.5, 7.2, -7.5], target: [-1.5, 1.8, -12.0], intensity: 16 },
    { pos: [5.5, 7.2, -7.5], target: [1.5, 1.8, -12.0], intensity: 16 },
  ];

  for (const spec of spotSpecs) {
    const spot = new THREE.SpotLight(0xffcf8f, spec.intensity, 30, 0.56, 0.72, 1.8);
    spot.castShadow = false;
    spot.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    spot.target.position.set(spec.target[0], spec.target[1], spec.target[2]);
    stageGroup.add(spot, spot.target);
  }

  // At most 6 real warm amber point lights without shadows (PRD 5.5)
  const pointCoords: ReadonlyArray<[number, number, number]> = [
    [-11, 6.2, -2],
    [11, 6.2, -2],
    [-11, 6.2, 6],
    [11, 6.2, 6],
    [0, 6.2, 0],
    [0, 6.2, 9],
  ];
  for (const [x, y, z] of pointCoords) {
    const pt = new THREE.PointLight(0xffbe73, 18, 26, 1.85);
    pt.castShadow = false;
    pt.position.set(x, y, z);
    stageGroup.add(pt);
  }
  scene.add(stageGroup);
  createdObjects.push(stageGroup);

  const shouldReflector = options.useReflector ?? Boolean(options.renderer);
  const reflectorMix = config.appearance?.reflectorMix ?? 0.25;
  const reflector = shouldReflector ? createFloorReflector(config, reflectorMix) : null;
  let wantReflector = initialQuality.floorReflector;
  let cameraMoving = false;

  const syncReflector = (): void => {
    if (reflector) {
      reflector.visible = wantReflector && !cameraMoving;
    }
  };

  if (reflector) {
    syncReflector();
    scene.add(reflector);
    createdObjects.push(reflector);
  }

  return {
    setQuality: (q: QualitySettings) => {
      wantReflector = q.floorReflector;
      syncReflector();
    },
    setCameraMoving: (moving: boolean) => {
      if (cameraMoving === moving) return;
      cameraMoving = moving;
      syncReflector();
    },
    resize: (width: number, height: number, pixelRatio: number) => {
      if (!reflector) return;
      const rw = Math.max(1, Math.floor(width * pixelRatio * 0.5));
      const rh = Math.max(1, Math.floor(height * pixelRatio * 0.5));
      reflector.getRenderTarget().setSize(rw, rh);
    },
    dispose: () => {
      for (const obj of createdObjects) scene.remove(obj);
      if (reflector) {
        reflector.geometry.dispose();
        (reflector.material as THREE.Material).dispose();
        reflector.dispose();
      }
      if (envRT) {
        scene.environment = null;
        envRT.dispose();
      }
      pmrem?.dispose();
    },
  };
}
