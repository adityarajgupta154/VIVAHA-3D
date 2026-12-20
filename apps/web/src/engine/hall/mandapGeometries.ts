import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.getAttribute('uv')) {
      const count = out.getAttribute('position').count;
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (out !== g) g.dispose();
    return out;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('Failed to merge mandap geometry parts');
  merged.computeVertexNormals();
  return merged;
}

/** 4.6 m fluted cream column with gold base & capital for the mandap. */
export function createPillarShaftGeometry(height = 4.6): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(0.46, 0.24, 0.46);
  base.translate(0, 0.12, 0);
  const shaft = new THREE.CylinderGeometry(0.15, 0.17, height - 0.44, 16);
  shaft.translate(0, height * 0.5, 0);
  const capital = new THREE.BoxGeometry(0.48, 0.22, 0.48);
  capital.translate(0, height - 0.11, 0);
  return mergeParts([base, shaft, capital]);
}

/** Carved cream-gold mandap loveseat (1.8 x 0.8 x 1.0 m) with blush cushions (PRD 5.4). */
export function createLoveseat(
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mandap-loveseat';

  const creamGoldMat = new THREE.MeshStandardMaterial({ color: 0xf5ecdd, roughness: 0.45, metalness: 0.15 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.34, metalness: 0.72 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xe8a5a5, roughness: 0.78, metalness: 0.02 });
  materials.push(creamGoldMat, goldTrimMat, cushionMat);

  const frameGeo = mergeParts([
    (() => { const g = new THREE.BoxGeometry(1.8, 0.28, 0.8); g.translate(0, 0.24, 0); return g; })(),
    (() => { const g = new THREE.BoxGeometry(1.76, 0.62, 0.12); g.translate(0, 0.64, -0.34); return g; })(),
    (() => { const g = new THREE.BoxGeometry(0.14, 0.48, 0.76); g.translate(-0.83, 0.48, 0); return g; })(),
    (() => { const g = new THREE.BoxGeometry(0.14, 0.48, 0.76); g.translate(0.83, 0.48, 0); return g; })(),
  ]);
  const legsGeo = mergeParts([
    (() => { const g = new THREE.CylinderGeometry(0.04, 0.025, 0.14, 10); g.translate(-0.8, 0.07, 0.32); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.04, 0.025, 0.14, 10); g.translate(0.8, 0.07, 0.32); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.04, 0.025, 0.14, 10); g.translate(-0.8, 0.07, -0.32); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.04, 0.025, 0.14, 10); g.translate(0.8, 0.07, -0.32); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); g.translate(0, 0.94, -0.34); return g; })(),
  ]);
  const cushionGeo = mergeParts([
    (() => { const g = new THREE.BoxGeometry(1.52, 0.14, 0.64); g.translate(0, 0.44, 0.04); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.48, 12); g.rotateX(Math.PI / 2); g.translate(-0.66, 0.56, 0.04); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.48, 12); g.rotateX(Math.PI / 2); g.translate(0.66, 0.56, 0.04); return g; })(),
    (() => { const g = new THREE.BoxGeometry(0.28, 0.24, 0.12); g.rotateX(-0.2); g.translate(-0.34, 0.62, -0.18); return g; })(),
    (() => { const g = new THREE.BoxGeometry(0.28, 0.24, 0.12); g.rotateX(-0.2); g.translate(0.34, 0.62, -0.18); return g; })(),
  ]);
  geometries.push(frameGeo, legsGeo, cushionGeo);

  group.add(
    new THREE.Mesh(frameGeo, creamGoldMat),
    new THREE.Mesh(legsGeo, goldTrimMat),
    new THREE.Mesh(cushionGeo, cushionMat),
  );
  return group;
}

/** 2.2 m potted palm fronds & planter pot (separated cleanly so foliage stays green). */
export function createPalmParts(): {
  potGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
} {
  const pot = new THREE.CylinderGeometry(0.24, 0.18, 0.48, 12);
  pot.translate(0, 0.24, 0);
  const trunk = new THREE.CylinderGeometry(0.045, 0.065, 1.15, 8);
  trunk.translate(0, 0.95, 0);
  const potGeo = mergeParts([pot, trunk]);

  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI * 2) / 8;
    const tilt = i % 2 === 0 ? 0.68 : 0.45;
    const frond = new THREE.ConeGeometry(0.18, 0.95, 5);
    frond.scale(1.0, 1.0, 0.22);
    frond.translate(0, 0.47, 0);
    frond.rotateX(tilt);
    frond.rotateY(yaw);
    frond.translate(0, 1.42, 0);
    fronds.push(frond);
  }
  const foliageGeo = mergeParts(fronds);
  return { potGeo, foliageGeo };
}

export function createFlowerStandGeometry(): THREE.BufferGeometry {
  const base = new THREE.CylinderGeometry(0.22, 0.26, 0.08, 14);
  base.translate(0, 0.04, 0);
  const stem = new THREE.CylinderGeometry(0.045, 0.06, 1.24, 10);
  stem.translate(0, 0.7, 0);
  const bowl = new THREE.CylinderGeometry(0.24, 0.1, 0.16, 14);
  bowl.translate(0, 1.38, 0);
  return mergeParts([base, stem, bowl]);
}

export function createChandelierParts(): {
  frameGeo: THREE.BufferGeometry;
  crystalGeo: THREE.BufferGeometry;
  glowGeo: THREE.BufferGeometry;
} {
  const rod = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8);
  rod.translate(0, 0.95, 0);
  const upperRing = new THREE.TorusGeometry(0.45, 0.028, 8, 24);
  upperRing.rotateX(Math.PI / 2);
  upperRing.translate(0, 0.45, 0);
  const mainRing = new THREE.TorusGeometry(0.75, 0.032, 8, 28);
  mainRing.rotateX(Math.PI / 2);
  mainRing.translate(0, 0.12, 0);
  const lowerRing = new THREE.TorusGeometry(0.38, 0.025, 8, 20);
  lowerRing.rotateX(Math.PI / 2);
  lowerRing.translate(0, -0.18, 0);
  const frameGeo = mergeParts([rod, upperRing, mainRing, lowerRing]);

  const drops: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const drop = new THREE.OctahedronGeometry(0.045, 0);
    drop.scale(0.65, 1.8, 0.65);
    drop.translate(Math.cos(a) * 0.74, -0.02, Math.sin(a) * 0.74);
    drops.push(drop);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10;
    const drop = new THREE.OctahedronGeometry(0.04, 0);
    drop.scale(0.65, 1.6, 0.65);
    drop.translate(Math.cos(a) * 0.44, 0.3, Math.sin(a) * 0.44);
    drops.push(drop);
  }
  const crystalGeo = mergeParts(drops);

  const bulbs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const b = new THREE.SphereGeometry(0.045, 8, 6);
    b.translate(Math.cos(a) * 0.62, 0.22, Math.sin(a) * 0.62);
    bulbs.push(b);
  }
  const glowGeo = mergeParts(bulbs);

  return { frameGeo, crystalGeo, glowGeo };
}

export function createWallSconceParts(): {
  bracketGeo: THREE.BufferGeometry;
  shadeGeo: THREE.BufferGeometry;
} {
  const plate = new THREE.BoxGeometry(0.12, 0.26, 0.03);
  plate.translate(0, 0, 0.015);
  const arm = new THREE.BoxGeometry(0.03, 0.03, 0.16);
  arm.translate(0, -0.04, 0.09);
  const bracketGeo = mergeParts([plate, arm]);

  const shadeGeo = new THREE.CylinderGeometry(0.075, 0.045, 0.16, 10);
  shadeGeo.translate(0, 0.06, 0.16);
  return { bracketGeo, shadeGeo };
}
