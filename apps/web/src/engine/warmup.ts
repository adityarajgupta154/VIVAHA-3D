import type { HallConfig, TableDef } from '@vivaha/shared';
import type * as THREE from 'three';
import { getViewPose, poseUpVector, type ViewSpec } from '../camera/presets';
import type { PostPipeline } from './postprocessing';

const WARMUP_SPECS: readonly ViewSpec[] = [
  { view: 'mandap' },
  { view: 'side' },
  { view: 'top' },
  { view: 'table', tableId: 'T05' },
  { view: 'seat', seatId: 'T05-S00' },
];

/** Pre-compile shaders, upload textures, and render one hidden frame per pose during splash. */
export async function warmupHallViews(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  perspCam: THREE.PerspectiveCamera,
  config: HallConfig,
  tables: TableDef[],
  postPipeline: PostPipeline | null,
): Promise<void> {
  const savedPos = perspCam.position.clone();
  const savedUp = perspCam.up.clone();
  const savedQuat = perspCam.quaternion.clone();
  const savedFov = perspCam.fov;

  try {
    if (typeof renderer.compileAsync === 'function') {
      await renderer.compileAsync(scene, perspCam);
    } else if (typeof renderer.compile === 'function') {
      renderer.compile(scene, perspCam);
    }

    if (typeof renderer.initTexture === 'function') {
      const seen = new Set<THREE.Texture>();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const rec = mat as unknown as Record<string, unknown>;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'alphaMap']) {
            const val = rec[key];
            if (val && typeof val === 'object' && (val as THREE.Texture).isTexture && !seen.has(val as THREE.Texture)) {
              seen.add(val as THREE.Texture);
              renderer.initTexture(val as THREE.Texture);
            }
          }
        }
      });
    }

    // Render one frame per view pose to populate shader/render-target caches before the first flight.
    for (const spec of WARMUP_SPECS) {
      const pose = getViewPose(spec, config, tables);
      const up = poseUpVector(pose);
      perspCam.fov = pose.fov;
      perspCam.position.set(pose.position[0], pose.position[1], pose.position[2]);
      perspCam.up.set(up[0], up[1], up[2]);
      perspCam.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      perspCam.updateProjectionMatrix();
      if (postPipeline) {
        postPipeline.setCamera(perspCam);
        postPipeline.render();
      } else {
        renderer.render(scene, perspCam);
      }
    }
  } finally {
    perspCam.position.copy(savedPos);
    perspCam.up.copy(savedUp);
    perspCam.quaternion.copy(savedQuat);
    perspCam.fov = savedFov;
    perspCam.updateProjectionMatrix();
    postPipeline?.setCamera(perspCam);
  }
}
