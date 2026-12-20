import type { AppearanceConfig } from '@vivaha/shared';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import type { QualitySettings } from './quality';
import { BLOOM_CONFIG } from './hall/lights';

const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    darkness: { value: 0.34 },
    offset: { value: 1.12 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float darkness;
    uniform float offset;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
      float vig = clamp(1.0 - dot(uv, uv) * darkness, 0.0, 1.0);
      gl_FragColor = vec4(texel.rgb * vig, texel.a);
    }
  `,
};

export interface PostPipeline {
  render: () => void;
  setCamera: (camera: THREE.Camera) => void;
  setQuality: (q: QualitySettings) => void;
  setAppearance: (appearance?: AppearanceConfig) => void;
  setBloomFactor: (factor: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  initialQuality: QualitySettings,
  initialAppearance?: AppearanceConfig,
): PostPipeline {
  const size = renderer.getSize(new THREE.Vector2());
  const w = Math.max(1, size.x);
  const h = Math.max(1, size.y);
  const pr = renderer.getPixelRatio();

  const renderTarget = new THREE.WebGLRenderTarget(w * pr, h * pr, {
    type: THREE.HalfFloatType,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);

  let baseBloomStrength = initialAppearance?.bloomStrength ?? BLOOM_CONFIG.strength;
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(w, h),
    baseBloomStrength,
    initialAppearance?.bloomRadius ?? BLOOM_CONFIG.radius,
    initialAppearance?.bloomThreshold ?? BLOOM_CONFIG.threshold,
  );
  const vignettePass = new ShaderPass(VignetteShader);
  vignettePass.uniforms.darkness.value = initialAppearance?.vignetteDarkness ?? 0.34;
  vignettePass.uniforms.offset.value = initialAppearance?.vignetteOffset ?? 1.12;
  const outputPass = new OutputPass();
  const smaaPass = new SMAAPass();
  const fxaaPass = new ShaderPass(FXAAShader);

  // Linear HDR passes first -> Vignette -> single ACES/sRGB OutputPass -> screen-space AA
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(vignettePass);
  composer.addPass(outputPass);
  composer.addPass(smaaPass);
  composer.addPass(fxaaPass);

  let activeQuality = initialQuality;

  const syncPassFlags = (): void => {
    bloomPass.enabled = activeQuality.bloom;
    smaaPass.enabled = activeQuality.antialiasing === 'smaa';
    fxaaPass.enabled = activeQuality.antialiasing === 'fxaa';
  };

  const syncResolution = (width: number, height: number, pixelRatio: number): void => {
    const rw = Math.max(1, Math.floor(width));
    const rh = Math.max(1, Math.floor(height));
    composer.setPixelRatio(pixelRatio);
    composer.setSize(rw, rh);
    bloomPass.setSize(rw, rh);
    smaaPass.setSize(rw * pixelRatio, rh * pixelRatio);
    fxaaPass.material.uniforms.resolution.value.set(1 / (rw * pixelRatio), 1 / (rh * pixelRatio));
  };

  syncPassFlags();
  syncResolution(w, h, pr);

  return {
    render: () => {
      if (!activeQuality.bloom && activeQuality.antialiasing === 'none') {
        renderer.render(scene, renderPass.camera);
        return;
      }
      composer.render();
    },
    setCamera: (nextCam: THREE.Camera) => {
      renderPass.camera = nextCam;
    },
    setQuality: (q: QualitySettings) => {
      activeQuality = q;
      syncPassFlags();
    },
    setAppearance: (appearance?: AppearanceConfig) => {
      baseBloomStrength = appearance?.bloomStrength ?? BLOOM_CONFIG.strength;
      bloomPass.strength = baseBloomStrength;
      bloomPass.radius = appearance?.bloomRadius ?? BLOOM_CONFIG.radius;
      bloomPass.threshold = appearance?.bloomThreshold ?? BLOOM_CONFIG.threshold;
      vignettePass.uniforms.darkness.value = appearance?.vignetteDarkness ?? 0.34;
      vignettePass.uniforms.offset.value = appearance?.vignetteOffset ?? 1.12;
    },
    setBloomFactor: (factor: number) => {
      bloomPass.strength = baseBloomStrength * Math.max(0, Math.min(1, factor));
    },
    resize: (width: number, height: number, pixelRatio: number) => {
      syncResolution(width, height, pixelRatio);
    },
    dispose: () => {
      renderTarget.dispose();
      bloomPass.dispose();
      smaaPass.dispose();
      fxaaPass.material.dispose();
      vignettePass.material.dispose();
    },
  };
}
