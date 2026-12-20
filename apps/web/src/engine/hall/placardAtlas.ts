import * as THREE from 'three';

export const PLACARD_COLS = 8;
export const PLACARD_ROWS = 5;

function drawPlacardAtlasCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cellW = canvas.width / PLACARD_COLS;
  const cellH = canvas.height / PLACARD_ROWS;

  for (let idx = 0; idx < 40; idx++) {
    const col = idx % PLACARD_COLS;
    const row = Math.floor(idx / PLACARD_COLS);
    const x0 = col * cellW;
    const y0 = row * cellH;

    // Dark maroon-brown card background (PRD 3.6)
    ctx.fillStyle = '#3B2420';
    ctx.fillRect(x0, y0, cellW, cellH);

    // Subtle maroon inner card panel (#7B1426)
    const pad = cellW * 0.07;
    ctx.fillStyle = '#7B1426';
    ctx.fillRect(x0 + pad, y0 + pad, cellW - pad * 2, cellH - pad * 2);

    // Double antique-gold border (#C9A24B)
    ctx.strokeStyle = '#C9A24B';
    ctx.lineWidth = Math.max(2, cellW * 0.028);
    ctx.strokeRect(x0 + pad, y0 + pad, cellW - pad * 2, cellH - pad * 2);

    const innerPad = cellW * 0.13;
    ctx.lineWidth = Math.max(1, cellW * 0.012);
    ctx.strokeRect(x0 + innerPad, y0 + innerPad, cellW - innerPad * 2, cellH - innerPad * 2);

    // Young Serif display font from DESIGN 4: small italic 'Table' above large number
    ctx.fillStyle = '#F5ECDD';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `italic ${Math.round(cellH * 0.18)}px "Young Serif", Georgia, serif`;
    ctx.fillText('Table', x0 + cellW * 0.5, y0 + cellH * 0.33);

    const numStr = String(idx + 1).padStart(2, '0');
    ctx.fillStyle = '#F5ECDD';
    ctx.font = `${Math.round(cellH * 0.36)}px "Young Serif", Georgia, serif`;
    ctx.fillText(numStr, x0 + cellW * 0.5, y0 + cellH * 0.66);
  }
}

export function createPlacardMaterial(
  textureSize: number,
  loadTextures: boolean,
): { material: THREE.MeshStandardMaterial; texture: THREE.CanvasTexture | null } {
  let texture: THREE.CanvasTexture | null = null;

  if (loadTextures && typeof document !== 'undefined') {
    const atlasW = textureSize >= 2048 ? 2048 : textureSize >= 1024 ? 1024 : 512;
    const atlasH = Math.round((atlasW * PLACARD_ROWS) / PLACARD_COLS);
    const canvas = document.createElement('canvas');
    canvas.width = atlasW;
    canvas.height = atlasH;
    drawPlacardAtlasCanvas(canvas);

    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      void document.fonts.ready.then(() => {
        drawPlacardAtlasCanvas(canvas);
        if (texture) texture.needsUpdate = true;
      });
    }
  }

  const material = new THREE.MeshStandardMaterial({
    color: texture ? 0xffffff : 0x7b1426,
    map: texture,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aAtlasOffset;
varying vec2 vAtlasUv;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
vAtlasUv = uv * vec2(${(1 / PLACARD_COLS).toFixed(6)}, ${(1 / PLACARD_ROWS).toFixed(6)}) + aAtlasOffset;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vAtlasUv;`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
vec4 sampledDiffuseColor = texture2D( map, vAtlasUv );
diffuseColor *= sampledDiffuseColor;
#endif`,
      );
  };

  return { material, texture };
}

/** Soft radial brown alpha texture for contact blob shadows under tables & chairs (PRD 5.5). */
export function createContactShadowTexture(loadTextures: boolean): THREE.CanvasTexture | null {
  if (!loadTextures || typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(59, 36, 32, 0.36)');
  grad.addColorStop(0.55, 'rgba(59, 36, 32, 0.16)');
  grad.addColorStop(1, 'rgba(59, 36, 32, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
