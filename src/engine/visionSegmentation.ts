import { Clip } from '../types/vexora';
import { clamp, hexToRgb, lerp, rgbToHsv } from '../utils/math';

export type DetectedEyeColorName = 'Blue' | 'Green' | 'Brown' | 'Hazel' | 'Grey';
export type DetectedHairColorName = 'Black' | 'Blonde' | 'Brown' | 'Red' | 'White' | 'Colored';

export interface EyeAnchor {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  irisRadius: number; // normalized to width
  pupilRadius: number; // normalized to width
  openness: number; // 0..1 (blink state: 0 = closed, 1 = wide open)
  confidence: number; // 0..1
}

export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
  confidence: number;
}

export interface EyeDetectionResult {
  detected: boolean;
  confidence: number;
  faceBox: FaceBox | null;
  leftEye: EyeAnchor | null;
  rightEye: EyeAnchor | null;
  colorName: DetectedEyeColorName;
  glowHex: string;
  secondaryHex?: string; // used for Hazel green + gold blend
  usedManual: boolean;
  reason: string;
}

export interface HairSegmentationResult {
  detected: boolean;
  confidence: number;
  faceBox: FaceBox | null;
  maskWidth: number;
  maskHeight: number;
  hairMask: Float32Array; // 0..1 hair mask
  strandMask: Float32Array; // 0..1 strand ridge detail
  skinMask: Float32Array; // 0..1 protected face/skin mask
  hairCentroidX: number; // normalized 0..1
  hairCentroidY: number; // normalized 0..1
  colorName: DetectedHairColorName;
  glowHex: string;
  usedManual: boolean;
  reason: string;
}

export interface VisionEffectStatusReport {
  effectType: 'eye-glow' | 'hair-glow';
  detected: boolean;
  confidence: number;
  colorName: string;
  glowHex: string;
  usedManual: boolean;
  reason: string;
  blinkLeft?: number;
  blinkRight?: number;
  updatedAt: number;
}

interface EyeTemporalState {
  time: number;
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  leftOpenness: number;
  rightOpenness: number;
  leftPatch: Float32Array | null;
  rightPatch: Float32Array | null;
  patchW: number;
  colorName: DetectedEyeColorName;
  glowHex: string;
  secondaryHex?: string;
}

interface HairTemporalState {
  time: number;
  centroidX: number;
  centroidY: number;
  colorName: DetectedHairColorName;
  glowHex: string;
}

const eyeTemporalCache = new Map<string, EyeTemporalState>();
const hairTemporalCache = new Map<string, HairTemporalState>();
const visionStatusRegistry = new Map<string, VisionEffectStatusReport>();
const statusListeners = new Set<() => void>();

let _visionDownsampleCanvas: HTMLCanvasElement | null = null;
let _glowMaskCanvas: HTMLCanvasElement | null = null;
let _glowLayerCanvas: HTMLCanvasElement | null = null;
let _glowBlurCanvas: HTMLCanvasElement | null = null;

function getOffscreen(
  slot: 'downsample' | 'mask' | 'layer' | 'blur',
  w: number,
  h: number
): HTMLCanvasElement {
  const tw = Math.max(1, Math.round(w));
  const th = Math.max(1, Math.round(h));
  let cur: HTMLCanvasElement | null =
    slot === 'downsample'
      ? _visionDownsampleCanvas
      : slot === 'mask'
        ? _glowMaskCanvas
        : slot === 'layer'
          ? _glowLayerCanvas
          : _glowBlurCanvas;

  if (!cur) cur = document.createElement('canvas');
  if (cur.width !== tw || cur.height !== th) {
    cur.width = tw;
    cur.height = th;
  }
  if (slot === 'downsample') _visionDownsampleCanvas = cur;
  else if (slot === 'mask') _glowMaskCanvas = cur;
  else if (slot === 'layer') _glowLayerCanvas = cur;
  else _glowBlurCanvas = cur;
  return cur;
}

function numParam(p: Record<string, number | boolean | string>, key: string, fallback: number): number {
  const v = Number(p?.[key]);
  return Number.isFinite(v) ? v : fallback;
}

function boolParam(p: Record<string, number | boolean | string>, key: string, fallback: boolean): boolean {
  if (typeof p?.[key] === 'boolean') return p[key] as boolean;
  return fallback;
}

function strParam(p: Record<string, number | boolean | string>, key: string, fallback: string): string {
  return typeof p?.[key] === 'string' ? (p[key] as string) : fallback;
}

function notifyVisionStatus(key: string, report: VisionEffectStatusReport): void {
  visionStatusRegistry.set(key, report);
  visionStatusRegistry.set(report.effectType, report);
  statusListeners.forEach((fn) => fn());
}

export function getVisionDetectionStatus(keyOrType: string): VisionEffectStatusReport | null {
  return visionStatusRegistry.get(keyOrType) || null;
}

export function subscribeVisionStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function adjustColorSaturation(hex: string, satPct: number): { r: number; g: number; b: number } {
  const { r, g, b } = hexToRgb(hex);
  const satScale = clamp(satPct / 100, 0, 2.2);
  const l = r * 0.299 + g * 0.587 + b * 0.114;
  return {
    r: clamp(l + (r - l) * satScale, 0, 255),
    g: clamp(l + (g - l) * satScale, 0, 255),
    b: clamp(l + (b - l) * satScale, 0, 255),
  };
}

/**
 * Multi-tone YCbCr + HSV skin likelihood detector covering fair, olive, tan, and deep skin tones
 * while rejecting saturated greens/blues/cyans/magentas and pure studio blacks/whites.
 */
function computeSkinProbability(r: number, g: number, b: number): number {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (maxC < 38 || maxC - minC < 8) return 0;

  // Classic YCbCr skin model + warm-dark extension
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

  const { h, s, v } = rgbToHsv(r, g, b);
  const hueWarm = h <= 44 || h >= 334;
  if (!hueWarm || s < 0.1 || s > 0.64 || v < 0.18) return 0;
  if (v < 0.48 && s > 0.55) return 0;

  // Reject pure red lipstick/crimson or green/blue tint dominance
  if (b > r * 0.96 || g > r * 1.02) return 0;
  if (r <= g) return 0;

  const cbOk = cb >= 74 && cb <= 132;
  const crOk = cr >= 131 && cr <= 180;
  if (!cbOk || !crOk) return 0;

  const cbScore = 1 - Math.abs(cb - 106) / 34;
  const crScore = 1 - Math.abs(cr - 150) / 32;
  const lumWeight = y > 35 && y < 246 ? 1 : 0.45;
  return clamp((cbScore * 0.45 + crScore * 0.55) * lumWeight, 0, 1);
}

/**
 * Locates dominant face candidate bounding box via skin probability map + 2D grid projection.
 */
export function detectFaceCandidate(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): { faceBox: FaceBox | null; skinMap: Float32Array; skinFraction: number } {
  const total = w * h;
  const skinMap = new Float32Array(total);
  let skinSum = 0;

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (rgba[p + 3] < 32) continue;
    const prob = computeSkinProbability(rgba[p], rgba[p + 1], rgba[p + 2]);
    skinMap[i] = prob;
    if (prob > 0.32) skinSum++;
  }

  const skinFraction = skinSum / Math.max(1, total);
  if (skinFraction < 0.015 || skinFraction > 0.92) {
    return { faceBox: null, skinMap, skinFraction };
  }

  // Coarse 12x12 grid density to find largest coherent skin cluster (rejecting isolated tiny specks)
  const gxN = 16;
  const gyN = 16;
  const grid = new Float32Array(gxN * gyN);
  const cellW = w / gxN;
  const cellH = h / gyN;

  for (let y = 0; y < h; y++) {
    const gy = Math.min(gyN - 1, Math.floor(y / cellH));
    for (let x = 0; x < w; x++) {
      const gx = Math.min(gxN - 1, Math.floor(x / cellW));
      grid[gy * gxN + gx] += skinMap[y * w + x];
    }
  }
  const cellPx = Math.max(1, cellW * cellH);
  for (let i = 0; i < grid.length; i++) {
    grid[i] /= cellPx;
  }

  // Find peak seed cell (bias slightly toward upper-center portrait position)
  let bestCell = -1;
  let bestScore = 0;
  for (let gy = 0; gy < gyN; gy++) {
    for (let gx = 0; gx < gxN; gx++) {
      const val = grid[gy * gxN + gx];
      if (val < 0.22) continue;
      // Neighbor smoothness bonus so cohesive face beats noise
      let nbr = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx >= 0 && nx < gxN && ny >= 0 && ny < gyN) {
            nbr += grid[ny * gxN + nx];
          }
        }
      }
      const centerBias = 1 - Math.abs(gx / (gxN - 1) - 0.5) * 0.18;
      const topBias = gy < gyN * 0.78 ? 1.05 : 0.7;
      const score = (val * 0.4 + (nbr / 9) * 0.6) * centerBias * topBias;
      if (score > bestScore) {
        bestScore = score;
        bestCell = gy * gxN + gx;
      }
    }
  }

  if (bestCell < 0 || bestScore < 0.24) {
    return { faceBox: null, skinMap, skinFraction };
  }

  // BFS flood-fill coherent face/head skin cluster on the coarse grid
  const seedX = bestCell % gxN;
  const seedY = Math.floor(bestCell / gxN);
  const visited = new Uint8Array(gxN * gyN);
  const queue: number[] = [bestCell];
  visited[bestCell] = 1;

  let minGx = seedX;
  let maxGx = seedX;
  let minGy = seedY;
  let maxGy = seedY;
  let clusterWeight = 0;

  while (queue.length > 0) {
    const idx = queue.pop()!;
    const cx = idx % gxN;
    const cy = Math.floor(idx / gxN);
    clusterWeight += grid[idx];
    minGx = Math.min(minGx, cx);
    maxGx = Math.max(maxGx, cx);
    minGy = Math.min(minGy, cy);
    maxGy = Math.max(maxGy, cy);

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= gxN || ny < 0 || ny >= gyN) continue;
      const nIdx = ny * gxN + nx;
      if (visited[nIdx]) continue;
      if (grid[nIdx] >= 0.16) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }

  // Convert coarse bounds back to pixel bounds and tighten via skinMap columns/rows
  const rx0 = clamp(Math.floor(minGx * cellW), 0, w - 1);
  const rx1 = clamp(Math.ceil((maxGx + 1) * cellW), 1, w);
  const ry0 = clamp(Math.floor(minGy * cellH), 0, h - 1);
  const ry1 = clamp(Math.ceil((maxGy + 1) * cellH), 1, h);

  let pxMinX = rx1;
  let pxMaxX = rx0;
  let pxMinY = ry1;
  let pxMaxY = ry0;
  let faceSkinSum = 0;

  for (let y = ry0; y < ry1; y++) {
    let rowSkin = 0;
    for (let x = rx0; x < rx1; x++) {
      const p = skinMap[y * w + x];
      if (p > 0.28) {
        rowSkin++;
        faceSkinSum += p;
        if (x < pxMinX) pxMinX = x;
        if (x > pxMaxX) pxMaxX = x;
      }
    }
    if (rowSkin > (rx1 - rx0) * 0.14) {
      if (y < pxMinY) pxMinY = y;
      if (y > pxMaxY) pxMaxY = y;
    }
  }

  const fw = Math.max(1, pxMaxX - pxMinX + 1);
  const fh = Math.max(1, pxMaxY - pxMinY + 1);
  if (fw < w * 0.08 || fh < h * 0.1) {
    return { faceBox: null, skinMap, skinFraction };
  }

  // If neck/chest was attached at bottom, trim face height to realistic cranial ratio when tall
  const cappedFh = fh > fw * 1.55 ? fw * 1.38 : fh;
  const density = faceSkinSum / Math.max(1, fw * cappedFh);
  const confidence = clamp(bestScore * 0.75 + clamp(density * 1.3, 0, 1) * 0.45, 0, 1);

  return {
    faceBox: {
      x: pxMinX / w,
      y: pxMinY / h,
      w: fw / w,
      h: cappedFh / h,
      centerX: (pxMinX + fw * 0.5) / w,
      centerY: (pxMinY + cappedFh * 0.5) / h,
      confidence,
    },
    skinMap,
    skinFraction,
  };
}

/**
 * Classifies natural eye iris color from RGB samples inside the iris annulus.
 */
export function classifyEyeColor(
  samples: { r: number; g: number; b: number }[]
): { colorName: DetectedEyeColorName; glowHex: string; secondaryHex?: string } {
  if (samples.length === 0) {
    return { colorName: 'Brown', glowHex: '#f59e0b' };
  }

  let blueVotes = 0;
  let greenVotes = 0;
  let brownVotes = 0;
  let greyVotes = 0;

  for (const s of samples) {
    const { h, s: sat, v } = rgbToHsv(s.r, s.g, s.b);
    // Skip specular white reflections and very dark shadow/pupil edge noise
    if (v > 0.94 && sat < 0.12) continue;
    if (v < 0.05) continue;

    if (sat < 0.15 && v >= 0.16) {
      greyVotes++;
    } else if (h >= 175 && h <= 265 && sat >= 0.15) {
      blueVotes++;
    } else if (h >= 78 && h < 175 && sat >= 0.16) {
      greenVotes++;
    } else if (h >= 42 && h < 78 && sat >= 0.18) {
      // Olive / golden-green iris hue leans Hazel
      greenVotes += 0.6;
      brownVotes += 0.6;
    } else {
      brownVotes++;
    }
  }

  const total = Math.max(1, blueVotes + greenVotes + brownVotes + greyVotes);
  const blueR = blueVotes / total;
  const greenR = greenVotes / total;
  const brownR = brownVotes / total;
  const greyR = greyVotes / total;

  // Hazel has significant co-presence of green and warm amber/brown tones
  if (greenR >= 0.22 && brownR >= 0.22 && greenR + brownR >= 0.58) {
    return { colorName: 'Hazel', glowHex: '#84cc16', secondaryHex: '#f59e0b' };
  }

  if (blueR >= greenR && blueR >= brownR && blueR >= greyR) {
    return { colorName: 'Blue', glowHex: '#38bdf8' };
  }
  if (greenR >= blueR && greenR >= brownR && greenR >= greyR) {
    return { colorName: 'Green', glowHex: '#22c55e' };
  }
  if (greyR >= blueR && greyR >= greenR && greyR >= brownR) {
    return { colorName: 'Grey', glowHex: '#cbd5e1' };
  }
  return { colorName: 'Brown', glowHex: '#f59e0b' };
}

/**
 * Classifies natural or dyed hair color from RGB samples inside the segmented hair mask.
 */
export function classifyHairColor(
  samples: { r: number; g: number; b: number }[]
): { colorName: DetectedHairColorName; glowHex: string } {
  if (samples.length === 0) {
    return { colorName: 'Brown', glowHex: '#f59e0b' };
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let vividSumR = 0;
  let vividSumG = 0;
  let vividSumB = 0;
  let vividCount = 0;

  let blackCnt = 0;
  let whiteCnt = 0;
  let blondeCnt = 0;
  let redCnt = 0;
  let brownCnt = 0;
  let coloredCnt = 0;

  for (const s of samples) {
    sumR += s.r;
    sumG += s.g;
    sumB += s.b;
    const { h, s: sat, v } = rgbToHsv(s.r, s.g, s.b);

    if (v >= 0.72 && sat <= 0.2) {
      whiteCnt++;
    } else if (v <= 0.2 && sat <= 0.36) {
      blackCnt++;
    } else if (sat >= 0.34 && h > 64 && h < 334) {
      // Non-natural hues (green, cyan, blue, purple, magenta/pink)
      coloredCnt++;
      vividSumR += s.r;
      vividSumG += s.g;
      vividSumB += s.b;
      vividCount++;
    } else if ((h <= 22 || h >= 338) && sat >= 0.35 && v >= 0.22) {
      redCnt++;
    } else if (h >= 34 && h <= 64 && v >= 0.42 && sat >= 0.16) {
      blondeCnt++;
    } else if (v <= 0.62 && (h < 46 || sat <= 0.38)) {
      brownCnt++;
    } else if (v > 0.62 && sat <= 0.34) {
      whiteCnt++;
    } else {
      brownCnt++;
    }
  }

  const n = samples.length;
  const meanR = sumR / n;
  const meanG = sumG / n;
  const meanB = sumB / n;
  const { h: avgH, s: avgS, v: avgV } = rgbToHsv(meanR, meanG, meanB);

  if (coloredCnt / n >= 0.28 && vividCount > 0) {
    // Boost vivid dyed color slightly for luminous glow
    const vr = vividSumR / vividCount;
    const vg = vividSumG / vividCount;
    const vb = vividSumB / vividCount;
    const mx = Math.max(vr, vg, vb, 1);
    const boost = Math.min(2.2, 235 / mx);
    return {
      colorName: 'Colored',
      glowHex: rgbToHex(vr * boost, vg * boost, vb * boost),
    };
  }

  if (whiteCnt / n >= 0.42 || (avgV >= 0.74 && avgS < 0.2)) {
    return { colorName: 'White', glowHex: '#f0f9ff' };
  }
  if (blackCnt / n >= 0.46 || (avgV < 0.21 && avgS < 0.36)) {
    return { colorName: 'Black', glowHex: '#cbd5e1' };
  }
  if (redCnt / n >= 0.32 || ((avgH <= 21 || avgH >= 338) && avgS >= 0.38 && avgV >= 0.24)) {
    return { colorName: 'Red', glowHex: '#fb923c' };
  }
  if (blondeCnt / n >= 0.34 || (avgH >= 34 && avgH <= 64 && avgV >= 0.45 && avgS >= 0.18)) {
    return { colorName: 'Blonde', glowHex: '#fde047' };
  }
  if (brownCnt > 0) {
    return { colorName: 'Brown', glowHex: '#f59e0b' };
  }
  return { colorName: 'Brown', glowHex: '#f59e0b' };
}

function scoreEyeCandidateAt(
  rgba: Uint8ClampedArray,
  skinMap: Float32Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  estIrisPx: number
): { score: number; irisPx: number; pupilPx: number; openness: number } {
  const rIris = clamp(Math.round(estIrisPx), 2, 14);
  const rPupil = Math.max(1, Math.round(rIris * 0.42));

  // Center pupil darkness
  let pupilLumSum = 0;
  let pupilCnt = 0;
  for (let dy = -rPupil; dy <= rPupil; dy++) {
    const yy = clamp(cy + dy, 0, h - 1);
    for (let dx = -rPupil; dx <= rPupil; dx++) {
      if (dx * dx + dy * dy > rPupil * rPupil) continue;
      const xx = clamp(cx + dx, 0, w - 1);
      const p = (yy * w + xx) * 4;
      pupilLumSum += rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
      pupilCnt++;
    }
  }
  const pupilLum = pupilLumSum / Math.max(1, pupilCnt);

  // Iris ring (between pupil and iris outer radius)
  let irisLumSum = 0;
  let irisCnt = 0;
  for (let dy = -rIris; dy <= rIris; dy++) {
    const yy = clamp(cy + dy, 0, h - 1);
    for (let dx = -rIris; dx <= rIris; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= rPupil * rPupil || d2 > rIris * rIris) continue;
      const xx = clamp(cx + dx, 0, w - 1);
      const p = (yy * w + xx) * 4;
      irisLumSum += rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
      irisCnt++;
    }
  }
  const irisLum = irisLumSum / Math.max(1, irisCnt);

  // Horizontal sclera whites flanking left and right of iris (distinguishes eye from eyebrow/freckle!)
  let scleraBright = 0;
  let scleraLowSat = 0;
  let scleraSamples = 0;
  const scleraOffset = Math.max(rIris + 1, Math.round(rIris * 1.38));
  for (const side of [-1, 1]) {
    for (let step = 0; step <= 2; step++) {
      const sx = clamp(cx + side * (scleraOffset + step), 0, w - 1);
      const sy = clamp(cy, 0, h - 1);
      const p = (sy * w + sx) * 4;
      const lum = rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
      const { s } = rgbToHsv(rgba[p], rgba[p + 1], rgba[p + 2]);
      scleraBright += lum;
      if (s < 0.36 && lum > 118) scleraLowSat++;
      scleraSamples++;
    }
  }
  const scleraLum = scleraBright / Math.max(1, scleraSamples);

  // Surrounding skin ring outside eye opening (above & below eye)
  let surroundSkin = 0;
  let surroundLum = 0;
  let surroundCnt = 0;
  const outerY = Math.max(rIris + 2, Math.round(rIris * 1.75));
  for (const syOff of [-outerY, outerY]) {
    for (let dx = -rIris; dx <= rIris; dx++) {
      const xx = clamp(cx + dx, 0, w - 1);
      const yy = clamp(cy + syOff, 0, h - 1);
      const i = yy * w + xx;
      surroundSkin += skinMap[i];
      const p = i * 4;
      surroundLum += rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
      surroundCnt++;
    }
  }
  const avgSurroundSkin = surroundSkin / Math.max(1, surroundCnt);
  const avgSurroundLum = surroundLum / Math.max(1, surroundCnt);

  // Must have darker pupil/iris center than surrounding sclera/skin
  const centerContrast = clamp((scleraLum - pupilLum) / 130, 0, 1.3);
  const skinContrast = clamp((avgSurroundLum - pupilLum) / 110, 0, 1.1);
  const scleraScore = clamp(scleraLowSat / Math.max(1, scleraSamples), 0, 1);

  // Estimate vertical eyelid openness by checking how far bright sclera/iris extends vertically vs horizontally
  let openRows = 0;
  const maxCheckY = Math.max(2, rIris);
  for (let dy = -maxCheckY; dy <= maxCheckY; dy++) {
    const yy = clamp(cy + dy, 0, h - 1);
    const p = (yy * w + cx) * 4;
    const lum = rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
    const isEyePixel = lum < avgSurroundLum * 0.85 || (lum > 140 && skinMap[yy * w + cx] < 0.35);
    if (isEyePixel) openRows++;
  }
  const openness = clamp(openRows / (maxCheckY * 1.45), 0.15, 1);

  // Reject uniform skin or eyebrow (eyebrow has dark horizontal bar + low sclera flanking)
  if (pupilLum > 165 || scleraScore < 0.15) {
    return { score: 0, irisPx: rIris, pupilPx: rPupil, openness: 0.2 };
  }

  const irisRingBonus = irisLum >= pupilLum * 1.04 ? 0.14 : 0.04;
  const score =
    centerContrast * 0.38 +
    skinContrast * 0.24 +
    scleraScore * 0.26 +
    clamp(avgSurroundSkin * 1.3, 0, 1) * 0.12 +
    irisRingBonus;

  return { score, irisPx: rIris, pupilPx: rPupil, openness };
}

function sampleIrisPixels(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  cxNorm: number,
  cyNorm: number,
  irisRadiusNorm: number,
  pupilRadiusNorm: number
): { r: number; g: number; b: number }[] {
  const cx = Math.round(cxNorm * w);
  const cy = Math.round(cyNorm * h);
  const rOut = Math.max(2, Math.round(irisRadiusNorm * w * 0.92));
  const rIn = Math.max(1, Math.round(pupilRadiusNorm * w * 1.05));
  const samples: { r: number; g: number; b: number }[] = [];

  for (let dy = -rOut; dy <= rOut; dy++) {
    const yy = cy + dy;
    if (yy < 0 || yy >= h) continue;
    for (let dx = -rOut; dx <= rOut; dx++) {
      const xx = cx + dx;
      if (xx < 0 || xx >= w) continue;
      const d = Math.hypot(dx, dy);
      if (d < rIn || d > rOut) continue;
      const p = (yy * w + xx) * 4;
      samples.push({ r: rgba[p], g: rgba[p + 1], b: rgba[p + 2] });
    }
  }
  return samples;
}

function extractPatch(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  cxNorm: number,
  cyNorm: number,
  halfSize = 6
): Float32Array {
  const side = halfSize * 2 + 1;
  const patch = new Float32Array(side * side * 3);
  const cx = Math.round(cxNorm * w);
  const cy = Math.round(cyNorm * h);
  let idx = 0;
  for (let dy = -halfSize; dy <= halfSize; dy++) {
    const yy = clamp(cy + dy, 0, h - 1);
    for (let dx = -halfSize; dx <= halfSize; dx++) {
      const xx = clamp(cx + dx, 0, w - 1);
      const p = (yy * w + xx) * 4;
      patch[idx++] = rgba[p];
      patch[idx++] = rgba[p + 1];
      patch[idx++] = rgba[p + 2];
    }
  }
  return patch;
}

function matchPatchSad(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  predXNorm: number,
  predYNorm: number,
  patch: Float32Array,
  halfSize: number,
  searchRadPx: number
): { xNorm: number; yNorm: number; confidence: number } {
  const cx0 = Math.round(predXNorm * w);
  const cy0 = Math.round(predYNorm * h);
  const side = halfSize * 2 + 1;
  let bestSad = Infinity;
  let bestX = cx0;
  let bestY = cy0;

  for (let dy = -searchRadPx; dy <= searchRadPx; dy++) {
    const cy = cy0 + dy;
    if (cy < halfSize || cy >= h - halfSize) continue;
    for (let dx = -searchRadPx; dx <= searchRadPx; dx++) {
      const cx = cx0 + dx;
      if (cx < halfSize || cx >= w - halfSize) continue;
      let sad = 0;
      for (let py = -halfSize; py <= halfSize; py += 2) {
        for (let px = -halfSize; px <= halfSize; px += 2) {
          const fi = ((cy + py) * w + (cx + px)) * 4;
          const ti = ((py + halfSize) * side + (px + halfSize)) * 3;
          sad +=
            Math.abs(rgba[fi] - patch[ti]) +
            Math.abs(rgba[fi + 1] - patch[ti + 1]) +
            Math.abs(rgba[fi + 2] - patch[ti + 2]);
        }
      }
      if (sad < bestSad) {
        bestSad = sad;
        bestX = cx;
        bestY = cy;
      }
    }
  }

  const samples = Math.pow(Math.ceil(side / 2), 2);
  const meanErr = bestSad / Math.max(1, samples * 3 * 255);
  return {
    xNorm: bestX / w,
    yNorm: bestY / h,
    confidence: clamp(1 - meanErr * 3.8, 0, 1),
  };
}

/**
 * Pure RGBA Eye + Iris + Pupil + Blink + Natural Color detector (fully testable offline/Node).
 */
export function detectEyesFromRgba(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  options?: {
    time?: number;
    trackingEnabled?: boolean;
    trackingAccuracy?: number;
    manualCorrection?: boolean;
    leftEyeX?: number;
    leftEyeY?: number;
    rightEyeX?: number;
    rightEyeY?: number;
    eyeSizeScale?: number;
    trackKey?: string;
  }
): EyeDetectionResult {
  const manual = Boolean(options?.manualCorrection);
  const trackingEnabled = options?.trackingEnabled !== false;
  const accuracy = clamp(options?.trackingAccuracy ?? 85, 10, 100);
  const sizeScale = clamp((options?.eyeSizeScale ?? 100) / 100, 0.35, 2.5);
  const time = options?.time ?? 0;
  const trackKey = options?.trackKey || 'default';

  const { faceBox, skinMap } = detectFaceCandidate(rgba, w, h);

  if (manual) {
    const lx = clamp((options?.leftEyeX ?? 43) / 100, 0.04, 0.96);
    const ly = clamp((options?.leftEyeY ?? 41) / 100, 0.04, 0.96);
    const rx = clamp((options?.rightEyeX ?? 57) / 100, 0.04, 0.96);
    const ry = clamp((options?.rightEyeY ?? 41) / 100, 0.04, 0.96);
    const eyeSpan = Math.max(0.06, Math.hypot(rx - lx, ry - ly));
    const estIris = clamp(eyeSpan * 0.16 * sizeScale, 0.014, 0.09);
    const estPupil = estIris * 0.42;

    const lScore = scoreEyeCandidateAt(rgba, skinMap, w, h, Math.round(lx * w), Math.round(ly * h), Math.max(2, estIris * w));
    const rScore = scoreEyeCandidateAt(rgba, skinMap, w, h, Math.round(rx * w), Math.round(ry * h), Math.max(2, estIris * w));

    const irisSamples = [
      ...sampleIrisPixels(rgba, w, h, lx, ly, estIris, estPupil),
      ...sampleIrisPixels(rgba, w, h, rx, ry, estIris, estPupil),
    ];
    const colorInfo = classifyEyeColor(irisSamples);

    return {
      detected: true,
      confidence: 0.95,
      faceBox,
      leftEye: {
        x: lx,
        y: ly,
        irisRadius: estIris,
        pupilRadius: estPupil,
        openness: clamp(Math.max(0.75, lScore.openness), 0, 1),
        confidence: 0.95,
      },
      rightEye: {
        x: rx,
        y: ry,
        irisRadius: estIris,
        pupilRadius: estPupil,
        openness: clamp(Math.max(0.75, rScore.openness), 0, 1),
        confidence: 0.95,
      },
      colorName: colorInfo.colorName,
      glowHex: colorInfo.glowHex,
      secondaryHex: colorInfo.secondaryHex,
      usedManual: true,
      reason: `Manual eye calibration active (${colorInfo.colorName} tone sampled)`,
    };
  }

  if (!faceBox || faceBox.confidence < 0.24) {
    return {
      detected: false,
      confidence: faceBox?.confidence ?? 0,
      faceBox,
      leftEye: null,
      rightEye: null,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      usedManual: false,
      reason: 'No face detected reliably — enable Manual Correction to place eyes manually.',
    };
  }

  // Search independent left & right upper-face ROIs
  const eyeTopY = clamp(Math.floor((faceBox.y + faceBox.h * 0.14) * h), 2, h - 3);
  const eyeBotY = clamp(Math.ceil((faceBox.y + faceBox.h * 0.56) * h), eyeTopY + 4, h - 2);
  const midX = Math.round(faceBox.centerX * w);
  const leftMinX = clamp(Math.floor((faceBox.x + faceBox.w * 0.08) * w), 2, Math.max(3, midX - 2));
  const leftMaxX = clamp(Math.ceil((faceBox.centerX - faceBox.w * 0.04) * w), leftMinX + 2, w - 3);
  const rightMinX = clamp(Math.floor((faceBox.centerX + faceBox.w * 0.04) * w), 2, w - 4);
  const rightMaxX = clamp(Math.ceil((faceBox.x + faceBox.w * 0.92) * w), rightMinX + 2, w - 3);

  const estIrisPx = clamp(Math.round(faceBox.w * w * 0.068 * sizeScale), 2, 12);

  interface Candidate {
    x: number;
    y: number;
    score: number;
    irisPx: number;
    pupilPx: number;
    openness: number;
  }

  const findTopCandidates = (x0: number, x1: number): Candidate[] => {
    const list: Candidate[] = [];
    const step = w > 140 ? 2 : 1;
    for (let y = eyeTopY; y <= eyeBotY; y += step) {
      for (let x = x0; x <= x1; x += step) {
        const res = scoreEyeCandidateAt(rgba, skinMap, w, h, x, y, estIrisPx);
        if (res.score >= 0.34) {
          list.push({ x, y, ...res });
        }
      }
    }
    list.sort((a, b) => b.score - a.score);
    return list.slice(0, 12);
  };

  const leftCands = findTopCandidates(leftMinX, leftMaxX);
  const rightCands = findTopCandidates(rightMinX, rightMaxX);

  let bestPair: { l: Candidate; r: Candidate; pairScore: number } | null = null;
  for (const lc of leftCands) {
    for (const rc of rightCands) {
      const dx = (rc.x - lc.x) / Math.max(1, faceBox.w * w);
      const dy = Math.abs(rc.y - lc.y) / Math.max(1, faceBox.h * h);
      if (dx < 0.2 || dx > 0.78 || dy > 0.16) continue;
      // Symmetry & alignment bonus
      const alignScore = (1 - dy / 0.16) * 0.22;
      const distBonus = (1 - Math.abs(dx - 0.44) / 0.4) * 0.12;
      const total = (lc.score + rc.score) * 0.5 + alignScore + distBonus;
      if (!bestPair || total > bestPair.pairScore) {
        bestPair = { l: lc, r: rc, pairScore: total };
      }
    }
  }

  // Temporal SAD optical tracking blend if enabled and close in time to last tracked frame
  const prev = trackingEnabled ? eyeTemporalCache.get(trackKey) : undefined;
  let lx = bestPair ? bestPair.l.x / w : 0;
  let ly = bestPair ? bestPair.l.y / h : 0;
  let rx = bestPair ? bestPair.r.x / w : 0;
  let ry = bestPair ? bestPair.r.y / h : 0;
  let lIrisNorm = bestPair ? (bestPair.l.irisPx / w) * sizeScale : (estIrisPx / w) * sizeScale;
  let rIrisNorm = bestPair ? (bestPair.r.irisPx / w) * sizeScale : (estIrisPx / w) * sizeScale;
  let lOpen = bestPair ? bestPair.l.openness : 0;
  let rOpen = bestPair ? bestPair.r.openness : 0;
  let confidence = bestPair ? clamp(bestPair.pairScore * 0.92, 0, 1) : 0;

  if (prev && Math.abs(time - prev.time) < 0.65 && Math.abs(time - prev.time) > 0.001 && prev.leftPatch && prev.rightPatch) {
    const searchPx = Math.round(lerp(6, 16, accuracy / 100));
    const lSad = matchPatchSad(rgba, w, h, prev.leftX, prev.leftY, prev.leftPatch, prev.patchW, searchPx);
    const rSad = matchPatchSad(rgba, w, h, prev.rightX, prev.rightY, prev.rightPatch, prev.patchW, searchPx);

    if (lSad.confidence > 0.45 && rSad.confidence > 0.45) {
      if (!bestPair || confidence < 0.52) {
        // Optical tracker maintains independent eye lock smoothly during quick head turns
        lx = lSad.xNorm;
        ly = lSad.yNorm;
        rx = rSad.xNorm;
        ry = rSad.yNorm;
        lOpen = scoreEyeCandidateAt(rgba, skinMap, w, h, Math.round(lx * w), Math.round(ly * h), estIrisPx).openness;
        rOpen = scoreEyeCandidateAt(rgba, skinMap, w, h, Math.round(rx * w), Math.round(ry * h), estIrisPx).openness;
        confidence = Math.max(confidence, (lSad.confidence + rSad.confidence) * 0.46);
      } else {
        const smooth = lerp(0.55, 0.22, accuracy / 100);
        lx = lerp(lx, lSad.xNorm, smooth);
        ly = lerp(ly, lSad.yNorm, smooth);
        rx = lerp(rx, rSad.xNorm, smooth);
        ry = lerp(ry, rSad.yNorm, smooth);
      }
    }
  }

  if (confidence < 0.36 || lx === 0 || rx === 0) {
    return {
      detected: false,
      confidence,
      faceBox,
      leftEye: null,
      rightEye: null,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      usedManual: false,
      reason: 'Could not isolate both eyes reliably — enable Manual Correction to set exact eye anchors.',
    };
  }

  const lPupilNorm = lIrisNorm * 0.42;
  const rPupilNorm = rIrisNorm * 0.42;

  const irisSamples = [
    ...sampleIrisPixels(rgba, w, h, lx, ly, lIrisNorm, lPupilNorm),
    ...sampleIrisPixels(rgba, w, h, rx, ry, rIrisNorm, rPupilNorm),
  ];
  const colorInfo = classifyEyeColor(irisSamples);

  if (trackingEnabled) {
    const patchHalf = clamp(Math.round(estIrisPx * 1.4), 4, 9);
    eyeTemporalCache.set(trackKey, {
      time,
      leftX: lx,
      leftY: ly,
      rightX: rx,
      rightY: ry,
      leftOpenness: lOpen,
      rightOpenness: rOpen,
      leftPatch: extractPatch(rgba, w, h, lx, ly, patchHalf),
      rightPatch: extractPatch(rgba, w, h, rx, ry, patchHalf),
      patchW: patchHalf,
      colorName: colorInfo.colorName,
      glowHex: colorInfo.glowHex,
      secondaryHex: colorInfo.secondaryHex,
    });
  }

  return {
    detected: true,
    confidence,
    faceBox,
    leftEye: {
      x: lx,
      y: ly,
      irisRadius: lIrisNorm,
      pupilRadius: lPupilNorm,
      openness: lOpen,
      confidence,
    },
    rightEye: {
      x: rx,
      y: ry,
      irisRadius: rIrisNorm,
      pupilRadius: rPupilNorm,
      openness: rOpen,
      confidence,
    },
    colorName: colorInfo.colorName,
    glowHex: colorInfo.glowHex,
    secondaryHex: colorInfo.secondaryHex,
    usedManual: false,
    reason: `Eyes tracked independently · ${colorInfo.colorName} iris (${Math.round(confidence * 100)}%)`,
  };
}

/**
 * Pure RGBA Hair Segmentation + Skin/Cloth/Background Separation + Strand Ridge Map (testable offline).
 */
export function segmentHairFromRgba(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  options?: {
    time?: number;
    trackingEnabled?: boolean;
    trackingAccuracy?: number;
    manualCorrection?: boolean;
    hairCenterX?: number;
    hairCenterY?: number;
    hairSpread?: number;
    maskSensitivity?: number;
    trackKey?: string;
  }
): HairSegmentationResult {
  const total = w * h;
  const hairMask = new Float32Array(total);
  const strandMask = new Float32Array(total);
  const manual = Boolean(options?.manualCorrection);
  const trackingEnabled = options?.trackingEnabled !== false;
  const sensitivity = clamp((options?.maskSensitivity ?? 60) / 100, 0.1, 1);
  const spread = clamp((options?.hairSpread ?? 52) / 100, 0.1, 0.95);
  const time = options?.time ?? 0;
  const trackKey = options?.trackKey || 'default';

  const { faceBox, skinMap } = detectFaceCandidate(rgba, w, h);

  // Sample representative face skin tone from center-lower face region (cheek/nose area)
  let faceSkinR = 0, faceSkinG = 0, faceSkinB = 0, faceSkinCnt = 0;
  if (faceBox) {
    const fx0 = clamp(Math.floor((faceBox.x + faceBox.w * 0.25) * w), 0, w - 1);
    const fx1 = clamp(Math.ceil((faceBox.x + faceBox.w * 0.75) * w), 1, w);
    const fy0 = clamp(Math.floor((faceBox.y + faceBox.h * 0.35) * h), 0, h - 1);
    const fy1 = clamp(Math.ceil((faceBox.y + faceBox.h * 0.85) * h), 1, h);
    for (let y = fy0; y < fy1; y++) {
      for (let x = fx0; x < fx1; x++) {
        const idx = y * w + x;
        if (skinMap[idx] > 0.4) {
          const p = idx * 4;
          faceSkinR += rgba[p];
          faceSkinG += rgba[p + 1];
          faceSkinB += rgba[p + 2];
          faceSkinCnt++;
        }
      }
    }
  }
  if (faceSkinCnt > 0) {
    faceSkinR /= faceSkinCnt;
    faceSkinG /= faceSkinCnt;
    faceSkinB /= faceSkinCnt;
  }

  // Build smoothed/dilated skin protection mask so glowing halo never bleeds onto face/eyebrows/neck
  const skinMask = new Float32Array(total);
  const dilateR = Math.max(1, Math.round(Math.min(w, h) * 0.018));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      let mx = skinMap[idx];
      if (mx < 0.3) {
        const nIdx = Math.max(0, y - dilateR) * w + x;
        const sIdx = Math.min(h - 1, y + dilateR) * w + x;
        const wIdx = y * w + Math.max(0, x - dilateR);
        const eIdx = y * w + Math.min(w - 1, x + dilateR);
        mx = Math.max(mx, skinMap[nIdx] * 0.65, skinMap[sIdx] * 0.65, skinMap[wIdx] * 0.65, skinMap[eIdx] * 0.65);
      }
      // If we know the subject's face skin color, warm-toned hair outside skin luminance doesn't count as skin
      if (mx > 0.25 && faceSkinCnt > 12) {
        const p = idx * 4;
        const distToFaceSkin =
          Math.abs(rgba[p] - faceSkinR) +
          Math.abs(rgba[p + 1] - faceSkinG) +
          Math.abs(rgba[p + 2] - faceSkinB);
        if (distToFaceSkin > 88) {
          mx *= 0.25;
        }
      }
      skinMask[idx] = clamp(mx, 0, 1);
    }
  }

  // Sample outer edge pixels to estimate background color palette
  const bgSamples: { r: number; g: number; b: number }[] = [];
  for (let x = 0; x < w; x += 2) {
    const pBot = ((h - 1) * w + x) * 4;
    if (rgba[pBot + 3] > 32 && skinMask[(h - 1) * w + x] < 0.3) {
      bgSamples.push({ r: rgba[pBot], g: rgba[pBot + 1], b: rgba[pBot + 2] });
    }
  }
  for (let y = 0; y < h; y += 2) {
    const pL = (y * w + 0) * 4;
    const pR = (y * w + (w - 1)) * 4;
    if (rgba[pL + 3] > 32 && skinMask[y * w] < 0.3) bgSamples.push({ r: rgba[pL], g: rgba[pL + 1], b: rgba[pL + 2] });
    if (rgba[pR + 3] > 32 && skinMask[y * w + (w - 1)] < 0.3) bgSamples.push({ r: rgba[pR], g: rgba[pR + 1], b: rgba[pR + 2] });
  }

  const isCloseToBg = (r: number, g: number, b: number): boolean => {
    if (bgSamples.length === 0) return false;
    let minDist = Infinity;
    const stride = Math.max(1, Math.floor(bgSamples.length / 24));
    for (let i = 0; i < bgSamples.length; i += stride) {
      const bs = bgSamples[i];
      const d = Math.abs(r - bs.r) + Math.abs(g - bs.g) + Math.abs(b - bs.b);
      if (d < minDist) minDist = d;
    }
    return minDist < lerp(46, 20, sensitivity);
  };

  if (!manual && (!faceBox || faceBox.confidence < 0.24)) {
    return {
      detected: false,
      confidence: faceBox?.confidence ?? 0,
      faceBox,
      maskWidth: w,
      maskHeight: h,
      hairMask,
      strandMask,
      skinMask,
      hairCentroidX: 0.5,
      hairCentroidY: 0.24,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      usedManual: false,
      reason: 'No head/hair contour detected reliably — enable Manual Mask Correction to target hair.',
    };
  }

  // Determine crown + temple seed search bounds
  const prevHair = trackingEnabled ? hairTemporalCache.get(trackKey) : undefined;
  const anchorX = manual
    ? clamp((options?.hairCenterX ?? 50) / 100, 0.05, 0.95)
    : faceBox!.centerX;
  const anchorY = manual
    ? clamp((options?.hairCenterY ?? 24) / 100, 0.05, 0.95)
    : clamp(faceBox!.y - faceBox!.h * 0.14, 0.05, 0.85);

  const seedBoxX0 = manual
    ? clamp(Math.floor((anchorX - spread * 0.45) * w), 0, w - 1)
    : clamp(Math.floor((faceBox!.x - faceBox!.w * 0.25) * w), 0, w - 1);
  const seedBoxX1 = manual
    ? clamp(Math.ceil((anchorX + spread * 0.45) * w), 1, w)
    : clamp(Math.ceil((faceBox!.x + faceBox!.w * 1.25) * w), 1, w);
  const seedBoxY0 = manual
    ? clamp(Math.floor((anchorY - spread * 0.35) * h), 0, h - 1)
    : clamp(Math.floor((faceBox!.y - faceBox!.h * 0.48) * h), 0, h - 1);
  const seedBoxY1 = manual
    ? clamp(Math.ceil((anchorY + spread * 0.4) * h), 1, h)
    : clamp(Math.ceil((faceBox!.y + faceBox!.h * 0.22) * h), 1, h);

  // Collect candidate hair seed pixels around crown & upper temples
  const seedPixels: { x: number; y: number; r: number; g: number; b: number }[] = [];
  for (let y = seedBoxY0; y < seedBoxY1; y++) {
    for (let x = seedBoxX0; x < seedBoxX1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (rgba[p + 3] < 40) continue;
      if (skinMask[idx] > 0.32) continue;
      const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      if (!manual && isCloseToBg(r, g, b)) continue;
      seedPixels.push({ x, y, r, g, b });
    }
  }

  // Also include temple side-bands if crown sits near top crop
  if (!manual && faceBox && seedPixels.length < 24) {
    const tY0 = clamp(Math.floor((faceBox.y + faceBox.h * 0.05) * h), 0, h - 1);
    const tY1 = clamp(Math.ceil((faceBox.y + faceBox.h * 0.72) * h), 1, h);
    const bands: [number, number][] = [
      [clamp(Math.floor((faceBox.x - faceBox.w * 0.32) * w), 0, w - 1), clamp(Math.ceil((faceBox.x + faceBox.w * 0.06) * w), 1, w)],
      [clamp(Math.floor((faceBox.x + faceBox.w * 0.94) * w), 0, w - 1), clamp(Math.ceil((faceBox.x + faceBox.w * 1.32) * w), 1, w)],
    ];
    for (const [bx0, bx1] of bands) {
      for (let y = tY0; y < tY1; y++) {
        for (let x = bx0; x < bx1; x++) {
          const idx = y * w + x;
          const p = idx * 4;
          if (rgba[p + 3] < 40 || skinMask[idx] > 0.32) continue;
          const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
          if (isCloseToBg(r, g, b)) continue;
          seedPixels.push({ x, y, r, g, b });
        }
      }
    }
  }

  if (seedPixels.length < 12) {
    return {
      detected: false,
      confidence: 0.12,
      faceBox,
      maskWidth: w,
      maskHeight: h,
      hairMask,
      strandMask,
      skinMask,
      hairCentroidX: anchorX,
      hairCentroidY: anchorY,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      usedManual: manual,
      reason: 'Could not isolate hair outline from background — adjust Manual Mask Correction.',
    };
  }

  // Compute representative hair color centroid from seed pixels (median-trimmed mean)
  let seedR = 0, seedG = 0, seedB = 0;
  for (const sp of seedPixels) {
    seedR += sp.r;
    seedG += sp.g;
    seedB += sp.b;
  }
  seedR /= seedPixels.length;
  seedG /= seedPixels.length;
  seedB /= seedPixels.length;

  // Compute color tolerance from seed variance + maskSensitivity
  let varSum = 0;
  for (const sp of seedPixels) {
    varSum += Math.abs(sp.r - seedR) + Math.abs(sp.g - seedG) + Math.abs(sp.b - seedB);
  }
  const avgVar = varSum / seedPixels.length;
  const colorThresh = clamp(avgVar * 1.65 + lerp(48, 128, sensitivity), 55, 220);

  // Region-grow connected hair mask starting from matching seed pixels
  const visited = new Uint8Array(total);
  const queueX = new Int16Array(total);
  const queueY = new Int16Array(total);
  let qHead = 0;
  let qTail = 0;

  // Spatial envelope around head/shoulders so hair doesn't leak into far unrelated background
  const envMinX = manual
    ? clamp(Math.floor((anchorX - spread * 0.95) * w), 0, w - 1)
    : clamp(Math.floor((faceBox!.x - faceBox!.w * 0.72) * w), 0, w - 1);
  const envMaxX = manual
    ? clamp(Math.ceil((anchorX + spread * 0.95) * w), 1, w - 1)
    : clamp(Math.ceil((faceBox!.x + faceBox!.w * 1.72) * w), 1, w - 1);
  const envMinY = manual
    ? clamp(Math.floor((anchorY - spread * 0.85) * h), 0, h - 1)
    : clamp(Math.floor((faceBox!.y - faceBox!.h * 0.85) * h), 0, h - 1);
  const envMaxY = manual
    ? clamp(Math.ceil((anchorY + spread * 1.1) * h), 1, h - 1)
    : clamp(Math.ceil((faceBox!.y + faceBox!.h * 1.85) * h), 1, h - 1);

  for (const sp of seedPixels) {
    const d = Math.abs(sp.r - seedR) + Math.abs(sp.g - seedG) + Math.abs(sp.b - seedB);
    if (d <= colorThresh * 1.15) {
      const idx = sp.y * w + sp.x;
      if (!visited[idx]) {
        visited[idx] = 1;
        hairMask[idx] = clamp(1 - d / (colorThresh * 1.4), 0.35, 1);
        queueX[qTail] = sp.x;
        queueY[qTail] = sp.y;
        qTail++;
      }
    }
  }

  // Face interior exclusion ellipse (keeps cheeks, eyes, nose, chin 100% protected)
  const faceInnerCx = faceBox ? faceBox.centerX * w : anchorX * w;
  const faceInnerCy = faceBox ? (faceBox.y + faceBox.h * 0.56) * h : (anchorY + 0.18) * h;
  const faceInnerRx = faceBox ? faceBox.w * w * 0.38 : 0;
  const faceInnerRy = faceBox ? faceBox.h * h * 0.36 : 0;

  // Torso/clothing separation threshold below chin
  const chinY = faceBox ? (faceBox.y + faceBox.h * 1.04) * h : h;

  const hairRgbSamples: { r: number; g: number; b: number }[] = [];
  let sumHx = 0;
  let sumHy = 0;
  let hairWeightSum = 0;

  while (qHead < qTail) {
    const cx = queueX[qHead];
    const cy = queueY[qHead];
    qHead++;

    const cIdx = cy * w + cx;
    const cp = cIdx * 4;
    const cr = rgba[cp], cg = rgba[cp + 1], cb = rgba[cp + 2];

    if (hairRgbSamples.length < 4000) {
      hairRgbSamples.push({ r: cr, g: cg, b: cb });
    }
    const wt = hairMask[cIdx];
    sumHx += cx * wt;
    sumHy += cy * wt;
    hairWeightSum += wt;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < envMinX || nx > envMaxX || ny < envMinY || ny > envMaxY) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;

      const np = nIdx * 4;
      if (rgba[np + 3] < 40) continue;
      if (skinMask[nIdx] > 0.38) continue;

      // Protect interior of face below hairline
      if (faceInnerRx > 0 && ny > faceBox!.y * h + faceBox!.h * h * 0.14) {
        const fx = (nx - faceInnerCx) / faceInnerRx;
        const fy = (ny - faceInnerCy) / faceInnerRy;
        if (fx * fx + fy * fy < 0.88) continue;
      }

      const nr = rgba[np], ng = rgba[np + 1], nb = rgba[np + 2];
      // Check both seed color closeness AND local pixel continuity (allows highlights & shaded hair strands)
      const seedDist = Math.abs(nr - seedR) + Math.abs(ng - seedG) + Math.abs(nb - seedB);
      const localDist = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);

      // Tighten tolerance below chin to prevent bleeding onto similarly colored shirts/clothes
      const belowChinScale = !manual && ny > chinY ? 0.62 : 1.0;
      const maxSeedDist = colorThresh * belowChinScale;
      const maxLocalDist = lerp(42, 92, sensitivity);

      if (seedDist <= maxSeedDist && localDist <= maxLocalDist) {
        if (!manual && isCloseToBg(nr, ng, nb) && seedDist > maxSeedDist * 0.55) continue;
        const prob = clamp(1 - (seedDist / maxSeedDist) * 0.65, 0.25, 1) * (1 - skinMask[nIdx] * 0.85);
        hairMask[nIdx] = prob;
        queueX[qTail] = nx;
        queueY[qTail] = ny;
        qTail++;
      }
    }
  }

  const hairCount = hairRgbSamples.length;
  const minHairPixels = Math.max(18, Math.round(total * 0.006));
  if (hairCount < minHairPixels) {
    return {
      detected: false,
      confidence: 0.2,
      faceBox,
      maskWidth: w,
      maskHeight: h,
      hairMask: new Float32Array(total),
      strandMask,
      skinMask,
      hairCentroidX: anchorX,
      hairCentroidY: anchorY,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      usedManual: manual,
      reason: 'Hair region too small or indistinct — enable Manual Mask Correction.',
    };
  }

  // Compute high-pass directional strand ridge mask inside hair pixels
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (hairMask[idx] <= 0.02) continue;
      const pL = (y * w + (x - 1)) * 4;
      const pR = (y * w + (x + 1)) * 4;
      const pU = ((y - 1) * w + x) * 4;
      const pD = ((y + 1) * w + x) * 4;
      const lumL = rgba[pL] * 0.3 + rgba[pL + 1] * 0.59 + rgba[pL + 2] * 0.11;
      const lumR = rgba[pR] * 0.3 + rgba[pR + 1] * 0.59 + rgba[pR + 2] * 0.11;
      const lumU = rgba[pU] * 0.3 + rgba[pU + 1] * 0.59 + rgba[pU + 2] * 0.11;
      const lumD = rgba[pD] * 0.3 + rgba[pD + 1] * 0.59 + rgba[pD + 2] * 0.11;
      const grad = Math.hypot(lumR - lumL, lumD - lumU);
      strandMask[idx] = clamp(grad / 48, 0.08, 1);
    }
  }

  let hairCentroidX = sumHx / Math.max(1e-4, hairWeightSum) / w;
  let hairCentroidY = sumHy / Math.max(1e-4, hairWeightSum) / h;

  if (prevHair && trackingEnabled && Math.abs(time - prevHair.time) < 0.65 && Math.abs(time - prevHair.time) > 0.001) {
    hairCentroidX = lerp(hairCentroidX, prevHair.centroidX, 0.25);
    hairCentroidY = lerp(hairCentroidY, prevHair.centroidY, 0.25);
  }

  const colorInfo = classifyHairColor(hairRgbSamples);
  const coverageRatio = clamp(hairCount / Math.max(1, total * 0.16), 0.2, 1);
  const confidence = clamp((faceBox ? faceBox.confidence * 0.55 : 0.45) + coverageRatio * 0.45, 0, 1);

  if (trackingEnabled) {
    hairTemporalCache.set(trackKey, {
      time,
      centroidX: hairCentroidX,
      centroidY: hairCentroidY,
      colorName: colorInfo.colorName,
      glowHex: colorInfo.glowHex,
    });
  }

  return {
    detected: true,
    confidence,
    faceBox,
    maskWidth: w,
    maskHeight: h,
    hairMask,
    strandMask,
    skinMask,
    hairCentroidX,
    hairCentroidY,
    colorName: colorInfo.colorName,
    glowHex: colorInfo.glowHex,
    usedManual: manual,
    reason: manual
      ? `Manual hair mask active · ${colorInfo.colorName} tone (${Math.round(confidence * 100)}%)`
      : `Hair outline & strands tracked · ${colorInfo.colorName} hair (${Math.round(confidence * 100)}%)`,
  };
}

function evaluateGlowAnimationFactor(
  mode: string,
  speed: number,
  pulseIntensityPct: number,
  time: number,
  phaseSeed = 0
): number {
  const depth = clamp(pulseIntensityPct / 100, 0, 1);
  if (mode === 'none' || depth <= 0.001) return 1;
  if (mode === 'pulse') {
    const wave = 0.5 + 0.5 * Math.sin(time * speed * Math.PI * 2 + phaseSeed);
    return lerp(1 - depth * 0.55, 1 + depth * 0.55, wave);
  }
  if (mode === 'breathe') {
    const wave = Math.pow(0.5 + 0.5 * Math.sin(time * speed * Math.PI + phaseSeed), 1.6);
    return lerp(1 - depth * 0.6, 1 + depth * 0.45, wave);
  }
  if (mode === 'shimmer') {
    const w1 = 0.5 + 0.5 * Math.sin(time * speed * 5.2 + phaseSeed);
    const w2 = 0.5 + 0.5 * Math.cos(time * speed * 8.7 + phaseSeed * 1.7);
    return lerp(1 - depth * 0.35, 1 + depth * 0.5, w1 * 0.6 + w2 * 0.4);
  }
  if (mode === 'electric') {
    const flick = Math.abs(Math.sin(time * speed * 19.3 + Math.sin(time * 7.1 + phaseSeed) * 3.1));
    return lerp(1 - depth * 0.45, 1 + depth * 0.75, flick);
  }
  if (mode === 'aura-wave' || mode === 'aurora') {
    const wave = 0.5 + 0.5 * Math.sin(time * speed * 2.6 + phaseSeed);
    return lerp(1 - depth * 0.4, 1 + depth * 0.6, wave);
  }
  return 1;
}

/**
 * Applies selective AI-assisted Eye Glow ONLY to detected eyes (iris + inner eye + feathered outer glow)
 * while respecting blinking, pupil protection, natural color detection, and fail-safe confidence rules.
 */
export function applyEyeGlowToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  params: Record<string, number | boolean | string>,
  time: number,
  trackKey = 'default'
): EyeDetectionResult {
  const analysisScale = Math.min(1, 180 / Math.max(w, h));
  const aw = Math.max(32, Math.round(w * analysisScale));
  const ah = Math.max(24, Math.round(h * analysisScale));

  const dsCanvas = getOffscreen('downsample', aw, ah);
  const dsCtx = dsCanvas.getContext('2d', { willReadFrequently: true })!;
  dsCtx.clearRect(0, 0, aw, ah);
  dsCtx.drawImage(canvas, 0, 0, aw, ah);
  const dsImg = dsCtx.getImageData(0, 0, aw, ah);

  const detection = detectEyesFromRgba(dsImg.data, aw, ah, {
    time,
    trackingEnabled: boolParam(params, 'trackingEnabled', true),
    trackingAccuracy: numParam(params, 'trackingAccuracy', 85),
    manualCorrection: boolParam(params, 'manualCorrection', false),
    leftEyeX: numParam(params, 'leftEyeX', 43),
    leftEyeY: numParam(params, 'leftEyeY', 41),
    rightEyeX: numParam(params, 'rightEyeX', 57),
    rightEyeY: numParam(params, 'rightEyeY', 41),
    eyeSizeScale: numParam(params, 'eyeSizeScale', 100),
    trackKey,
  });

  notifyVisionStatus(trackKey, {
    effectType: 'eye-glow',
    detected: detection.detected,
    confidence: detection.confidence,
    colorName: detection.colorName,
    glowHex: detection.glowHex,
    usedManual: detection.usedManual,
    reason: detection.reason,
    blinkLeft: detection.leftEye?.openness,
    blinkRight: detection.rightEye?.openness,
    updatedAt: Date.now(),
  });

  // Fail-safe: do NOT apply glow if automatic detection cannot identify eyes reliably
  if (!detection.detected || !detection.leftEye || !detection.rightEye) {
    return detection;
  }

  const intensity = clamp(numParam(params, 'glowIntensity', 115) / 100, 0, 2.5);
  const opacity = clamp(numParam(params, 'glowOpacity', 88) / 100, 0, 1);
  const brightness = clamp(numParam(params, 'glowBrightness', 125) / 100, 0.1, 2.5);
  if (intensity <= 0.01 || opacity <= 0.01) return detection;

  const autoColor = boolParam(params, 'autoColor', true);
  const baseHex = autoColor ? detection.glowHex : strParam(params, 'glowColor', '#38bdf8');
  const satPct = numParam(params, 'colorSaturation', 125);
  const primaryRgb = adjustColorSaturation(baseHex, satPct);
  const secondaryRgb =
    autoColor && detection.secondaryHex
      ? adjustColorSaturation(detection.secondaryHex, satPct)
      : primaryRgb;

  const outerGlowWeight = clamp(numParam(params, 'outerGlow', 55) / 100, 0, 1.8);
  const innerGlowWeight = clamp(numParam(params, 'innerGlow', 85) / 100, 0, 1.8);
  const irisGlowWeight = clamp(numParam(params, 'irisGlow', 105) / 100, 0, 1.8);
  const pupilProtection = clamp(numParam(params, 'pupilProtection', 92) / 100, 0, 1);
  const edgeFeather = clamp(numParam(params, 'edgeFeather', 65) / 100, 0.05, 1);
  const glowRadiusPx = clamp(numParam(params, 'glowRadius', 48), 0, 120) * (Math.min(w, h) / 720);

  const animMode = strParam(params, 'glowAnimation', 'pulse');
  const pulseSpeed = numParam(params, 'pulseSpeed', 2.0);
  const pulseIntensity = numParam(params, 'pulseIntensity', 30);
  const animMultL = evaluateGlowAnimationFactor(animMode, pulseSpeed, pulseIntensity, time, 0);
  const animMultR = evaluateGlowAnimationFactor(animMode, pulseSpeed, pulseIntensity, time, 0.15);

  const layerCanvas = getOffscreen('layer', w, h);
  const lctx = layerCanvas.getContext('2d')!;
  lctx.clearRect(0, 0, w, h);

  const eyes: { eye: EyeAnchor; animMult: number }[] = [
    { eye: detection.leftEye, animMult: animMultL },
    { eye: detection.rightEye, animMult: animMultR },
  ];

  for (const { eye, animMult } of eyes) {
    // Follow blinking cleanly: close eyelids smoothly dim eye glow
    const blinkFactor = clamp((eye.openness - 0.18) / 0.55, 0, 1);
    if (blinkFactor <= 0.02) continue;

    const ex = eye.x * w;
    const ey = eye.y * h;
    const rIris = Math.max(4, eye.irisRadius * w);
    const rPupil = Math.max(2, eye.pupilRadius * w);
    const eyeHalfW = rIris * 1.48;
    const eyeHalfH = Math.max(rIris * 0.45, rIris * (0.35 + eye.openness * 0.78));

    // 1. Iris + Inner Eye Glow (strictly clipped inside eyelid almond contour)
    lctx.save();
    lctx.beginPath();
    lctx.moveTo(ex - eyeHalfW, ey);
    lctx.quadraticCurveTo(ex, ey - eyeHalfH * 1.28, ex + eyeHalfW, ey);
    lctx.quadraticCurveTo(ex, ey + eyeHalfH * 1.22, ex - eyeHalfW, ey);
    lctx.closePath();
    lctx.clip();

    // Inner ambient eye luminance
    if (innerGlowWeight > 0.01) {
      const innerGrad = lctx.createRadialGradient(ex, ey, rPupil * 0.4, ex, ey, eyeHalfW * 1.05);
      const aInner = clamp(0.42 * innerGlowWeight * intensity * brightness * blinkFactor * animMult, 0, 0.95);
      innerGrad.addColorStop(0, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, ${aInner * 0.65})`);
      innerGrad.addColorStop(0.55, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, ${aInner})`);
      innerGrad.addColorStop(1, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, 0)`);
      lctx.fillStyle = innerGrad;
      lctx.fillRect(ex - eyeHalfW * 1.2, ey - eyeHalfH * 1.4, eyeHalfW * 2.4, eyeHalfH * 2.8);
    }

    // Crisp luminous iris ring with automatic pupil protection
    if (irisGlowWeight > 0.01) {
      const irisGrad = lctx.createRadialGradient(ex, ey, rPupil * 0.65, ex, ey, rIris * (1 + edgeFeather * 0.35));
      const pupilLeak = 1 - pupilProtection;
      const aIris = clamp(0.75 * irisGlowWeight * intensity * brightness * blinkFactor * animMult, 0, 1);
      const midR = Math.round(lerp(primaryRgb.r, secondaryRgb.r, 0.38));
      const midG = Math.round(lerp(primaryRgb.g, secondaryRgb.g, 0.38));
      const midB = Math.round(lerp(primaryRgb.b, secondaryRgb.b, 0.38));

      irisGrad.addColorStop(0, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, ${(aIris * pupilLeak * 0.8).toFixed(3)})`);
      irisGrad.addColorStop(clamp((rPupil / (rIris * 1.25)) * 0.92, 0.15, 0.5), `rgba(${midR}, ${midG}, ${midB}, ${(aIris * 0.95).toFixed(3)})`);
      irisGrad.addColorStop(0.72, `rgba(${Math.round(secondaryRgb.r)}, ${Math.round(secondaryRgb.g)}, ${Math.round(secondaryRgb.b)}, ${(aIris * 0.85).toFixed(3)})`);
      irisGrad.addColorStop(1, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, 0)`);
      lctx.fillStyle = irisGrad;
      lctx.beginPath();
      lctx.arc(ex, ey, rIris * 1.35, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();

    // 2. Soft Outer Eye Halo (feathered radial glow centered on each eye)
    if (outerGlowWeight > 0.01 && glowRadiusPx > 0.5) {
      const outerR = rIris * 1.25 + glowRadiusPx * (0.9 + edgeFeather * 0.45);
      const outerGrad = lctx.createRadialGradient(ex, ey, rPupil * (0.5 + pupilProtection * 0.55), ex, ey, outerR);
      const aOuter = clamp(0.5 * outerGlowWeight * intensity * brightness * blinkFactor * animMult, 0, 0.9);
      outerGrad.addColorStop(0, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, ${(aOuter * (1 - pupilProtection * 0.72)).toFixed(3)})`);
      outerGrad.addColorStop(0.32, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, ${(aOuter * 0.72).toFixed(3)})`);
      outerGrad.addColorStop(1, `rgba(${Math.round(primaryRgb.r)}, ${Math.round(primaryRgb.g)}, ${Math.round(primaryRgb.b)}, 0)`);
      lctx.fillStyle = outerGrad;
      lctx.beginPath();
      lctx.arc(ex, ey, outerR, 0, Math.PI * 2);
      lctx.fill();
    }
  }

  // Composite selectively onto original frame using luminous screen blend
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(layerCanvas, 0, 0);
  if (intensity > 1.05 || brightness > 1.15) {
    ctx.globalAlpha = opacity * clamp((intensity - 0.8) * 0.35, 0, 0.55);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(layerCanvas, 0, 0);
  }
  ctx.restore();

  return detection;
}

/**
 * Applies selective AI-assisted Hair Glow ONLY to detected hair & hair outline,
 * preserving individual strands, protecting skin/face/shadows, and tracking head motion.
 */
export function applyHairGlowToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  params: Record<string, number | boolean | string>,
  time: number,
  trackKey = 'default'
): HairSegmentationResult {
  const analysisScale = Math.min(1, 168 / Math.max(w, h));
  const aw = Math.max(32, Math.round(w * analysisScale));
  const ah = Math.max(24, Math.round(h * analysisScale));

  const dsCanvas = getOffscreen('downsample', aw, ah);
  const dsCtx = dsCanvas.getContext('2d', { willReadFrequently: true })!;
  dsCtx.clearRect(0, 0, aw, ah);
  dsCtx.drawImage(canvas, 0, 0, aw, ah);
  const dsImg = dsCtx.getImageData(0, 0, aw, ah);

  const seg = segmentHairFromRgba(dsImg.data, aw, ah, {
    time,
    trackingEnabled: boolParam(params, 'trackingEnabled', true),
    trackingAccuracy: numParam(params, 'trackingAccuracy', 85),
    manualCorrection: boolParam(params, 'manualCorrection', false),
    hairCenterX: numParam(params, 'hairCenterX', 50),
    hairCenterY: numParam(params, 'hairCenterY', 24),
    hairSpread: numParam(params, 'hairSpread', 52),
    maskSensitivity: numParam(params, 'maskSensitivity', 60),
    trackKey,
  });

  notifyVisionStatus(trackKey, {
    effectType: 'hair-glow',
    detected: seg.detected,
    confidence: seg.confidence,
    colorName: seg.colorName,
    glowHex: seg.glowHex,
    usedManual: seg.usedManual,
    reason: seg.reason,
    updatedAt: Date.now(),
  });

  // Fail-safe: never apply blind glow when hair could not be detected reliably
  if (!seg.detected) {
    return seg;
  }

  const intensity = clamp(numParam(params, 'glowIntensity', 110) / 100, 0, 2.5);
  const opacity = clamp(numParam(params, 'glowOpacity', 85) / 100, 0, 1);
  const brightness = clamp(numParam(params, 'glowBrightness', 120) / 100, 0.1, 2.5);
  if (intensity <= 0.01 || opacity <= 0.01) return seg;

  const autoColor = boolParam(params, 'autoColor', true);
  const baseHex = autoColor ? seg.glowHex : strParam(params, 'glowColor', '#f59e0b');
  const baseRgb = hexToRgb(baseHex);

  const innerGlowWeight = clamp(numParam(params, 'innerGlow', 75) / 100, 0, 1.8);
  const outerGlowWeight = clamp(numParam(params, 'outerGlow', 80) / 100, 0, 1.8);
  const edgeFeather = clamp(numParam(params, 'hairEdgeFeather', 58) / 100, 0.05, 1);
  const strandDetail = clamp(numParam(params, 'strandDetail', 78) / 100, 0, 1);
  const highlightIntensity = clamp(numParam(params, 'highlightIntensity', 88) / 100, 0, 1.8);
  const shadowProtection = clamp(numParam(params, 'shadowProtection', 65) / 100, 0, 1);
  const glowRadiusPx = clamp(numParam(params, 'glowRadius', 44), 0, 120) * (Math.min(w, h) / 720);

  const animMode = strParam(params, 'glowAnimation', 'shimmer');
  const pulseSpeed = numParam(params, 'pulseSpeed', 1.6);
  const pulseIntensity = numParam(params, 'pulseIntensity', 28);
  const animMult = evaluateGlowAnimationFactor(animMode, pulseSpeed, pulseIntensity, time, 0);

  // Build glowing hair alpha mask canvas at analysis resolution (for crisp zero-lag strand blending)
  const maskCanvas = getOffscreen('mask', aw, ah);
  const mctx = maskCanvas.getContext('2d')!;
  const maskImg = mctx.createImageData(aw, ah);
  const mData = maskImg.data;
  const dsPixels = dsImg.data;

  // Optional aurora hue rotation along hair silhouette
  const auroraShift = animMode === 'aurora' ? Math.sin(time * pulseSpeed * 2.2) * 35 : 0;

  for (let i = 0; i < aw * ah; i++) {
    const hm = seg.hairMask[i];
    if (hm <= 0.01) continue;
    const p = i * 4;
    const lum = (dsPixels[p] * 0.3 + dsPixels[p + 1] * 0.59 + dsPixels[p + 2] * 0.11) / 255;

    // Shadow protection attenuates deep shadow roots while keeping illuminated strands glowing
    const shadowGate = lerp(1, smoothStep(0.06, 0.42, lum), shadowProtection * 0.85);
    const strandBoost = lerp(1, 0.42 + seg.strandMask[i] * 1.15, strandDetail);
    const hiBoost = 1 + Math.pow(lum, 1.45) * highlightIntensity * 0.75;

    const alphaWeight = clamp(hm * shadowGate * strandBoost * hiBoost, 0, 1);
    const yFrac = Math.floor(i / aw) / ah;
    const waveMod =
      animMode === 'aura-wave'
        ? 0.82 + 0.28 * Math.sin(yFrac * 10 - time * pulseSpeed * 4)
        : 1;

    mData[p] = clamp(baseRgb.r + auroraShift, 0, 255);
    mData[p + 1] = clamp(baseRgb.g - auroraShift * 0.4, 0, 255);
    mData[p + 2] = clamp(baseRgb.b + auroraShift * 0.7, 0, 255);
    mData[p + 3] = clamp(alphaWeight * waveMod * 255, 0, 255);
  }
  mctx.putImageData(maskImg, 0, 0);

  // Build inverse skin protection mask at analysis resolution so blurred outer halo skips facial skin
  const blurCanvas = getOffscreen('blur', w, h);
  const bctx = blurCanvas.getContext('2d')!;
  bctx.clearRect(0, 0, w, h);

  // 1. Outer blurred hair aura halo
  if (outerGlowWeight > 0.01) {
    const haloBlur = Math.max(1.5, glowRadiusPx * (0.45 + edgeFeather * 0.55));
    bctx.save();
    bctx.filter = `blur(${haloBlur.toFixed(1)}px)`;
    bctx.globalAlpha = clamp(0.75 * outerGlowWeight * intensity * brightness * animMult, 0, 1);
    bctx.drawImage(maskCanvas, 0, 0, w, h);
    bctx.restore();

    // Carve facial skin pixels cleanly out of outer halo so face never turns color!
    const skinCanvas = getOffscreen('layer', aw, ah);
    const sctx = skinCanvas.getContext('2d')!;
    const sImg = sctx.createImageData(aw, ah);
    for (let i = 0; i < aw * ah; i++) {
      const sk = seg.skinMask[i];
      if (sk > 0.3 && seg.hairMask[i] < 0.25) {
        sImg.data[i * 4 + 3] = clamp((sk - 0.25) * 300, 0, 240);
      }
    }
    sctx.putImageData(sImg, 0, 0);
    bctx.save();
    bctx.globalCompositeOperation = 'destination-out';
    bctx.filter = 'blur(2px)';
    bctx.drawImage(skinCanvas, 0, 0, w, h);
    bctx.restore();
  }

  // 2. Inner strand-preserving luminous glow
  if (innerGlowWeight > 0.01) {
    const innerBlur = Math.max(0.5, edgeFeather * 3.5);
    bctx.save();
    bctx.filter = `blur(${innerBlur.toFixed(1)}px)`;
    bctx.globalAlpha = clamp(0.68 * innerGlowWeight * intensity * brightness * animMult, 0, 1);
    bctx.drawImage(maskCanvas, 0, 0, w, h);
    bctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(blurCanvas, 0, 0);
  if (highlightIntensity > 0.7 || intensity > 1.05) {
    ctx.globalAlpha = opacity * clamp((intensity - 0.75) * 0.28, 0, 0.45);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(blurCanvas, 0, 0);
  }
  ctx.restore();

  return seg;
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface VisionTrackAnalysisOutput {
  effectType: 'eye-glow' | 'hair-glow';
  detectedFrames: number;
  totalFrames: number;
  colorName: string;
  glowHex: string;
  keyframeSeries: Record<string, { time: number; value: number }[]>;
  message: string;
}

/**
 * Pre-analyzes video clip frames to generate deterministic tracked keyframes for Eye Glow or Hair Glow.
 */
export async function analyzeClipVisionTracks(
  video: HTMLVideoElement,
  clip: Clip,
  effectType: 'eye-glow' | 'hair-glow',
  params: Record<string, number | boolean | string>,
  onProgress?: (pct: number) => void
): Promise<VisionTrackAnalysisOutput> {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return {
      effectType,
      detectedFrames: 0,
      totalFrames: 0,
      colorName: effectType === 'eye-glow' ? 'Brown' : 'Brown',
      glowHex: '#f59e0b',
      keyframeSeries: {},
      message: 'Video source is not ready or has no readable pixel frames.',
    };
  }

  const w = 180;
  const h = Math.max(100, Math.round((w * video.videoHeight) / Math.max(1, video.videoWidth)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      effectType,
      detectedFrames: 0,
      totalFrames: 0,
      colorName: 'Brown',
      glowHex: '#f59e0b',
      keyframeSeries: {},
      message: 'Canvas 2D context unavailable for vision tracking.',
    };
  }

  const fps = 8;
  const totalSteps = Math.max(2, Math.min(96, Math.ceil(clip.duration * fps)));

  const seekTo = (t: number) =>
    new Promise<void>((resolve) => {
      const target = clamp(t, 0, Math.max(0.01, video.duration - 0.02));
      if (Math.abs(video.currentTime - target) < 0.015) {
        resolve();
        return;
      }
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        resolve();
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = target;
    });

  const leftEyeXSeries: { time: number; value: number }[] = [];
  const leftEyeYSeries: { time: number; value: number }[] = [];
  const rightEyeXSeries: { time: number; value: number }[] = [];
  const rightEyeYSeries: { time: number; value: number }[] = [];
  const hairCenterXSeries: { time: number; value: number }[] = [];
  const hairCenterYSeries: { time: number; value: number }[] = [];

  let detectedFrames = 0;
  let lastColorName = 'Brown';
  let lastHex = '#f59e0b';
  const trackKey = `analyze-${clip.id}-${effectType}`;

  for (let i = 0; i <= totalSteps; i++) {
    const localTime = (i / totalSteps) * clip.duration;
    const srcTime = clip.sourceStart + localTime * (clip.speed || 1);
    await seekTo(srcTime);
    ctx.drawImage(video, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h).data;

    if (effectType === 'eye-glow') {
      const res = detectEyesFromRgba(frame, w, h, {
        time: localTime,
        trackingEnabled: true,
        trackingAccuracy: numParam(params, 'trackingAccuracy', 85),
        manualCorrection: false,
        eyeSizeScale: numParam(params, 'eyeSizeScale', 100),
        trackKey,
      });
      if (res.detected && res.leftEye && res.rightEye) {
        detectedFrames++;
        lastColorName = res.colorName;
        lastHex = res.glowHex;
        leftEyeXSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.leftEye.x * 100).toFixed(2)) });
        leftEyeYSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.leftEye.y * 100).toFixed(2)) });
        rightEyeXSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.rightEye.x * 100).toFixed(2)) });
        rightEyeYSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.rightEye.y * 100).toFixed(2)) });
      }
    } else {
      const res = segmentHairFromRgba(frame, w, h, {
        time: localTime,
        trackingEnabled: true,
        trackingAccuracy: numParam(params, 'trackingAccuracy', 85),
        manualCorrection: false,
        hairSpread: numParam(params, 'hairSpread', 52),
        maskSensitivity: numParam(params, 'maskSensitivity', 60),
        trackKey,
      });
      if (res.detected) {
        detectedFrames++;
        lastColorName = res.colorName;
        lastHex = res.glowHex;
        hairCenterXSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.hairCentroidX * 100).toFixed(2)) });
        hairCenterYSeries.push({ time: Number(localTime.toFixed(3)), value: Number((res.hairCentroidY * 100).toFixed(2)) });
      }
    }

    onProgress?.(Math.round(((i + 1) / (totalSteps + 1)) * 100));
  }

  const keyframeSeries: Record<string, { time: number; value: number }[]> =
    effectType === 'eye-glow'
      ? {
          leftEyeX: leftEyeXSeries,
          leftEyeY: leftEyeYSeries,
          rightEyeX: rightEyeXSeries,
          rightEyeY: rightEyeYSeries,
        }
      : {
          hairCenterX: hairCenterXSeries,
          hairCenterY: hairCenterYSeries,
        };

  return {
    effectType,
    detectedFrames,
    totalFrames: totalSteps + 1,
    colorName: lastColorName,
    glowHex: lastHex,
    keyframeSeries,
    message:
      detectedFrames > 0
        ? `Tracked ${detectedFrames}/${totalSteps + 1} frames · Detected ${lastColorName} ${effectType === 'eye-glow' ? 'eyes' : 'hair'}.`
        : `No ${effectType === 'eye-glow' ? 'eyes' : 'hair'} detected automatically — enable Manual Correction to place anchors.`,
  };
}
