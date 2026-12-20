import type { ChairDimensions } from '@vivaha/shared';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DEFAULT_CHAIR_DIMS: ChairDimensions = {
  seatHeight: 0.46,
  seatWidth: 0.42,
  seatDepth: 0.42,
  backTop: 0.92,
  backWidth: 0.42,
  sashY: 0.55,
};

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
  if (!merged) throw new Error('Failed to merge furnishing geometry parts');
  merged.computeVertexNormals();
  return merged;
}

/** Ivory floor-length tablecloth cylinder stopping 0.08m above the marble floor (PRD 5.4). */
export function createTableclothGeometry(diameter: number): THREE.BufferGeometry {
  const radius = diameter * 0.5;
  const skirtBottomY = 0.08;
  const height = 0.76 - skirtBottomY;
  const body = new THREE.CylinderGeometry(radius, radius * 1.03, height, 28, 1);
  body.translate(0, skirtBottomY + height * 0.5, 0);
  const topLip = new THREE.CylinderGeometry(radius * 0.99, radius, 0.02, 28, 1);
  topLip.translate(0, 0.755, 0);
  return mergeParts([body, topLip]);
}

function buildDrapedSkirt(w: number, d: number, h: number): THREE.BufferGeometry {
  // 4-sided rounded fabric cover flaring gently from seat (0.42m) to hem near floor (y = 0.02m)
  const bottomY = 0.02;
  const skirtH = h - bottomY;
  const geo = new THREE.CylinderGeometry(1, 1, skirtH, 12, 2, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = 1 - (vy + skirtH * 0.5) / skirtH; // 0 at seat, 1 at hem
    const flare = 1 + t * 0.1;
    // Superellipse exponent shapes round cylinder into soft draped rectangular banquet cover
    const ang = Math.atan2(vz, vx);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const r = Math.hypot(vx, vz);
    if (r > 1e-4) {
      const sq = 1 / Math.max(1e-4, Math.pow(Math.abs(ca) ** 3.2 + Math.abs(sa) ** 3.2, 1 / 3.2));
      pos.setX(i, ca * sq * w * 0.5 * flare);
      pos.setZ(i, sa * sq * d * 0.5 * flare);
    }
    pos.setY(i, bottomY + (vy + skirtH * 0.5));
  }
  const welded = mergeVertices(geo, 1e-4);
  geo.dispose();
  welded.computeVertexNormals();
  return welded;
}

/**
 * Draped banquet chair body facing -Z (backrest at +Z) so rotation.y = -seatFacingYaw faces table centre.
 * Kept strictly <= 300 triangles with smooth normals and top exactly at dims.backTop (0.92 m, below 1.2 m eye height).
 */
export function createChairBodyGeometry(dims: ChairDimensions = DEFAULT_CHAIR_DIMS): THREE.BufferGeometry {
  const skirt = buildDrapedSkirt(dims.seatWidth, dims.seatDepth, dims.seatHeight - 0.01);

  // Softly domed seat cushion edge at dims.seatHeight
  const seatEdge = new THREE.CylinderGeometry(dims.seatWidth * 0.5, dims.seatWidth * 0.52, 0.04, 10, 1);
  seatEdge.scale(1, 1, dims.seatDepth / dims.seatWidth);
  seatEdge.translate(0, dims.seatHeight - 0.01, 0);

  // Softly arched backrest from seat height (0.44m) to exact backTop (0.92m), slight 4-degree recline
  const bw = dims.backWidth;
  const hw = bw * 0.5;
  const backBottom = dims.seatHeight - 0.02;
  const archR = hw;
  const sideTop = Math.max(backBottom + 0.08, dims.backTop - archR * 0.65);

  const shape = new THREE.Shape();
  shape.moveTo(-hw * 1.03, backBottom);
  shape.lineTo(hw * 1.03, backBottom);
  shape.lineTo(hw, sideTop);
  shape.quadraticCurveTo(hw * 0.92, dims.backTop - 0.01, 0, dims.backTop - 0.01);
  shape.quadraticCurveTo(-hw * 0.92, dims.backTop - 0.01, -hw, sideTop);
  shape.closePath();

  const backRaw = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    curveSegments: 5,
  });
  // Center Z thickness around back plane (+Z = seatDepth/2 - 0.02) and recline gently backward
  backRaw.translate(0, -dims.seatHeight, -0.018);
  backRaw.rotateX(0.065);
  backRaw.translate(0, dims.seatHeight, dims.seatDepth * 0.5 - 0.02);

  // Clamp exact top to dims.backTop after recline/bevel so height matches config precisely
  const bPos = backRaw.attributes.position as THREE.BufferAttribute;
  let maxY = -Infinity;
  for (let i = 0; i < bPos.count; i++) maxY = Math.max(maxY, bPos.getY(i));
  const yOverflow = maxY - dims.backTop;
  if (Math.abs(yOverflow) > 1e-4) {
    const scaleY = (dims.backTop - backBottom) / Math.max(1e-4, maxY - backBottom);
    for (let i = 0; i < bPos.count; i++) {
      const y = bPos.getY(i);
      if (y > backBottom) bPos.setY(i, backBottom + (y - backBottom) * scaleY);
    }
  }

  const merged = mergeParts([skirt, seatEdge, backRaw]);
  merged.computeBoundingBox();
  return merged;
}

/** Maroon sash wrap (#7B1426) centered at dims.sashY (0.55 m) with sculpted bow loops and two short tails on back (+Z). */
export function createChairBowGeometry(dims: ChairDimensions = DEFAULT_CHAIR_DIMS): THREE.BufferGeometry {
  const sy = dims.sashY;
  const bz = dims.seatDepth * 0.5 + 0.008;

  const sash = new THREE.CylinderGeometry(dims.backWidth * 0.54, dims.backWidth * 0.55, 0.095, 8, 1);
  sash.scale(1, 1, 0.145);
  sash.translate(0, sy, bz - 0.024);

  const knot = new THREE.SphereGeometry(0.032, 6, 4);
  knot.scale(1.15, 0.95, 0.7);
  knot.translate(0, sy, bz + 0.026);

  const leftLoop = new THREE.TorusGeometry(0.044, 0.017, 4, 6, Math.PI * 1.45);
  leftLoop.rotateZ(0.4);
  leftLoop.scale(1.25, 0.78, 0.65);
  leftLoop.translate(-0.06, sy + 0.008, bz + 0.03);

  const rightLoop = new THREE.TorusGeometry(0.044, 0.017, 4, 6, Math.PI * 1.45);
  rightLoop.rotateZ(Math.PI - 0.4);
  rightLoop.scale(1.25, 0.78, 0.65);
  rightLoop.translate(0.06, sy + 0.008, bz + 0.03);

  const tailGeoL = new THREE.CylinderGeometry(0.022, 0.036, 0.17, 4, 1);
  tailGeoL.scale(1, 1, 0.25);
  tailGeoL.rotateZ(-0.22);
  tailGeoL.translate(-0.038, sy - 0.09, bz + 0.022);

  const tailGeoR = new THREE.CylinderGeometry(0.022, 0.036, 0.17, 4, 1);
  tailGeoR.scale(1, 1, 0.25);
  tailGeoR.rotateZ(0.22);
  tailGeoR.translate(0.038, sy - 0.09, bz + 0.022);

  return mergeParts([sash, knot, leftLoop, rightLoop, tailGeoL, tailGeoR]);
}

/** Accessible space marker shown only when a wheelchair guest occupies that index (PRD 5.2, G3). */
export function createWheelchairMarkerGeometry(): THREE.BufferGeometry {
  const ring = new THREE.RingGeometry(0.32, 0.4, 24);
  ring.rotateX(-Math.PI / 2);
  ring.translate(0, 0.015, 0);

  const pad = new THREE.CylinderGeometry(0.29, 0.29, 0.016, 24);
  pad.translate(0, 0.012, 0);

  // Subtle backrest rail & side wheels to read clearly in perspective & Top views
  const leftWheel = new THREE.TorusGeometry(0.2, 0.025, 8, 20);
  leftWheel.rotateY(Math.PI / 2);
  leftWheel.translate(-0.24, 0.22, 0.04);

  const rightWheel = new THREE.TorusGeometry(0.2, 0.025, 8, 20);
  rightWheel.rotateY(Math.PI / 2);
  rightWheel.translate(0.24, 0.22, 0.04);

  const seatBase = new THREE.BoxGeometry(0.4, 0.04, 0.4);
  seatBase.translate(0, 0.42, 0);

  const backRest = new THREE.BoxGeometry(0.4, 0.36, 0.04);
  backRest.translate(0, 0.62, 0.18);

  return mergeParts([ring, pad, leftWheel, rightWheel, seatBase, backRest]);
}

/** Antique-gold lathe centrepiece urn (height ~0.35 m, PRD 5.4). */
export function createUrnGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.1, 0.0),
    new THREE.Vector2(0.1, 0.03),
    new THREE.Vector2(0.04, 0.08),
    new THREE.Vector2(0.055, 0.14),
    new THREE.Vector2(0.135, 0.23),
    new THREE.Vector2(0.145, 0.29),
    new THREE.Vector2(0.11, 0.33),
    new THREE.Vector2(0.13, 0.35),
    new THREE.Vector2(0.0, 0.35),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

export function createLanternFrameGeometry(): THREE.BufferGeometry {
  const base = new THREE.CylinderGeometry(0.075, 0.085, 0.025, 6);
  base.translate(0, 0.0125, 0);

  const cap = new THREE.CylinderGeometry(0.03, 0.078, 0.045, 6);
  cap.translate(0, 0.205, 0);

  const posts: THREE.BufferGeometry[] = [base, cap];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const post = new THREE.CylinderGeometry(0.008, 0.008, 0.165, 6);
    post.translate(Math.cos(a) * 0.06, 0.105, Math.sin(a) * 0.06);
    posts.push(post);
  }
  return mergeParts(posts);
}

/** Paired wine & water glasses merged into one instanced mesh per seat (PRD 5.4). */
export function createPairedGlassesGeometry(): THREE.BufferGeometry {
  const makeGlass = (x: number, z: number, height: number, bowlR: number): THREE.BufferGeometry[] => {
    const foot = new THREE.CylinderGeometry(0.028, 0.03, 0.008, 12);
    foot.translate(x, 0.004, z);
    const stem = new THREE.CylinderGeometry(0.006, 0.007, height * 0.45, 8);
    stem.translate(x, height * 0.24, z);
    const bowl = new THREE.CylinderGeometry(bowlR, bowlR * 0.65, height * 0.48, 12);
    bowl.translate(x, height * 0.72, z);
    return [foot, stem, bowl];
  };

  return mergeParts([
    ...makeGlass(0.08, -0.09, 0.16, 0.03),
    ...makeGlass(0.14, -0.05, 0.135, 0.032),
  ]);
}
