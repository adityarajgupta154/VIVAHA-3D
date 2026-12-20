import type { AppearanceConfig } from '@vivaha/shared';
import * as THREE from 'three';

/** Strictly PRD 3.1 / 5.5 colours for the hall shell. */
export const HALL_SHELL_PALETTE = {
  ivory: 0xf5ecdd,
  gold: 0xc9a24b,
  crimson: 0xa31c2e,
  maroon: 0x7b1426,
  warmLight: 0xfff1dc,
} as const;

export interface HallMaterialSet {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  cove: THREE.MeshStandardMaterial;
  door: THREE.MeshStandardMaterial;
  carpet: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  setCarpetAnisotropy: (anisotropy: number) => void;
  dispose: () => void;
}

function createMarbleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#F5ECDD';
  ctx.fillRect(0, 0, size, size);

  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    let x = (i * 73) % size;
    let y = 0;
    ctx.moveTo(x, y);
    for (let step = 1; step <= 8; step++) {
      y = (step / 8) * size;
      x += Math.sin(i * 1.7 + step * 0.9) * 26;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(201, 162, 75, 0.16)' : 'rgba(123, 20, 38, 0.06)';
    ctx.lineWidth = i % 4 === 0 ? 3.5 : 1.4;
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(123, 20, 38, 0.10)';
  ctx.lineWidth = 1.5;
  for (let g = 0; g <= size; g += 128) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Immediate procedural carpet texture matching PRD 3.1 so frame 1 never shows a flat red ribbon. */
function createCarpetFallbackTexture(carpetLength: number, anisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#A31C2E';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7B1426';
  ctx.fillRect(0, 0, 28, h);
  ctx.fillRect(w - 28, 0, 28, h);
  ctx.fillStyle = '#C9A24B';
  ctx.fillRect(28, 0, 14, h);
  ctx.fillRect(w - 42, 0, 14, h);
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 4;
  ctx.strokeRect(56, -4, w - 112, h + 8);
  for (let y = 32; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(w / 2, y - 20);
    ctx.lineTo(w / 2 + 28, y);
    ctx.lineTo(w / 2, y + 20);
    ctx.lineTo(w / 2 - 28, y);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.max(1, Math.round(carpetLength / 4.8)));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHallMaterials(
  carpetLength: number,
  loadTextures: boolean,
  appearance?: AppearanceConfig,
  initialAnisotropy = 8,
): HallMaterialSet {
  const textures: THREE.Texture[] = [];
  let activeCarpetTex: THREE.Texture | null = null;

  const marbleMap = loadTextures ? createMarbleTexture() : null;
  if (marbleMap) {
    marbleMap.anisotropy = initialAnisotropy;
    textures.push(marbleMap);
  }

  const floor = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.ivory,
    map: marbleMap,
    roughness: 0.18,
    metalness: 0.06,
    envMapIntensity: appearance?.floorEnvMapIntensity ?? 0.6,
  });

  const wall = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.ivory,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.25,
  });

  const ceiling = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.ivory,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });

  const gold = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.gold,
    roughness: 0.34,
    metalness: 0.76,
    envMapIntensity: 0.65,
  });

  const cove = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.warmLight,
    emissive: 0xffcf88,
    emissiveIntensity: appearance?.coveEmissive ?? 0.42,
    roughness: 0.4,
  });

  const door = new THREE.MeshStandardMaterial({
    color: HALL_SHELL_PALETTE.maroon,
    roughness: 0.55,
    metalness: 0.08,
  });

  const fallbackCarpet = loadTextures ? createCarpetFallbackTexture(carpetLength, initialAnisotropy) : null;
  if (fallbackCarpet) {
    activeCarpetTex = fallbackCarpet;
    textures.push(fallbackCarpet);
  }

  const carpet = new THREE.MeshStandardMaterial({
    color: fallbackCarpet ? 0xffffff : HALL_SHELL_PALETTE.crimson,
    map: fallbackCarpet,
    roughness: appearance?.carpetRoughness ?? 0.85,
    metalness: 0.0,
    envMapIntensity: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  if (loadTextures && typeof document !== 'undefined') {
    const loader = new THREE.TextureLoader();
    loader.load(
      '/textures/carpet.png',
      (tex) => {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, Math.max(1, Math.round(carpetLength / 4.8)));
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = initialAnisotropy;
        carpet.map = tex;
        carpet.color.setHex(0xffffff);
        carpet.needsUpdate = true;
        activeCarpetTex = tex;
        textures.push(tex);
      },
      undefined,
      () => {
        // Fallback procedural pattern remains active
      },
    );
  }

  const allMaterials = [floor, wall, ceiling, gold, cove, door, carpet];

  return {
    floor,
    wall,
    ceiling,
    gold,
    cove,
    door,
    carpet,
    textures,
    setCarpetAnisotropy: (anisotropy: number) => {
      if (activeCarpetTex) {
        activeCarpetTex.anisotropy = anisotropy;
        activeCarpetTex.needsUpdate = true;
      }
      if (marbleMap) {
        marbleMap.anisotropy = anisotropy;
        marbleMap.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };
}
