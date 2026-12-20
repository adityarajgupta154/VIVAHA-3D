// Pure TypeScript ISO/IEC 18004 QR encoder (Versions 1-6, Error Correction Level L, Byte mode).
// Zero external dependencies (PRD 11.1 rule 6, Gap G6).

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

const VERSIONS: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: readonly number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      res[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return res.slice(data.length);
}

function formatBits(mask: number): number {
  // EC level L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function setModule(
  grid: boolean[][],
  reserved: boolean[][],
  r: number,
  c: number,
  dark: boolean,
): void {
  grid[r][c] = dark;
  reserved[r][c] = true;
}

function placeFinder(grid: boolean[][], reserved: boolean[][], row: number, col: number): void {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setModule(grid, reserved, r, c, inBox && (onRing || inCenter));
    }
  }
}

function placeAlignment(grid: boolean[][], reserved: boolean[][], cy: number, cx: number): void {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(grid, reserved, cy + dr, cx + dc, dark);
    }
  }
}

function reserveFormatAndDark(grid: boolean[][], reserved: boolean[][], version: number): void {
  const n = grid.length;
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = n - 8; i < n; i++) reserved[8][i] = true;
  for (let i = n - 7; i < n; i++) reserved[i][8] = true;
  setModule(grid, reserved, 4 * version + 9, 8, true);
}

function writeFormat(grid: boolean[][], mask: number): void {
  const n = grid.length;
  const bits = formatBits(mask);
  const bitAt = (k: number): boolean => ((bits >> k) & 1) === 1;
  for (let i = 0; i < 6; i++) {
    grid[8][i] = bitAt(14 - i);
    grid[i][8] = bitAt(i);
  }
  grid[8][7] = bitAt(8);
  grid[8][8] = bitAt(7);
  grid[7][8] = bitAt(6);
  for (let i = 0; i < 7; i++) grid[n - 1 - i][8] = bitAt(14 - i);
  for (let i = 0; i < 8; i++) grid[8][n - 8 + i] = bitAt(7 - i);
}

function encodeBytesToCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  const push = (val: number, len: number): void => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);

  const maxBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  const pad = [0xec, 0x11];
  for (let p = 0; codewords.length < spec.dataCodewords; p++) {
    codewords.push(pad[p % 2]);
  }

  const perBlock = spec.dataCodewords / spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = codewords.slice(b * perBlock, (b + 1) * perBlock);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }

  const finalBytes: number[] = [];
  for (let i = 0; i < perBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
  }
  return finalBytes;
}

/** Encode UTF-8 string into an ISO/IEC 18004 QR boolean matrix (Versions 1-6, EC Level L). */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => v.dataCodewords - 2 >= bytes.length);
  if (!spec) {
    throw new Error(`QR text too long (${bytes.length} bytes)`);
  }

  const n = spec.size;
  const grid = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const reserved = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));

  placeFinder(grid, reserved, 0, 0);
  placeFinder(grid, reserved, 0, n - 7);
  placeFinder(grid, reserved, n - 7, 0);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= n - 9) || (r >= n - 9 && c <= 8)) continue;
      placeAlignment(grid, reserved, r, c);
    }
  }
  for (let i = 8; i < n - 8; i++) {
    setModule(grid, reserved, 6, i, i % 2 === 0);
    setModule(grid, reserved, i, 6, i % 2 === 0);
  }
  reserveFormatAndDark(grid, reserved, spec.version);

  const codewords = encodeBytesToCodewords(bytes, spec);
  const allBits: number[] = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) allBits.push((cw >> b) & 1);
  }

  // Choose mask 0..7 balancing dark modules closest to 50%
  let bestGrid = grid;
  let bestMask = 0;
  let bestScore = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = grid.map((row) => [...row]);
    let bitIdx = 0;
    let dir = -1;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const r = dir === -1 ? n - 1 - step : step;
        for (const c of [col, col - 1]) {
          if (reserved[r][c]) continue;
          const rawBit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          const flip =
            mask === 0 ? (r + c) % 2 === 0 :
            mask === 1 ? r % 2 === 0 :
            mask === 2 ? c % 3 === 0 :
            mask === 3 ? (r + c) % 3 === 0 :
            mask === 4 ? (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0 :
            mask === 5 ? ((r * c) % 2) + ((r * c) % 3) === 0 :
            mask === 6 ? (((r * c) % 2) + ((r * c) % 3)) % 2 === 0 :
            (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
          candidate[r][c] = flip ? rawBit === 0 : rawBit === 1;
        }
      }
      dir *= -1;
    }
    writeFormat(candidate, mask);
    let darkCount = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (candidate[r][c]) darkCount++;
    const score = Math.abs(darkCount * 2 - n * n);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestGrid = candidate;
    }
  }
  void bestMask;
  return bestGrid;
}

export function qrToSvgPath(matrix: boolean[][]): string {
  const parts: string[] = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) parts.push(`M${c},${r}h1v1h-1z`);
    }
  }
  return parts.join('');
}
